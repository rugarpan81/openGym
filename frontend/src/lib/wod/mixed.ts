// The mixed week: box days, and on the others gym, WOD or rest, chosen that day. The one exception to
// one plan at a time (cycle.ts stepAside). Every function takes the draft state (store.update).
//
// NOTHING IS PLANNED AHEAD. The weekdays, the loop and the queue are empty while it is on, so no day
// is missed. What is chosen is written as that day's own pick (lib/day-pick.ts), which Home, Start,
// the widgets and the watches already follow.
//
// BOTH PLANS GO IN ORDER, and only when trained: the gym plan's days are a list with a place in it,
// and the cycle's week does not turn with the calendar (cycle.ts syncCycle).
import type { ISODate, State } from '../../types/model.ts'
import { todayISO, weekKey, weekOrder, weekStartOf } from '../format.ts'
import { queueOf } from '../queue.ts'
import { REST } from '../rotation.js'
import { setDayPick } from '../day-pick.ts'
import { currentSchedule, programmeStatus } from '../programmes.js'
import { addDays, isOurs, openSlots, ownPlan, pauseCycle, putAside, putBack, resumeCycle, ridsOf, routineIdOf, saveWod, stepAside, wodOf } from './cycle.ts'
import type { Mix, MixGym, WodDoc } from './types.ts'

type Run = { id: string; startedOn: ISODate; cycle?: number }
const runOf = (S: WodDoc): Run | null => ((S as Record<string, unknown>).programme as Run | null) || null
const keyOf = (S: WodDoc): string | null => { const r = runOf(S); return r ? `${r.id}:${r.cycle || 1}` : null }
const weekday = (iso: ISODate): number => new Date(iso + 'T12:00:00').getDay()

export const isBoxDay = (m: Mix, iso: ISODate): boolean => (m.days[iso] ? m.days[iso] === 'box' : m.box.includes(weekday(iso)))

/** Where the plan stands after what was trained since: the session that comes next, and how many were done. */
function walk(S: WodDoc, list: string[][], at: number, counts: (w: State['workouts'][number]) => boolean): { at: number; done: number } {
  let done = 0
  for (const w of [...S.workouts].sort((a, b) => (a.start ?? 0) - (b.start ?? 0))) {
    if (!counts(w)) continue
    const ids = ridsOf(w)
    // The one that was next, or else the first one after it.
    const k = list.findIndex((_, i) => list[(at + i) % list.length]!.some(id => ids.includes(id)))
    if (k < 0) continue
    at = (at + k + 1) % list.length
    done++
  }
  return { at, done }
}
const since = (g: MixGym) => (w: State['workouts'][number]): boolean => (w.start ?? 0) >= g.since

/** The gym plan's next session, as routine ids, or null when there is no plan. */
export function nextGym(S: WodDoc): string[] | null {
  const g = wodOf(S).mix?.gym
  if (!g) return null
  const { at } = walk(S, g.list, g.at, since(g))
  // A routine deleted since leaves its session, and the next one with something left is next.
  return g.list.map((_, i) => g.list[(at + i) % g.list.length]!.filter(id => S.routines.some(r => r.id === id))).find(x => x.length) || null
}
/** The cycle's next session, or null without a running one. */
export function nextWod(S: WodDoc): number | null {
  const c = wodOf(S).cycle
  return c && !c.paused ? openSlots(c)[0] ?? null : null
}

/** The plan in place becomes the mixed week's gym plan. Its programme keeps running, for its weights. */
function takePlan(s: WodDoc, today: ISODate, now: number): void {
  const m = wodOf(s).mix!
  const { days, sequence } = currentSchedule(s) as { days?: Record<string, string[]>; sequence?: string[] }
  let list = sequence ? sequence.filter(id => id !== REST).map(id => [id]) : weekOrder(weekStartOf(s)).map(d => days?.[d] || []).filter(x => x.length)
  if (!list.length) list = (queueOf(s)?.ids || []).map(id => [id])
  const run = runOf(s)
  const doc = s as Record<string, unknown>
  doc.programme = null
  const saved = putAside(s, today)
  doc.programme = run
  const st = run && programmeStatus(s, today)
  const { at } = walk(s, list, 0, w => !run || (w.d ?? '') >= run.startedOn)
  saveWod(s, { mix: { ...m, saved, gym: list.length ? { list, at, since: now, week: st ? st.week : 1, key: keyOf(s) } : null } })
}

/** The first day of the week the programme has to have started in, to stand where the sessions done say. */
function startFor(S: WodDoc, g: MixGym, today: ISODate): ISODate | null {
  const st = programmeStatus(S, today)
  if (!st || st.paused) return null
  const { done } = walk(S, g.list, g.at, since(g))
  const week = Math.min(st.weeks + 1, g.week + Math.floor((g.at + done) / g.list.length))
  const ws = weekStartOf(S)
  const want = addDays(weekKey(today, ws), -7 * (week - 1))
  return weekKey(runOf(S)!.startedOn, ws) === want ? null : want
}
const planCame = (S: WodDoc): boolean => { const c = wodOf(S).cycle; return ownPlan(c && isOurs(S, c) ? { ...S, queue: null } : S) }

/** Whether syncMixed has anything to do. */
export function needsMix(S: WodDoc, today: ISODate = todayISO()): boolean {
  const m = wodOf(S).mix
  if (!m || S.active) return false
  return planCame(S) || (!!m.gym && (m.gym.key !== keyOf(S) || !!startFor(S, m.gym, today)))
}
/** A plan started or ended meanwhile is taken in, and the programme's week follows the sessions done. */
export function syncMixed(s: WodDoc, today: ISODate = todayISO(), now = Date.now()): void {
  const w = wodOf(s)
  if (!w.mix || s.active) return
  if (w.cycle && isOurs(s, w.cycle)) s.queue = null
  if (ownPlan(s)) takePlan(s, today, now)
  const m = wodOf(s).mix!
  if (!m.gym) return
  const key = keyOf(s)
  if (m.gym.key !== key) {
    // Ended, with no plan from before: there is none now. Run again: from its first week.
    m.gym = key ? { ...m.gym, at: walk(s, m.gym.list, m.gym.at, since(m.gym)).at, since: now, week: 1, key } : null
    saveWod(s, { mix: { ...m } })
    if (!m.gym) return
  }
  const from = startFor(s, m.gym, today)
  if (from) (s as Record<string, unknown>).programme = { ...runOf(s)!, startedOn: from }
}

/** Switches it on with these box days, or changes them. False, with nothing changed, in the middle of a workout. */
export function setMixed(s: WodDoc, box: number[], today: ISODate = todayISO(), now = Date.now()): boolean {
  const w = wodOf(s)
  if (w.mix) { saveWod(s, { mix: { ...w.mix, box } }); return true }
  if (s.active) return false
  stepAside(s, today, now)
  saveWod(s, { mix: { box, days: {}, cycle: !!w.cycle && !w.cycle.paused, gym: null, saved: null } })
  takePlan(s, today, now)
  resumeCycle(s, today, now)
  return true
}
/** Switches it off: the plan that was running before is back, where the sessions done left it, and the other one waits. */
export function endMixed(s: WodDoc, today: ISODate = todayISO(), now = Date.now()): boolean {
  if (s.active) return false
  syncMixed(s, today, now)
  const m = wodOf(s).mix
  if (!m) return true
  saveWod(s, { mix: null })
  pauseCycle(s, today, now)
  putBack(s, m.saved, today, now)
  if (m.cycle || !ownPlan(s)) resumeCycle(s, today, now)
  return true
}

/** One day only: box, or free to choose. */
export function setMixDay(s: WodDoc, iso: ISODate, as: 'box' | 'free', today: ISODate = todayISO()): void {
  const m = wodOf(s).mix
  if (!m) return
  const days = Object.fromEntries(Object.entries(m.days).filter(([d]) => d >= today))
  saveWod(s, { mix: { ...m, days: { ...days, [iso]: as } } })
  // Going to the box takes back the rest or the session chosen for that day.
  if (as === 'box') setDayPick(s, iso, null)
}
/** Today's choice. The routine ids it starts, empty for a rest. */
export function pickToday(s: WodDoc, what: 'gym' | 'wod' | 'rest', today: ISODate = todayISO()): string[] {
  const c = wodOf(s).cycle, slot = nextWod(s)
  const ids = what === 'gym' ? nextGym(s) || [] : what === 'wod' && c && slot != null ? [routineIdOf(c, c.w, slot)] : []
  setDayPick(s, today, what === 'rest' ? 'rest' : ids)
  return ids
}
