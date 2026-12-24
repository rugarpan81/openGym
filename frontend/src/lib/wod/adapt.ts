// What a running WOD cycle learns from how its sessions went (lib/wod/). Read off the log and the
// answers to "How did it go?" every time, never stored: a session edited, deleted or rated later
// simply gives another reading. It moves two things and proposes a third.
//
//   the lift     a step of 2.5 % per session, up when it was easy and down when it was too much or
//                reps were missed. Up to 5 % by itself; every step past that is asked for.
//   the WOD      10 % less after two hard sessions in a row, 20 % when both were too much, and back
//                to the whole of it after two good ones. Never more than was written.
//   a light week proposed when two of the last three sessions were too much. Never taken alone.
//
// THE SETS SPEAK FIRST. Reps missed at the planned weight, then the RPE on the sets, then the answer
// for the whole session: a WOD that went badly says little about a squat rated RPE 7.
//
// A NEW 1RM IS THE STEP. The percentages already follow the 1RM, so a session that raised it takes
// its share off what was added here, and adds nothing itself.
import { e1rmSeries } from '../onerm.ts'
import { workoutAt } from '../history.ts'
import { rirOf } from '../effort.ts'
import { isWarmupRow } from '../workout-model.ts'
import { LIFT } from './moves.ts'
import type { LiftDef } from './moves.ts'
import type { Workout } from '../../types/model.ts'
import type { Athlete, Cycle, Feel, Session, WodDoc } from './types.ts'

export const EASY = 1, RIGHT = 2, HARD = 3, TOO_MUCH = 4
export const STEP = 2.5
/** What a lift moves by itself, and the most it moves at all in one cycle, in %. */
export const AUTO = 5
export const MOST = 15
/** RPE away from the planned one before it counts. */
const RPE_OFF = 1.5
const FRESH_MS = 180 * 86400000
const LB = 2.2046226

export type Ask = { id: string; kind: 'load'; k: string; dir: 1 | -1 } | { id: string; kind: 'light' }
export interface Adapt {
  /** Percent on top of (or off) a lift's planned weight, by lift. */
  tune: Record<string, number>
  /** Percent off the WODs. */
  cut: number
  asks: Ask[]
}
export const NO_ADAPT: Adapt = { tune: {}, cut: 0, asks: [] }

interface Done { x: Session; w: Workout; soft: boolean; key: string }
/** The cycle's finished sessions that are still in the log, oldest first. */
export function doneSessions(S: WodDoc, c: Cycle): Done[] {
  const byId = new Map((S.workouts || []).map(w => [String(w.id), w]))
  return Object.entries(c.state).flatMap(([key, st]) => {
    const [w, i] = key.split('-').map(Number)
    const x = c.plan[w!]?.[i!]
    const hit = st.st === 'done' && st.wid != null ? byId.get(String(st.wid)) : undefined
    return x && hit ? [{ x, w: hit, soft: !!st.soft || !!x.deload, key }] : []
  }).sort((a, b) => (a.w.start ?? 0) - (b.w.start ?? 0))
}

interface Run { mode?: string; sg?: unknown; ended?: string; cfg?: { rounds?: number; scheme?: number[] }; stations?: { done?: number }[] }
/** How much of a For Time was done, 0 to 1, or null when there was none or it was stopped by hand. */
export function shareDone(w: Workout): number | null {
  const run = (Array.isArray(w.circuits) ? w.circuits as Run[] : []).find(r => r?.mode === 'fortime')
  if (!run || !run.stations?.length) return null
  if (run.ended === 'done') return 1
  if (run.ended !== 'cap') return null
  const scheme = run.cfg?.scheme
  const per = scheme?.length ? scheme : Array.from({ length: Math.max(1, run.cfg?.rounds || 1) }, () => 1)
  const all = per.reduce((a, b) => a + b, 0) * run.stations.length
  const got = run.stations.reduce((n, s) => n + per.slice(0, Math.max(0, s.done || 0)).reduce((a, b) => a + b, 0), 0)
  return all > 0 ? Math.min(1, got / all) : null
}
/** How a session went, 1 to 4: the answer given, or worse when the cap says so. Null: nothing known. */
export function feelOf(w: Workout, feels: Record<string, Feel>): number | null {
  const said = feels[String(w.id)] ?? null
  const share = shareDone(w)
  const cap = share == null || share >= 1 ? null : share < 2 / 3 ? TOO_MUCH : HARD
  return said == null ? cap : cap == null ? said : Math.max(said, cap)
}

/** How much a workout raised a lift's 1RM, in %. Null when there was none to raise. */
function riseOf(S: WodDoc, l: LiftDef, w: Workout, a: Athlete): number | null {
  const at = workoutAt(w)
  let before = 0, now = 0
  for (const p of e1rmSeries(S, l.id)) {
    if (p.t === at) now = Math.max(now, p.y)
    else if (p.t < at && at - p.t <= FRESH_MS) before = Math.max(before, p.y)
  }
  const m = l.ref ? a.marks?.[l.ref] : undefined
  if (m && m.w > 0) { const u = S.unit || 'kg'; before = Math.max(before, m.u === u ? m.w : u === 'lb' ? m.w * LB : m.w / LB) }
  return before > 0 ? Math.max(0, (now / before - 1) * 100) : null
}

/** Which way a session says its lift should go: 1, -1 or 0. */
export function liftSays(x: Session, w: Workout, feel: Feel | null): -1 | 0 | 1 {
  const st = x.strength
  const entry = st && (w.entries || []).find(e => e.id === LIFT[st.k]?.id && !e.sg)
  if (!st || !entry) return 0
  const rows = entry.sets.filter(s => s.done && !isWarmupRow(s))
  if (!rows.length) return 0
  const reps = Number(entry.target?.reps) || 0
  const kg = Number(entry.target?.weight) || 0
  // Only the planned weight, or less, tells a missed rep from a heavier set taken on purpose.
  if (reps > 0 && rows.some(s => (Number(s.r) || 0) < reps && (Number(s.w) || 0) <= kg * 1.01)) return -1
  const rated = rows.map(rirOf).filter((r): r is number => r != null)
  const off = rated.length ? 10 - Math.min(...rated) - st.rpe : null
  const says = off != null ? (off >= RPE_OFF ? -1 : off <= -RPE_OFF ? 1 : 0) : feel === TOO_MUCH ? -1 : feel === EASY ? 1 : 0
  // Easy with less on the bar than planned is not a reason to add any.
  return says === 1 && rows.some(s => (Number(s.w) || 0) < kg * 0.99) ? 0 : says
}

export function adaptOf(S: WodDoc, c: Cycle, feels: Record<string, Feel>, a: Athlete): Adapt {
  const done = doneSessions(S, c)
  const answers = c.answers || {}
  const tune: Record<string, number> = {}
  const open = new Map<string, Ask>()
  for (const { x, w, soft } of done) {
    const k = x.strength?.k
    // A light day is meant to be easy.
    if (!k || soft) continue
    const l = LIFT[k]!
    const rise = riseOf(S, l, w, a)
    open.delete(k)
    if (rise && (tune[k] || 0) > 0) tune[k] = Math.max(0, tune[k]! - rise)
    // No 1RM yet: the session was there to find one.
    if (rise == null && l.ref) continue
    const dir = liftSays(x, w, feels[String(w.id)] ?? null)
    if (!dir || (dir > 0 && rise)) continue
    const now = tune[k] || 0
    const next = now + dir * STEP
    if (Math.abs(next) > MOST) continue
    if (Math.abs(next) > AUTO && Math.abs(next) > Math.abs(now)) {
      const id = `${w.id}:${k}`
      if (!answers[id]) { open.set(k, { id, kind: 'load', k, dir }); continue }
      if (answers[id] === 'no') continue
    }
    tune[k] = next
  }
  for (const k of Object.keys(tune)) { tune[k] = Math.round(tune[k]! * 10) / 10; if (!tune[k]) delete tune[k] }

  let cut = 0, good = 0, last = 0
  let recent: { id: string; f: number }[] = []
  for (const { w, soft } of done) {
    // A light day starts the count for the next light week again.
    if (soft) recent = []
    const f = feelOf(w, feels)
    if (f == null) continue
    if (!soft) recent = [...recent, { id: String(w.id), f }].slice(-3)
    if (f >= HARD) {
      if (last >= HARD) cut = Math.max(cut, f === TOO_MUCH && last === TOO_MUCH ? 20 : 10)
      good = 0
      last = f
    } else if (!soft) {
      if (++good >= 2) cut = 0
      last = f
    }
  }
  const asks = [...open.values()]
  const tip = recent[recent.length - 1]
  if (tip && tip.f === TOO_MUCH && recent.filter(r => r.f === TOO_MUCH).length >= 2 && !answers[`${tip.id}:light`] && lightFits(c)) asks.unshift({ id: `${tip.id}:light`, kind: 'light' })
  return { tune, cut, asks }
}

export const isLight = (week: Session[] | undefined): boolean => !!week?.length && week.every(x => x.deload)
const settled = (c: Cycle): number => c.plan[c.w]!.filter((_, i) => c.state[`${c.w}-${i}`]).length
/** Whether a light week now would change anything: not in one, nor with the next one days away. */
function lightFits(c: Cycle): boolean {
  if (c.ease) return false
  const left = c.plan[c.w]!.filter((_, i) => !c.state[`${c.w}-${i}`])
  if (!left.length || left.every(x => x.deload)) return false
  return !(settled(c) > 0 && isLight(c.plan[c.w + 1]))
}
/**
 * The planned light week moved to the running one, the weeks between one later, or null: the week
 * has begun, there is none ahead, or it would leave more hard weeks in a row than allowed.
 */
export function lightWeekSooner(c: Cycle, maxHard: number): Session[][] | null {
  if (settled(c) > 0) return null
  const at = c.plan.findIndex((week, i) => i > c.w && isLight(week))
  if (at < 0) return null
  const plan = [...c.plan]
  const [light] = plan.splice(at, 1)
  plan.splice(c.w, 0, light!)
  let run = 0
  for (const week of plan) { run = isLight(week) ? 0 : run + 1; if (run > maxHard) return null }
  return plan
}
