// A running WOD cycle (lib/wod/): starting one, moving it on, changing today, ending it. Every
// function takes the draft state (store.update) and writes only S.wod, the week's routines and the
// queue that puts them on Home.
//
// THE QUEUE IS openGym'S OWN (lib/queue.ts): an ordered week with no weekdays, where the first
// session not done yet is today's. So Home, the reminders, the widgets and the watches follow a
// cycle without knowing one. `queue.wod` holds the cycle's id: a queue without it is never touched.
//
// THE CYCLE WAITS, SESSIONS DO NOT PILE UP. When the calendar week turns and something was trained
// in it, what is left is dropped and the next week starts. When nothing was, the same week simply
// moves on to the new calendar week. Two strength days lost in a row put strength first next week.
//
// PAUSED BY HAND it leaves Home and the calendar does not count. Going on again is the same week with
// the same sessions left, softer when the break was a long one.
//
// YOUR OWN PLAN IS KEPT. Starting puts the weekdays, the loop and a running programme aside in
// `cycle.saved`, and ending a cycle, on time or not, puts them back.
import type { ISODate, State, Routine, Workout } from '../../types/model.ts'
import { todayISO, uid, weekKey, weekStartOf } from '../format.ts'
import { queueOf } from '../queue.ts'
import { stopPass, startPass } from '../rotation.js'
import { endProgramme, pauseProgramme, programmeById, resumeProgramme } from '../programmes.js'
import { t } from '../i18n-core.ts'
import { RULES, adaptTo, around, generate, lighten, rerollWod, swapMove, unadapt, liftFits, mix } from './engine.ts'
import { loadCtx } from './load.ts'
import type { LoadCtx } from './load.ts'
import { sessionRoutine, realDose } from './routine.ts'
import { NO_ADAPT, adaptOf, lightWeekSooner } from './adapt.ts'
import type { Adapt } from './adapt.ts'
import { LONG_BREAK, LONG_NEXT, easeFor } from './back.ts'
import { BENCH, TEST_ID, benchWod, canDo, entriesOf, weightOf } from './bench.ts'
import type { Athlete, Cycle, Feel, Goal, Kit, LogRow, Mix, MixGym, PastCycle, Prefs, Session, Setup, Trip, Wod, WodDoc, WodState } from './types.ts'

const clone = <T>(v: T): T => (v == null ? v : JSON.parse(JSON.stringify(v)) as T)
const LOG_MAX = 80
const PAST_MAX = 30
export const DEFAULT_PREFS: Prefs = { noLift: 'offer', maxHard: 6, backDays: 10, backEase: 20, askKit: true, tests: true, clock: 'box' }
export const DEFAULT_ATHLETE: Athlete = { level: 'beginner', skills: {}, avoid: [], zones: [], marks: {} }

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {})
const range = (v: unknown, lo: number, hi: number, d: number): number => (Number.isFinite(Number(v)) && v != null ? Math.max(lo, Math.min(hi, Math.round(Number(v)))) : d)

function mixOf(v: unknown): Mix | null {
  const m = obj(v) as Partial<Mix>
  if (!Array.isArray(m.box)) return null
  const g = obj(m.gym) as Partial<MixGym>
  const list = Array.isArray(g.list) ? g.list.filter(x => Array.isArray(x) && x.length) : []
  return {
    box: m.box, days: obj(m.days) as Mix['days'], cycle: m.cycle === true, saved: m.saved ?? null,
    gym: list.length ? { list, at: range(g.at, 0, list.length - 1, 0), since: Number(g.since) || 0, week: range(g.week, 1, 99, 1), key: g.key ?? null } : null,
  }
}
const DATE = /^\d{4}-\d{2}-\d{2}$/
function tripOf(v: unknown): Trip | null {
  const x = obj(v) as Partial<Trip>
  if (!DATE.test(String(x.from))) return null
  return { ...x, from: x.from!, back: DATE.test(String(x.back)) ? x.back! : null, why: typeof x.why === 'string' ? x.why : null, past: Array.isArray(x.past) ? x.past : [] }
}
/** S.wod read whole: every part that is missing or malformed at its default. Never writes. */
export function wodOf(S: WodDoc | null | undefined): WodState {
  const w = obj(S?.wod) as Partial<WodState>
  const p = obj(w.prefs) as Partial<Prefs>
  const a = obj(w.athlete) as Partial<Athlete>
  const kit = obj(w.kit) as Partial<Kit>
  const c = w.cycle as Cycle | null | undefined
  return {
    kit: { ...kit, items: Array.isArray(kit.items) ? kit.items : ['wall'], u: kit.u === 'lb' || kit.u === 'kg' ? kit.u : S?.unit === 'lb' ? 'lb' : 'kg' },
    kits: Array.isArray(w.kits) ? w.kits : [],
    prefs: {
      noLift: p.noLift === 'adapt' || p.noLift === 'ask' ? p.noLift : 'offer', askKit: p.askKit !== false, tests: p.tests !== false, clock: p.clock === 'station' ? 'station' : 'box',
      maxHard: range(p.maxHard, 3, 8, 6), backDays: range(p.backDays, 7, 21, 10), backEase: range(p.backEase, 10, 30, 20),
    },
    athlete: {
      level: a.level === 'rx' || a.level === 'scaled' ? a.level : 'beginner', skills: obj(a.skills) as Athlete['skills'],
      avoid: Array.isArray(a.avoid) ? a.avoid : [], zones: Array.isArray(a.zones) ? a.zones : [], marks: obj(a.marks) as Athlete['marks'],
    },
    ...(w.last ? { last: w.last } : {}),
    cycle: c && typeof c === 'object' && Array.isArray(c.plan) && c.plan[c.w] ? c : null,
    mix: mixOf(w.mix),
    away: tripOf(w.away),
    back: tripOf(w.back),
    past: Array.isArray(w.past) ? w.past : [],
    feels: obj(w.feels) as Record<string, Feel>,
    tests: obj(w.tests) as Record<string, string>,
    bench: obj(w.bench) as Record<string, Wod>,
  }
}
/** Writes parts of S.wod, keeping whatever else is there. */
export function saveWod(s: WodDoc, patch: Partial<WodState>): void { s.wod = { ...(s.wod || {}), ...patch } }

export const setupFor = (w: WodState, c: { goal: Goal; weeks: number; days: number; minutes: number; seed: number }): Setup =>
  ({ goal: c.goal, weeks: c.weeks, days: c.days, minutes: c.minutes, seed: c.seed, athlete: w.athlete, kit: w.kit, prefs: w.prefs })
export const slotKey = (w: number, s: number): string => `${w}-${s}`
export const routineIdOf = (c: Cycle, w: number, s: number): string => `wod-${c.id}-${w}-${s}`
/** The cycle and slot of a routine id this feature wrote, or null. */
export function slotOfRoutine(S: WodDoc, id: unknown): { w: number; s: number } | null {
  const c = wodOf(S).cycle
  if (!c || typeof id !== 'string' || !id.startsWith(`wod-${c.id}-`)) return null
  const [w, s] = id.slice(`wod-${c.id}-`.length).split('-').map(Number)
  return w === c.w && Number.isInteger(s) && c.plan[w!]?.[s!] ? { w: w!, s: s! } : null
}
/** This week's sessions still to do, in order. */
export const openSlots = (c: Cycle): number[] => c.order.filter(s => !c.state[slotKey(c.w, s)])
/** What the running cycle has learnt from its sessions (adapt.ts). */
export function adaptNow(S: WodDoc, w: WodState = wodOf(S)): Adapt { return w.cycle ? adaptOf(S, w.cycle, w.feels, w.athlete) : NO_ADAPT }
/** Everything a session's weights and reps are worked out with. */
export const cycleCtx = (S: WodDoc, w: WodState, kit: Kit, today: ISODate = todayISO(), now: Adapt = adaptNow(S, w)): LoadCtx =>
  loadCtx(S, w.athlete, kit, w.cycle?.ease || 0, today, now)
export const hasStrength = (s: Session | undefined): boolean => !!s?.strength

const log = (c: Cycle, row: Omit<LogRow, 'w'> & { w?: number }): void => { c.log = [...c.log, { w: c.w, ...row }].slice(-LOG_MAX) }
export const addDays = (iso: ISODate, n: number): ISODate => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
export const daysBetween = (a: ISODate, b: ISODate): number => Math.round((new Date(b + 'T12:00:00').getTime() - new Date(a + 'T12:00:00').getTime()) / 86400000)
export const ridsOf = (w: Workout): unknown[] => (Array.isArray(w.routineIds) ? w.routineIds : w.routineId ? [w.routineId] : [])

/* ---------- the benchmarks ---------- */

/** `x` with the reps and the weights it is done with now, kept from here on. A bar with no 1RM yet stays open. */
function freeze(s: WodDoc, w: WodState, x: Wod): Wod {
  if (!x.bench || x.fix) return x
  const was = w.bench[x.bench]
  // The same one as last time, in this cycle or an earlier one: with the same weights.
  if (was?.fix && was.cap === x.cap && String(was.scheme || was.rounds) === String(x.scheme || x.rounds) && was.moves.length === x.moves.length
    && was.moves.every((d, i) => d.k === x.moves[i]!.k) && canDo(was, w.athlete, w.kit)) return clone(was)
  const c = loadCtx(s, w.athlete, w.kit)
  const real = x.moves.map(d => realDose(c, d, !!x.scheme))
  return { ...x, moves: x.moves.map((d, i) => ({ k: d.k, n: real[i]!.n })), fix: { u: s.unit === 'lb' ? 'lb' : 'kg', w: real.map(r => (r.guess ? null : r.w)) } }
}
/** The benchmarks of `c` still to be done, frozen. */
function freezePlan(s: WodDoc, c: Cycle): void {
  const w = wodOf(s)
  c.plan.forEach((week, i) => week.forEach((x, j) => { if (x.wod.bench && !c.state[slotKey(i, j)]) week[j] = { ...x, wod: freeze(s, w, x.wod) } }))
}
/** A benchmark just done: what it was, and the next one at the weights that were really used. */
function noteTest(s: WodDoc, c: Cycle, i: number, x: Workout): void {
  const wod = c.plan[c.w]![i]!.wod
  if (!wod.bench || c.ease || x.id == null) return
  const w = wodOf(s)
  const list = entriesOf(x, wod.mode)
  const u = s.unit === 'lb' ? 'lb' : 'kg'
  const used = wod.moves.map((_, j) => { const e = list[j]; return (e && weightOf(e)) ?? wod.fix?.w[j] ?? null })
  const now: Wod = { ...wod, fix: { u, w: used } }
  saveWod(s, { tests: { ...w.tests, [String(x.id)]: wod.bench }, bench: { ...w.bench, [wod.bench]: now } })
  c.plan.forEach((week, k) => { if (k > c.w) week.forEach((y, j) => { if (y.wod.bench === wod.bench) week[j] = { ...y, wod: clone(now) } }) })
}
/** The benchmark `k` as it would be done now: the same as last time while it can be, unless `anew`. */
export function benchNow(s: WodDoc, k: string, anew = false): Wod | null {
  const w = wodOf(s)
  const was = w.bench[k]
  if (!anew && was && canDo(was, w.athlete, w.kit)) return was
  const x = BENCH[k] && benchWod(BENCH[k]!, w.athlete, w.kit)
  return x ? freeze(s, { ...w, bench: {} }, x) : null
}
/** Writes the benchmark `k` as a routine of its own, to be started by hand. Its id, or null when it cannot be done. */
export function benchRoutine(s: WodDoc, k: string, anew = false, today: ISODate = todayISO()): string | null {
  const w = wodOf(s)
  const wod = benchNow(s, k, anew)
  if (!wod) return null
  const id = TEST_ID + k
  const setup = setupFor(w, { goal: 'general', weeks: 4, days: 3, minutes: 60, seed: 1 })
  const session: Session = { type: 'mixed', ...around({ wod }, setup, 1), wod }
  const r = sessionRoutine(session, { id, name: t('Benchmark'), minutes: 60, c: loadCtx(s, w.athlete, w.kit, 0, today) })
  s.routines = [...s.routines.filter(x => x.id !== id), r]
  saveWod(s, { bench: { ...w.bench, [k]: wod } })
  return id
}

/* ---------- the week on Home ---------- */

/** The running week's routines and queue, written from the plan. Sessions already done keep theirs. */
export function writeWeek(s: WodDoc, today: ISODate = todayISO(), startsOn?: ISODate): void {
  const w = wodOf(s)
  const c = w.cycle
  if (!c) return
  const week = c.plan[c.w]!
  const learnt = adaptNow(s, w)
  const mine = new Map<string, Routine>()
  c.order.forEach((i, at) => {
    const id = routineIdOf(c, c.w, i)
    const old = s.routines.find(r => r.id === id)
    const st = c.state[slotKey(c.w, i)]?.st
    // The queue only knows done or not: a session left out leaves it.
    if (st === 'skip') return
    if (st && old) { mine.set(id, old); return }
    const session = week[i]!
    const ctx = cycleCtx(s, w, session.kit || w.kit, today, learnt)
    mine.set(id, sessionRoutine(session, { id, name: t('W{0} D{1}', c.w + 1, at + 1), minutes: c.minutes, c: ctx }))
  })
  const others = s.routines.filter(r => !String(r.id).startsWith(`wod-${c.id}-`))
  s.routines = [...others, ...mine.values()]
  // Paused: the sessions are kept up to date, and Home has none of them.
  if (c.paused) return
  // In a mixed week each day is chosen (mixed.ts): nothing waits on Home.
  if (w.mix) { if (isOurs(s, c)) s.queue = null; return }
  const q = s.queue as (State['queue'] & { wod?: string }) | null | undefined
  s.queue = {
    ids: [...mine.keys()], since: c.since, label: t('WOD, week {0} of {1}', c.w + 1, c.weeks), wod: c.id,
    // Only the clock decides: a session named alike in an earlier cycle is not this one.
    strict: true, startsOn: startsOn || (q?.wod === c.id && q.startsOn) || today,
  }
}

/** Whether the week in charge is the cycle's own. */
export const isOurs = (s: WodDoc, c: Cycle): boolean => (s.queue as { wod?: string } | null | undefined)?.wod === c.id

/** A cycle from what the wizard asked, already generated, or null when the limits leave nothing to do. */
export function draftCycle(w: WodState, ask: { goal: Goal; weeks: number; days: number; minutes: number; seed?: number }, today: ISODate = todayISO()): Cycle | null {
  const seed = ask.seed ?? mix(Date.now() % 4294967296, Math.floor(Math.random() * 4294967296))
  const plan = generate(setupFor(w, { ...ask, seed }))
  if (!plan) return null
  return {
    id: uid(), v: RULES, goal: ask.goal, weeks: ask.weeks, days: ask.days, minutes: ask.minutes, seed, startedOn: today, w: 0, weekOf: today, since: 0,
    plan, state: {}, order: plan[0]!.map((_, i) => i), log: [], saved: null,
  }
}

/** Whether there is a plan of your own beside the cycle. */
export const ownPlan = (s: WodDoc): boolean => Object.values(s.week || {}).some(x => (x || []).length) || !!s.rotation || !!queueOf(s)
/** Your own plan out of the way of the cycle: what endCycle puts back. */
export function putAside(s: WodDoc, today: ISODate): unknown {
  const q = queueOf(s)
  const run = obj((s as Record<string, unknown>).programme)
  if (run.id) pauseProgramme(s, today)
  const saved = {
    week: clone(s.week || {}), scheduleMode: (s as Record<string, unknown>).scheduleMode ?? null, rotation: clone(s.rotation ?? null),
    pass: !!q && !!s.rotation && q.rotationId === (s.rotation as { id?: string }).id,
    queue: q && !q.rotationId ? clone(s.queue) : null,
    programme: run.id ? clone((s as Record<string, unknown>).programme) : null,
  }
  stopPass(s, today)
  Object.assign(s, { rotation: null, scheduleMode: 'week', programme: null, week: {} })
  return saved
}
/** What putAside kept, in place again. */
export function putBack(s: WodDoc, saved: unknown, today: ISODate, now: number): void {
  const sv = obj(saved)
  Object.assign(s, { week: clone(sv.week || {}), rotation: clone(sv.rotation ?? null), scheduleMode: sv.scheduleMode ?? null })
  if (sv.queue) s.queue = clone(sv.queue) as State['queue']
  if (sv.programme) {
    Object.assign(s, { programme: clone(sv.programme) })
    resumeProgramme(s, today)
    // Deleted meanwhile: its schedule goes too, and the plan from before it comes back.
    if (!programmeById(s, obj(sv.programme).id)) { endProgramme(s, today, now); return }
  }
  if (sv.pass && s.rotation) startPass(s, today, now)
}
/** The plan the cycle put aside, while it is still the one to come back: its schedule, and its programme if it was one. */
export function asideOf(S: WodDoc): { week: State['week']; rotation: unknown; scheduleMode: unknown; programme: { id: string } | null } | null {
  const { cycle: c, mix } = wodOf(S)
  const sv = obj(mix ? mix.saved : c?.saved)
  if (!mix && !c) return null
  if (c && ownPlan(isOurs(S, c) ? { ...S, queue: null } : S)) return null
  if (!sv.programme && !sv.queue && !sv.rotation && !Object.values(obj(sv.week)).some(x => (x as unknown[] | null)?.length)) return null
  return { week: (sv.week || {}) as State['week'], rotation: sv.rotation ?? null, scheduleMode: sv.scheduleMode ?? null, programme: (sv.programme as { id: string } | null) || null }
}
/** One plan at a time: the cycle pauses and the plan it had put aside is back, for that one or another to go on. False, with nothing changed, in the middle of a workout. */
export function stepAside(s: WodDoc, today: ISODate = todayISO(), now = Date.now()): boolean {
  const { mix } = wodOf(s)
  if (mix) {
    if (s.active) return false
    // A mixed week runs both: only its gym plan is back, for a new one to keep as the plan from before.
    putBack(s, mix.saved, today, now)
    return true
  }
  if (s.active && wodOf(s).cycle && !wodOf(s).cycle!.paused) return false
  pauseCycle(s, today, now)
  const c = wodOf(s).cycle
  if (c && asideOf(s)) { putBack(s, c.saved, today, now); saveWod(s, { cycle: { ...c, saved: null } }) }
  return true
}
/** The calendar week a cycle's week begun today is trained in. Late in it, it runs through the next one, or it would be over in two days. */
function weekFrom(s: WodDoc, today: ISODate): ISODate {
  const week = weekKey(today, weekStartOf(s))
  return daysBetween(week, today) >= 3 ? addDays(week, 7) : week
}

export function startCycle(s: WodDoc, draft: Cycle, today: ISODate = todayISO(), now = Date.now()): void {
  if (wodOf(s).cycle) endCycle(s, today, now)
  const c = clone(draft)
  c.saved = wodOf(s).mix ? null : putAside(s, today)
  c.startedOn = today
  c.since = now
  c.weekOf = weekFrom(s, today)
  freezePlan(s, c)
  saveWod(s, { cycle: c, last: { goal: c.goal, weeks: c.weeks, days: c.days, minutes: c.minutes } })
  writeWeek(s, today, today)
}

/** Ends the cycle, finished or not: its routines go, your plan comes back, a line of it stays. */
export function endCycle(s: WodDoc, today: ISODate = todayISO(), now = Date.now()): PastCycle | null {
  const w = wodOf(s)
  const c = w.cycle
  if (!c) return null
  s.routines = s.routines.filter(r => !String(r.id).startsWith(`wod-${c.id}-`))
  if (isOurs(s, c)) s.queue = null
  // A plan made while the cycle ran is newer than the one put aside: it stays.
  if (!ownPlan(s)) putBack(s, c.saved, today, now)
  const done = Object.values(c.state).filter(x => x.st === 'done').length
  const came = Object.keys(c.state)
  const ran = came.reduce((n, k) => Math.max(n, Number(k.split('-')[0]) + 1), 0)
  const past: PastCycle = { id: c.id, goal: c.goal, weeks: c.weeks, days: c.days, startedOn: c.startedOn, endedOn: today, done, total: c.plan.reduce((n, x) => n + x.length, 0), due: came.length, ran, minutes: c.minutes }
  saveWod(s, { cycle: null, past: [past, ...w.past].slice(0, PAST_MAX) })
  return past
}

/* ---------- a pause ---------- */

/** Stops the cycle where it is: off Home, and no week goes by until resumeCycle. */
export function pauseCycle(s: WodDoc, today: ISODate = todayISO(), now = Date.now()): void {
  if (s.active) return
  syncCycle(s, today, now)
  const w = wodOf(s)
  if (!w.cycle || w.cycle.paused) return
  const c = clone(w.cycle)
  if (isOurs(s, c)) s.queue = null
  c.paused = today
  log(c, { d: today, k: 'pause' })
  saveWod(s, { cycle: c })
}
/** Goes on in the same week, with the sessions it had left. What was trained of it meanwhile counts. */
export function resumeCycle(s: WodDoc, today: ISODate = todayISO(), now = Date.now()): void {
  const w = wodOf(s)
  if (!w.cycle?.paused) return
  const c = clone(w.cycle)
  log(c, { d: today, k: 'resume', t: String(Math.max(0, daysBetween(c.paused!, today))) })
  delete c.paused
  // A plan made during the pause is newer than the one put aside: that is the one to come back.
  if (!w.mix && ownPlan(s)) c.saved = putAside(s, today)
  const week = weekFrom(s, today)
  if (week > c.weekOf) c.weekOf = week
  saveWod(s, { cycle: c })
  syncCycle(s, today, now)
}

/* ---------- how it went ---------- */

/** Notes on `c` what changed between two readings, one line per lift and day. True when something did. */
function noteAdapt(c: Cycle, was: Adapt, now: Adapt, today: ISODate): boolean {
  let moved = false
  const row = (k: 'load' | 'vol', key: string, v: number): void => {
    moved = true
    c.log = c.log.filter(r => !(r.d === today && r.k === k && String(r.t).split(':')[0] === key))
    log(c, { d: today, k, t: `${key}:${v}` })
  }
  for (const k of new Set([...Object.keys(was.tune), ...Object.keys(now.tune)])) if ((was.tune[k] || 0) !== (now.tune[k] || 0)) row('load', k, now.tune[k] || 0)
  if (was.cut !== now.cut) row('vol', 'wod', now.cut)
  return moved
}
/** "How did it go?" for a workout, or null to take it back. What is still to come this week follows. */
export function saveFeel(s: WodDoc, wid: string | number, v: Feel | null, today: ISODate = todayISO()): void {
  const w = wodOf(s)
  const was = adaptNow(s, w)
  const feels = { ...w.feels }
  if (v == null) delete feels[String(wid)]; else feels[String(wid)] = v
  saveWod(s, { feels })
  retune(s, was, today)
}
function retune(s: WodDoc, was: Adapt, today: ISODate): void {
  const w = wodOf(s)
  if (!w.cycle) return
  const c = clone(w.cycle)
  if (!noteAdapt(c, was, adaptNow(s, w), today)) return
  saveWod(s, { cycle: c })
  writeWeek(s, today)
}
/** A yes or a no to something the app proposed (adapt.ts Ask). */
export function answerAsk(s: WodDoc, id: string, yes: boolean, today: ISODate = todayISO()): void {
  const w = wodOf(s)
  const was = adaptNow(s, w)
  const ask = was.asks.find(x => x.id === id)
  if (!w.cycle || !ask) return
  const c = clone(w.cycle)
  c.answers = { ...(c.answers || {}), [id]: yes ? 'yes' : 'no' }
  if (yes && ask.kind === 'light') {
    const plan = lightWeekSooner(c, w.prefs.maxHard)
    if (plan) { c.plan = plan.map((week, i) => (i === c.w + 1 ? week.map(unadapt) : week)); c.order = c.plan[c.w]!.map((_, i) => i) }
    else for (const i of openSlots(c)) c.plan[c.w]![i] = lighten(c.plan[c.w]![i]!)
    log(c, { d: today, k: 'light' })
    saveWod(s, { cycle: c })
    writeWeek(s, today)
    return
  }
  saveWod(s, { cycle: c })
  retune(s, was, today)
}

/* ---------- moving on ---------- */

const doneNow = (s: WodDoc, c: Cycle): { i: number; w: Workout }[] => openSlots(c).flatMap(i => {
  const id = routineIdOf(c, c.w, i)
  const hit = s.workouts.find(x => ridsOf(x).includes(id) && (x.start ?? 0) >= c.since)
  return hit ? [{ i, w: hit }] : []
})
const lastTrained = (s: WodDoc, c: Cycle, today: ISODate): ISODate => s.workouts.reduce((d, w) => (w.d && w.d <= today && w.d > d ? w.d : d), c.startedOn)

function nextWeek(s: WodDoc, c: Cycle, weekOf: ISODate, startsOn: ISODate, today: ISODate, now: number): void {
  if (c.w + 1 >= c.weeks) { saveWod(s, { cycle: c }); endCycle(s, today, now); return }
  // The last two strength days of the cycle, if both were lost: strength leads the new week.
  const strong: string[] = []
  for (let w = 0; w <= c.w; w++) c.plan[w]!.forEach((x, i) => { const st = c.state[slotKey(w, i)]; if (hasStrength(x) && st) strong.push(st.st) })
  c.w++
  c.weekOf = weekOf
  c.since = now
  delete c.ease
  if (c.easeNext) c.ease = c.easeNext
  delete c.easeNext
  const week = c.plan[c.w]!
  c.order = week.map((_, i) => i)
  if (strong.length >= 2 && strong.slice(-2).every(x => x !== 'done')) {
    const first = c.order.find(i => hasStrength(week[i]))
    if (first != null && first !== 0) { c.order = [first, ...c.order.filter(i => i !== first)]; log(c, { d: today, k: 'order' }) }
  }
  saveWod(s, { cycle: c })
  writeWeek(s, today, startsOn)
}

/** Whether syncCycle has anything to do, asked on every change without copying the state. */
export function needsSync(S: WodDoc, today: ISODate = todayISO()): boolean {
  const w = wodOf(S)
  const c = w.cycle
  if (!c || c.paused || S.active) return false
  if (doneNow(S, c).length || !openSlots(c).length) return true
  if (weekKey(today, weekStartOf(S)) > c.weekOf) return true
  if (isOurs(S, c) === !!w.mix) return true
  return easeFor(w.prefs, daysBetween(lastTrained(S, c, today), today)) > (c.ease || 0)
}

/**
 * Brings the cycle up to the log and the calendar: finished sessions ticked, a finished or an old
 * week moved on, a softer week after a long break, the cycle ended after its last session.
 */
export function syncCycle(s: WodDoc, today: ISODate = todayISO(), now = Date.now()): void {
  const w = wodOf(s)
  if (!w.cycle || w.cycle.paused || s.active) return
  const c = clone(w.cycle)
  const ws = weekStartOf(s)
  const gapBefore = daysBetween(lastTrained(s, c, today), today)
  const was = adaptNow(s, w)
  const ticked = doneNow(s, c)
  for (const { i, w: x } of ticked) c.state[slotKey(c.w, i)] = { st: 'done', d: x.d || today, ...(x.id != null ? { wid: x.id as string } : {}), ...(c.ease ? { soft: true } : {}) }
  for (const { i, w: x } of ticked) noteTest(s, c, i, x)
  const learnt = noteAdapt(c, was, adaptNow(s, { ...w, cycle: c }), today)
  const cal = weekKey(today, ws)
  if (!openSlots(c).length) {
    // Finished: the next one is for the next calendar week (Home offers to start it now).
    const next = w.mix || cal > c.weekOf ? cal : addDays(c.weekOf > cal ? cal : c.weekOf, 7)
    nextWeek(s, c, next, next, today, now)
    return
  }
  if (cal > c.weekOf) {
    const trained = c.plan[c.w]!.some((_, i) => c.state[slotKey(c.w, i)]?.st === 'done')
    // In a mixed week nothing is dropped: its sessions wait until they are trained.
    if (trained && !w.mix) {
      for (const i of openSlots(c)) { c.state[slotKey(c.w, i)] = { st: 'miss', d: today }; log(c, { d: today, k: 'miss', s: i }) }
      nextWeek(s, c, cal, today, today, now)
      const after = wodOf(s)
      const ease = easeFor(after.prefs, gapBefore)
      if (after.cycle && ease > (after.cycle.ease || 0)) softStart(s, ease, today, gapBefore)
      return
    }
    c.weekOf = cal
  }
  saveWod(s, { cycle: c })
  const ease = easeFor(w.prefs, gapBefore)
  if (ease > (c.ease || 0)) { softStart(s, ease, today, gapBefore); return }
  if (isOurs(s, c) === !!w.mix) writeWeek(s, today, today)
  else if (learnt) writeWeek(s, today)
}
export function softStart(s: WodDoc, ease: number, today: ISODate, gap: number): void {
  const c = clone(wodOf(s).cycle!)
  c.ease = ease
  if (gap > LONG_BREAK) c.easeNext = LONG_NEXT
  log(c, { d: today, k: 'ease', t: String(ease) })
  saveWod(s, { cycle: c })
  writeWeek(s, today, today)
}
/** The next week, waiting for its Monday, from today. */
export function startWeekNow(s: WodDoc, today: ISODate = todayISO()): void { if (wodOf(s).cycle) writeWeek(s, today, today) }

/* ---------- changing it ---------- */

function editSession(s: WodDoc, i: number, f: (x: Session, setup: Setup, c: Cycle) => Session | null, row: Omit<LogRow, 'w' | 's' | 'd'>, today: ISODate): boolean {
  const w = wodOf(s)
  if (!w.cycle || w.cycle.state[slotKey(w.cycle.w, i)]) return false
  const c = clone(w.cycle)
  const cur = c.plan[c.w]?.[i]
  const next = cur && f(cur, setupFor(w, c), c)
  if (!next) return false
  c.plan[c.w]![i] = next
  log(c, { d: today, s: i, ...row })
  saveWod(s, { cycle: c })
  writeWeek(s, today)
  return true
}
/** "I have this today": the session adapted to `kit`, the rest of the cycle untouched. Null: as written. */
export const setTodayKit = (s: WodDoc, i: number, kit: Kit | null, today: ISODate = todayISO()): boolean =>
  editSession(s, i, (x, setup) => (kit ? adaptTo(x, kit, setup) : unadapt(x)), { k: 'kit' }, today)
export const changeWod = (s: WodDoc, i: number, today: ISODate = todayISO()): boolean =>
  editSession(s, i, (_x, setup, c) => rerollWod(c.plan, c.w, i, setup), { k: 'wod' }, today)
export const changeMove = (s: WodDoc, i: number, at: number, to: string, today: ISODate = todayISO()): boolean =>
  editSession(s, i, (x, setup) => swapMove(x, at, to, setup), { k: 'move', t: to }, today)

/** Leaves a session out. It is not made up for later. */
export function skipSession(s: WodDoc, i: number, today: ISODate = todayISO(), now = Date.now()): void {
  const w = wodOf(s)
  if (!w.cycle || w.cycle.state[slotKey(w.cycle.w, i)]) return
  const c = clone(w.cycle)
  c.state[slotKey(c.w, i)] = { st: 'skip', d: today }
  log(c, { d: today, s: i, k: 'skip' })
  saveWod(s, { cycle: c })
  if (!openSlots(c).length) { syncCycle(s, today, now); return }
  writeWeek(s, today)
}
/** Session `i` next, the others after it as they were. */
export function putFirst(s: WodDoc, i: number, today: ISODate = todayISO()): void {
  const w = wodOf(s)
  if (!w.cycle || !openSlots(w.cycle).includes(i)) return
  const c = clone(w.cycle)
  const done = c.order.filter(x => c.state[slotKey(c.w, x)])
  c.order = [...done, i, ...c.order.filter(x => x !== i && !done.includes(x))]
  log(c, { d: today, s: i, k: 'order' })
  saveWod(s, { cycle: c })
  writeWeek(s, today)
}
/** What is left of this week as a light week. */
export function lightWeek(s: WodDoc, today: ISODate = todayISO()): void {
  const w = wodOf(s)
  if (!w.cycle) return
  const c = clone(w.cycle)
  for (const i of openSlots(c)) c.plan[c.w]![i] = lighten(c.plan[c.w]![i]!)
  log(c, { d: today, k: 'deload' })
  saveWod(s, { cycle: c })
  writeWeek(s, today)
}
/** The benchmark what is left of the running cycle is written with: its own, a new one (undefined) or none (null). */
function testLeft(w: WodState): Wod | null | undefined {
  const c = w.cycle!
  // Written before there were any.
  if (!(c.v >= 2)) return null
  const own = c.plan[c.weeks - 1]?.map(x => x.base?.wod || x.wod).find(x => x.bench)
  if (own && canDo(own, w.athlete, w.kit)) return clone(own)
  const first = c.plan[0]!.some((_, i) => { const st = c.state[slotKey(0, i)]; return st?.wid != null && !!w.tests[String(st.wid)] })
  return first ? null : undefined
}
/**
 * The setup changed (days, minutes, kit, skills, a sore knee): what is still to come is written
 * again. What was done stays as it was, and so does the week in the cycle. False when the new limits
 * leave nothing to program: nothing is changed then.
 */
export function replan(s: WodDoc, change: { days?: number; minutes?: number; goal?: Goal } = {}, today: ISODate = todayISO()): boolean {
  const w = wodOf(s)
  if (!w.cycle) return false
  const c = { ...clone(w.cycle), ...change }
  const plan = generate(setupFor(w, c), testLeft(w))
  if (!plan) return false
  // Every slot keeps its number, so the log and the finished workouts still find theirs: what is
  // done stays, what is open takes the new plan's, and a slot the shorter week has no room for goes.
  const old = c.plan[c.w]!
  const fresh = plan[c.w]!
  const settled = old.map((_, i) => i).filter(i => c.state[slotKey(c.w, i)])
  const size = Math.max(fresh.length, ...settled.map(i => i + 1))
  const week = Array.from({ length: size }, (_, i) => (settled.includes(i) ? old[i]! : fresh[i] ? (old[i]?.deload ? lighten(fresh[i]!) : fresh[i]!) : old[i]!))
  for (let i = fresh.length; i < size; i++) if (!settled.includes(i)) c.state[slotKey(c.w, i)] = { st: 'skip', d: today }
  c.plan = [...c.plan.slice(0, c.w), week, ...plan.slice(c.w + 1)]
  c.order = [...c.order.filter(i => i < size), ...week.map((_, i) => i).filter(i => !c.order.includes(i))]
  freezePlan(s, c)
  log(c, { d: today, k: 'replan' })
  saveWod(s, { cycle: c })
  if (!openSlots(c).length) syncCycle(s, today)
  else writeWeek(s, today)
  return true
}

/* ---------- today without the bar ---------- */

/** With `kit` today, session `i`'s strength cannot be done as written: what else this week can. */
export function liftElsewhere(S: WodDoc, i: number, kit: Kit): { fits: boolean; others: number[] } {
  const w = wodOf(S)
  const c = w.cycle
  if (!c) return { fits: true, others: [] }
  const week = c.plan[c.w]!
  const as = (x: Session): Session => unadapt(x)
  if (liftFits(as(week[i]!), w.athlete, kit)) return { fits: true, others: [] }
  // Worth changing the order for: its own lift can be done, and at most one movement has to give way.
  const cost = (j: number): number => (liftFits(as(week[j]!), w.athlete, kit) ? adaptTo(as(week[j]!), kit, setupFor(w, c)).swaps!.length : 99)
  const others = openSlots(c).filter(j => j !== i).map(j => ({ j, n: cost(j) })).filter(x => x.n <= 1).sort((a, b) => a.n - b.n || c.order.indexOf(a.j) - c.order.indexOf(b.j))
  return { fits: false, others: others.map(x => x.j) }
}

/** "3 of 12 sessions": what is done of the whole cycle. */
export const progressOf = (c: Cycle): { done: number; total: number } => ({ done: Object.values(c.state).filter(x => x.st === 'done').length, total: c.plan.reduce((n, x) => n + x.length, 0) })
