// What openGym WOD shows of the way so far (views/WodProgress.jsx): benchmarks, estimated 1RMs, how
// hard the weeks were and how much of the cycles was done. Read off the log every time.
import { e1rmSeries } from '../onerm.ts'
import { todayISO, weekKey, weekStartOf } from '../format.ts'
import { LIFTS } from './moves.ts'
import { feelOf } from './adapt.ts'
import { attempts, beforeOf, gain } from './bench.ts'
import type { Attempt } from './bench.ts'
import type { E1rmPoint } from '../../types/training.ts'
import type { ISODate, Workout } from '../../types/model.ts'
import type { WodDoc, WodState } from './types.ts'

export interface TestRow { k: string; list: { x: Attempt; was: Attempt | null; gain: ReturnType<typeof gain> | null }[] }
/** Every benchmark done, the one done last first, its attempts newest first. */
export function testRows(S: WodDoc, w: WodState): TestRow[] {
  const all = attempts(S, w.tests)
  return [...new Set([...all].reverse().map(x => x.k))].map(k => ({
    k, list: all.filter(x => x.k === k).reverse().map(x => { const was = beforeOf(all, x); return { x, was, gain: was && gain(x, was) } }),
  }))
}

const HALF_YEAR = 182 * 86400000
export interface LiftRow { k: string; id: string; points: E1rmPoint[]; from: number; to: number }
/** The best estimate of each day in the last half year, for the bar lifts with at least one. */
export function liftRows(S: WodDoc, now = Date.now()): LiftRow[] {
  return LIFTS.filter(l => l.ref).flatMap(l => {
    const day = new Map<string, E1rmPoint>()
    for (const p of e1rmSeries(S, l.id)) if (p.d && p.y > 0 && now - p.t <= HALF_YEAR) { const was = day.get(p.d); if (!was || p.y > was.y) day.set(p.d, p) }
    const points = [...day.values()].sort((a, b) => a.t - b.t)
    return points.length ? [{ k: l.k, id: l.id, points, from: points[0]!.y, to: points[points.length - 1]!.y }] : []
  })
}

const ridsOf = (w: Workout): string[] => (Array.isArray(w.routineIds) ? w.routineIds : w.routineId ? [w.routineId] : []).map(String)
/** A session of a cycle, this one or an earlier one. */
export const isCycleWorkout = (w: Workout): boolean => ridsOf(w).some(id => id.startsWith('wod-'))
export interface WeekRow { week: ISODate; feels: (number | null)[]; mean: number | null }
/** The last `n` calendar weeks with a session in them, newest first: how each one went. */
export function weekRows(S: WodDoc, w: WodState, n = 8, today: ISODate = todayISO()): WeekRow[] {
  const by = new Map<ISODate, (number | null)[]>()
  const mine = (S.workouts || []).filter(x => x.d && x.d <= today && isCycleWorkout(x)).sort((a, b) => (a.start ?? 0) - (b.start ?? 0))
  for (const x of mine) { const k = weekKey(x.d, weekStartOf(S)); by.set(k, [...(by.get(k) || []), feelOf(x, w.feels)]) }
  return [...by].sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, n).map(([week, feels]) => {
    const said = feels.filter((f): f is number => f != null)
    return { week, feels, mean: said.length ? said.reduce((a, b) => a + b, 0) / said.length : null }
  })
}
