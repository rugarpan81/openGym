// Days away from the box: the plans wait, a session is made for the day with what there is, and the
// return comes with advice. Every function takes the draft state (store.update) and writes S.wod.
//
// THE PLANS STAY WHERE THEY ARE. Dates away hold nothing planned (away-days.ts, read by the day
// plan), so nothing is moved, and nothing changed meanwhile can be lost. A running cycle and a
// running programme are paused, so their weeks do not go by. A mixed week needs neither: nothing in
// it goes by with the calendar.
//
// THE ADVICE COUNTS THE DAYS WITHOUT TRAINING (back.ts), not the days away.
import type { ISODate, Workout } from '../../types/model.ts'
import { todayISO } from '../format.ts'
import { DAY_NOTE_TAGS, dayNoteOf } from '../day-notes.js'
import { pauseProgramme, programmeStatus, resumeProgramme } from '../programmes.js'
import { t } from '../i18n-core.ts'
import { LONG_NEXT, lastBreak } from './back.ts'
import { oneSession, mix } from './engine.ts'
import { loadCtx } from './load.ts'
import type { LoadCtx } from './load.ts'
import { sessionRoutine } from './routine.ts'
import { daysBetween, ownPlan, pauseCycle, resumeCycle, ridsOf, saveWod, setupFor, softStart, wodOf } from './cycle.ts'
import type { AwaySession, Kit, Trip, WodDoc } from './types.ts'

export const AWAY_ID = 'wodaway-'
export const AWAY_MINUTES = [30, 45, 60]
const idOf = (x: AwaySession): string => `${AWAY_ID}${x.d}-${x.roll}`
const dayNo = (iso: ISODate): number => Math.round(new Date(iso + 'T12:00:00').getTime() / 86400000)

/** Notes a trip, or changes the one there is. `back` is the first day back, null while it is not known. */
export function setAway(s: WodDoc, x: { from: ISODate; back: ISODate | null; why: string | null }, today: ISODate = todayISO(), now = Date.now()): void {
  const was = wodOf(s).away
  // Begun already, its first day stays: the plans have been waiting since then.
  saveWod(s, { away: { ...(was || {}), ...x, from: was?.on ? was.from : x.from }, back: null })
  if (needsAway(s, today)) syncAway(s, today, now)
}

export function needsAway(S: WodDoc, today: ISODate = todayISO()): boolean {
  const a = wodOf(S).away
  return !!a && !S.active && ((!a.on && today >= a.from) || (!!a.back && today >= a.back))
}
/** Begins the trip on its first day and ends it on the day back. */
export function syncAway(s: WodDoc, today: ISODate = todayISO(), now = Date.now()): void {
  if (!needsAway(s, today)) return
  const w = wodOf(s), a = w.away!
  if (!a.on) {
    const on: Trip = { ...a, on: true }
    if (!w.mix) {
      // As of its first day: the app may not have been opened since.
      if (w.cycle && !w.cycle.paused) { pauseCycle(s, a.from, now); on.cycle = !!wodOf(s).cycle?.paused }
      const st = programmeStatus(s, a.from)
      if (st && !st.paused && !st.done) { pauseProgramme(s, a.from); on.programme = true }
    }
    saveWod(s, { away: on })
  }
  if (a.back && today >= a.back) endAway(s, today, now)
}
/** Back, on the day noted or before it. False, with nothing changed, in the middle of a workout. */
export function endAway(s: WodDoc, today: ISODate = todayISO(), now = Date.now()): boolean {
  if (s.active) return false
  const a = wodOf(s).away
  if (!a) return true
  const back = a.back && a.back < today ? a.back : today
  saveWod(s, { away: null, back: a.on && back > a.from ? { from: a.from, back, why: a.why } : null })
  s.routines = s.routines.filter(r => !String(r.id).startsWith(AWAY_ID))
  if (a.programme) resumeProgramme(s, today)
  // A plan started meanwhile stays the one in charge, and the cycle goes on waiting.
  if (a.cycle && !ownPlan(s)) resumeCycle(s, today, now)
  const { cycle: c, prefs } = wodOf(s)
  const b = lastBreak(s, prefs, today)
  // Trained on the last day away after weeks of nothing: as soft as coming back on that day.
  if (a.on && c && !c.paused && b && b.ease > (c.ease || 0)) softStart(s, b.ease, today, b.ease === LONG_NEXT ? 0 : b.gap)
  return true
}

/* ---------- a session for today ---------- */

/** Today's own session, while it has not been trained. */
export function awaySession(S: WodDoc, today: ISODate = todayISO()): AwaySession | null {
  const x = wodOf(S).away?.now
  return x && x.d === today && !trained(S, x) ? x : null
}
const trained = (S: WodDoc, x: AwaySession): boolean => S.workouts.some(w => ridsOf(w).includes(idOf(x)))
export const awayRoutineId = (S: WodDoc, today: ISODate = todayISO()): string | null => { const x = awaySession(S, today); return x && idOf(x) }
export const awayCtx = (S: WodDoc, kit: Kit, today: ISODate = todayISO()): LoadCtx => {
  const w = wodOf(S)
  return loadCtx(S, w.athlete, kit, lastBreak(S, w.prefs, today)?.ease || 0, today)
}
/** Writes a session for today with this time and kit, another one each time. False when nothing fits. */
export function makeAwaySession(s: WodDoc, { minutes, kit }: { minutes: number; kit: Kit }, today: ISODate = todayISO()): boolean {
  const w = wodOf(s), a = w.away
  if (!a || s.active) return false
  const was = a.now
  const done = was && trained(s, was)
  const past = done ? [...(a.past || []), was.session].slice(-4) : a.past || []
  const n = (a.n || 0) + (done ? 1 : 0)
  const roll = was?.d === today ? was.roll + 1 : 0
  const setup = setupFor({ ...w, kit }, { goal: 'general', weeks: 4, days: 3, minutes, seed: mix(dayNo(today), roll) })
  const session = oneSession(setup, n, was && !done ? [...past, was.session] : past)
  if (!session) return false
  const now: AwaySession = { d: today, minutes, kit, roll, session }
  s.routines = [...s.routines.filter(r => !String(r.id).startsWith(AWAY_ID)), sessionRoutine(session, { id: idOf(now), name: t('Away from the box'), minutes, c: awayCtx(s, kit, today) })]
  saveWod(s, { away: { ...a, now, past, n } })
  return true
}

/* ---------- the return ---------- */

export interface BackAdvice { kind: 'normal' | 'easy' | 'week' | 'weeks' | 'health'; gap: number; ease: number; away: number; days: number }
/** What to say after a trip, or null when there is nothing left to say. */
export function backAdvice(S: WodDoc, today: ISODate = todayISO()): BackAdvice | null {
  const { back: x, away, prefs } = wodOf(S)
  if (!x?.back || away?.on) return null
  const since = daysBetween(x.back, today)
  if (since < 0 || since > 28) return null
  const on = (w: Workout): boolean => !!w.d && w.d >= x.from && w.d < x.back!
  const base = { away: daysBetween(x.from, x.back), days: new Set(S.workouts.filter(on).map(w => w.d)).size }
  const b = lastBreak(S, prefs, today)
  const trainedSince = S.workouts.some(w => !!w.d && w.d >= x.back! && w.d <= today)
  const last = S.workouts.reduce((d, w) => (w.d && w.d <= today && w.d > d ? w.d : d), '')
  const gap = b?.gap ?? daysBetween(last || x.from, today)
  if (unwell(S, x, today)) return since < 14 ? { ...base, kind: 'health', gap, ease: 0 } : null
  if (b?.ease) return { ...base, kind: b.gap > 21 ? 'weeks' : 'week', gap, ease: b.ease }
  if (trainedSince) return null
  return { ...base, kind: gap >= 5 ? 'easy' : 'normal', gap, ease: 0 }
}
/** Ill or injured: said of the trip, or noted on one of its days. */
function unwell(S: WodDoc, x: Trip, today: ISODate): boolean {
  const bad = (tag: string | null | undefined): boolean => tag === 'sick' || tag === 'injured'
  const notes = Object.keys((S as { dayNotes?: Record<string, unknown> }).dayNotes || {})
  return bad(x.why) || notes.some(d => d >= x.from && d <= today && bad(dayNoteOf(S, d)?.tag))
}
export const AWAY_WHY = (DAY_NOTE_TAGS as string[]).filter(k => k !== 'rest')
