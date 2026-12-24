// The benchmarks of openGym WOD (lib/wod/): workouts done again, exactly as they were, to see what
// changed. A cycle has one in its first week and the same one in its last; the rest are there to be
// started by hand, and Murph only that way.
//
// FROZEN. A benchmark keeps its movements, reps, clock and kilos (Wod.fix). Whatever changes one of
// them, a swap, a light week, a softer return, turns it into an ordinary WOD: it is not one anymore.
//
// THE RESULT IS READ OFF THE WORKOUT, never stored. Two attempts are held against each other only
// when what was really lifted and asked for is the same (Attempt.sig).
import { MOVE, blocked, lvl } from './moves.ts'
import type { Athlete, Dose, Goal, Kit, Wod, WodDoc, WodMode } from './types.ts'
import type { ISODate, Workout } from '../../types/model.ts'
import { isWarmupRow } from '../workout-model.ts'

type Three = [number, number, number]
/** A place in the workout: who can take it, best first, with the factor its amount takes. */
interface Spot { any: [string, number][]; n: Three }
export interface Bench {
  k: string; en: string; es: string
  mode: Extract<WodMode, 'amrap' | 'fortime'>
  /** Minutes: an AMRAP's clock, a For Time's cap. Beginner, scaled, Rx, like everything below. */
  min: Three
  rounds?: number
  scheme?: [number[], number[], number[]]
  spots: Spot[]
  good?: Goal[]
  /** Never put in a cycle: hours of recovery, not one of its sessions. */
  hand?: boolean
}
const as = (n: Three, ...any: (string | [string, number])[]): Spot => ({ n, any: any.map(x => (typeof x === 'string' ? [x, 1] : x)) })
const PULL = ['pullup', 'jumppull', 'ringrow', 'rowdb', 'rowkb', 'rowband']
const S0: Three = [0, 0, 0]
const RUN: (string | [string, number])[] = ['run', ['row', 1.25], ['ski', 1.25]]

export const BENCHES: Bench[] = [
  { k: 'cindy', en: 'Cindy', es: 'Cindy', mode: 'amrap', min: [12, 20, 20], good: ['gymnastics', 'general'], spots: [as([4, 5, 5], ...PULL), as([6, 8, 10], 'pushup', 'kneepush'), as([9, 12, 15], 'airsq')] },
  { k: 'helen', en: 'Helen', es: 'Helen', mode: 'fortime', min: [16, 16, 16], rounds: 3, good: ['endurance', 'general'], spots: [as([200, 400, 400], ...RUN), as([12, 15, 21], 'swing', 'swingdb'), as([6, 9, 12], ...PULL)] },
  { k: 'fran', en: 'Fran', es: 'Fran', mode: 'fortime', min: [12, 12, 10], scheme: [[15, 12, 9], [15, 12, 9], [21, 15, 9]], good: ['strength'], spots: [as(S0, 'thruster', 'thrusterdb', 'thrusterkb'), as(S0, ...PULL)] },
  { k: 'diane', en: 'Diane', es: 'Diane', mode: 'fortime', min: [12, 12, 12], scheme: [[12, 9, 6], [12, 9, 6], [21, 15, 9]], good: ['strength'], spots: [as(S0, 'deadwod', 'deaddb', 'deadkb'), as(S0, 'hspu', 'pike', 'pushup')] },
  { k: 'grace', en: 'Grace', es: 'Grace', mode: 'fortime', min: [10, 10, 10], rounds: 3, good: ['strength'], spots: [as([5, 7, 10], 'cj')] },
  { k: 'annie', en: 'Annie', es: 'Annie', mode: 'fortime', min: [10, 12, 14], scheme: [[30, 20, 10], [40, 30, 20, 10], [50, 40, 30, 20, 10]], good: ['gymnastics', 'endurance'], spots: [as(S0, 'du', 'su'), as(S0, 'situp')] },
  { k: 'karen', en: 'Karen', es: 'Karen', mode: 'fortime', min: [12, 12, 14], rounds: 5, good: ['endurance'], spots: [as([12, 20, 30], 'wallball')] },
  { k: 'row', en: 'Row test', es: 'Test de remo', mode: 'fortime', min: [12, 12, 12], rounds: 4, good: ['endurance'], spots: [as([250, 350, 500], 'row')] },
  { k: 'bells', en: 'Weight test', es: 'Test con pesas', mode: 'amrap', min: [12, 12, 12], good: ['strength', 'general'], spots: [as([10, 12, 15], 'swing', 'swingdb', 'deadkb', 'deaddb'), as([8, 10, 12], 'gobletkb', 'gobletdb'), as([4, 6, 8], 'burpee', 'pushup', 'situp')] },
  { k: 'base', en: 'Bodyweight test', es: 'Test sin material', mode: 'amrap', min: [10, 10, 10], spots: [as([6, 8, 10], 'pushup', 'kneepush'), as([10, 12, 15], 'airsq', 'bridge'), as([8, 10, 12], 'situp', 'legraise', 'superman')] },
  { k: 'murph', en: 'Murph', es: 'Murph', mode: 'fortime', min: [60, 60, 60], rounds: 1, hand: true, spots: [as([400, 800, 1600], 'run'), as([25, 50, 100], 'pullup', 'jumppull', 'ringrow'), as([50, 100, 200], 'pushup', 'kneepush'), as([75, 150, 300], 'airsq'), as([400, 800, 1600], 'run')] },
]
export const BENCH: Record<string, Bench> = Object.fromEntries(BENCHES.map(b => [b.k, b]))

/** The benchmark as this athlete does it with this kit, or null when one of its places has nobody. */
export function benchWod(b: Bench, a: Athlete, kit: Kit): Wod | null {
  const level = lvl(a.level)
  const scheme = b.scheme?.[level]
  const moves: Dose[] = []
  for (const spot of b.spots) {
    // A beginner's push-ups are on the knees when there is a choice.
    const any = level === 0 && spot.any.some(x => x[0] === 'kneepush') ? [...spot.any].reverse() : spot.any
    // Nor more of anything than this level does in one WOD: a beginner's few pull-ups become jumping ones.
    const most = (f: number): number => (b.mode === 'amrap' || b.hand ? 0 : scheme ? scheme.reduce((p, q) => p + q, 0) : spot.n[level]! * f * (b.rounds || 1))
    const hit = any.find(([k, f]) => !blocked(MOVE[k]!, a, kit) && most(f) <= MOVE[k]!.max[level]! && (b.hand || !moves.some(d => MOVE[d.k]!.id === MOVE[k]!.id)))
    if (!hit) return null
    moves.push({ k: hit[0], n: scheme ? scheme[0]! : Math.round(spot.n[level]! * hit[1]) })
  }
  const min = b.min[level]!
  const wod: Wod = { mode: b.mode, dom: min < 10 ? 'short' : min <= 15 ? 'medium' : 'long', moves, min, cap: min * 60, bench: b.k }
  if (b.mode === 'fortime') { wod.rounds = scheme ? scheme.length : b.rounds || 1; if (scheme) wod.scheme = [...scheme] }
  return wod
}
/** Whether a benchmark's WOD is the one its name stands for, and not one made to fit. */
export function asNamed(w: Wod): boolean {
  const b = w.bench ? BENCH[w.bench] : undefined
  if (!b) return false
  const scheme = b.scheme?.[2]
  return w.cap === b.min[2] * 60 && w.moves.length === b.spots.length && (!scheme || scheme.join() === w.scheme?.join())
    && w.moves.every((d, i) => d.k === b.spots[i]!.any[0]![0] && (!!scheme || d.n === b.spots[i]!.n[2]))
}
/** Everything in it can be done, with the very weights it was frozen at. */
export const canDo = (w: Wod, a: Athlete, kit: Kit): boolean => w.moves.every((d, i) => !!MOVE[d.k] && !blocked(MOVE[d.k]!, a, kit) && hasBell(w, i, kit))
/** Whether the bells there are today include the one a frozen movement was done with. */
export function hasBell(w: Wod, i: number, kit: Kit): boolean {
  const on = MOVE[w.moves[i]!.k]?.load?.on
  const kg = w.fix?.w[i]
  if (kg == null || (on !== 'db' && on !== 'kb')) return true
  const own = kit[on] || []
  const conv = (v: number): number => (kit.u === w.fix!.u ? v : kit.u === 'lb' ? v / 2.2046226 : v * 2.2046226)
  return !own.length || own.some(v => Math.abs(conv(v) - kg) < 0.6)
}
/** Not a benchmark anymore. */
export function plain(w: Wod): Wod { const { bench: _b, fix: _f, ...rest } = w; return rest }

/** The benchmark of a cycle: one that fits `budget` minutes, with as little changed as possible. */
export function pickBench(a: Athlete, kit: Kit, goal: Goal, budget: number, rand: () => number): Wod | null {
  const list = BENCHES.filter(b => !b.hand).flatMap(b => {
    const r = rand()
    const wod = benchWod(b, a, kit)
    if (!wod || wod.min > budget) return []
    // A bar without a 1RM to load it from opens empty: nothing to measure by.
    if (wod.moves.some(d => { const l = MOVE[d.k]!.load; return l?.on === 'bar' && !a.marks?.[l.ref] })) return []
    const changed = wod.moves.filter((d, i) => d.k !== b.spots[i]!.any[0]![0]).length
    return [{ wod, k: b.k, s: r * 3 - changed + (b.good?.includes(goal) ? 1.5 : 0) + (budget >= 24 && wod.min >= 14 ? 1 : 0) - (b.k === 'base' && kit.items.some(k => k !== 'wall' && k !== 'run') ? 2 : 0) }]
  }).sort((x, y) => y.s - x.s || (x.k < y.k ? -1 : 1))
  return list[0]?.wod || null
}

/* ---------- what came of it ---------- */

interface Run { sg?: unknown; mode?: string; ended?: string; rounds?: number; extra?: number; sec?: number; skipped?: number; cfg?: { cap?: number; rounds?: number; scheme?: number[] }; stations?: { done?: number }[] }
type Row = { r?: number; w?: number; m?: number; sec?: number; done?: boolean }
export interface Attempt {
  wid: string; d: ISODate; at: number; k: string; mode: 'amrap' | 'fortime'
  /** A For Time finished inside its cap: its seconds. */
  sec?: number
  /** One that was not: how much of it was done, 0 to 1. */
  share?: number
  rounds?: number; extra?: number
  /** Reps in all, for an AMRAP. */
  total?: number
  /** What was done, down to the kilos. Null when it changed on the way: nothing to compare. */
  sig: string | null
}
export const TEST_ID = 'wodtest-'
const ridsOf = (w: Workout): string[] => (Array.isArray(w.routineIds) ? w.routineIds : w.routineId ? [w.routineId] : []).map(String)
/** Which benchmark a workout was, or null. */
export function benchOf(w: Workout, tests: Record<string, string>): string | null {
  const k = tests[String(w.id)] || ridsOf(w).find(id => id.startsWith(TEST_ID))?.slice(TEST_ID.length)
  return k && BENCH[k] ? k : null
}
const runOf = (w: Workout, mode?: string): Run | undefined => (Array.isArray(w.circuits) ? w.circuits as Run[] : []).find(r => (mode ? r?.mode === mode : r?.mode === 'amrap' || r?.mode === 'fortime'))
/** The benchmark's movements as they were logged, in order. */
export const entriesOf = (w: Workout, mode?: string) => { const run = runOf(w, mode); return run ? (w.entries || []).filter(e => e.sg != null && String(e.sg) === String(run.sg)) : [] }
/** The one weight a movement was done with, or null when there were several. */
export function weightOf(e: { sets: unknown[] }): number | null {
  const ws = new Set((e.sets as Row[]).filter(s => s.done && !isWarmupRow(s as never)).map(s => Math.round((Number(s.w) || 0) * 10) / 10))
  return ws.size === 1 ? [...ws][0]! : null
}

export function attemptOf(w: Workout, tests: Record<string, string>): Attempt | null {
  const k = benchOf(w, tests)
  const run = k ? runOf(w, BENCH[k]!.mode) : undefined
  // Stopped by hand: no result to keep.
  if (!k || !run || !run.stations?.length || (run.ended !== 'done' && run.ended !== 'cap')) return null
  const list = entriesOf(w, run.mode)
  const scheme = run.cfg?.scheme
  let same = list.length === run.stations.length && !run.skipped
  const parts = list.map(e => {
    const g = (e.target || {}) as Record<string, unknown>
    const kg = weightOf(e)
    const reps = g.mode === 'time' || g.mode === 'distance' || Number(g.sec) > 0 || Number(g.m) > 0 ? 0 : Number(g.reps) || 0
    const rows = (e.sets as Row[]).filter(s => s.done && !isWarmupRow(s as never))
    if (rows.length && kg == null) same = false
    // Fewer or more reps than written on any round but the one the clock cut.
    if (reps > 0) rows.forEach((s, i) => { if (i < rows.length - (run.ended === 'cap' ? 1 : 0) && (Number(s.r) || 0) !== (scheme ? scheme[i] : reps)) same = false })
    return { reps, id: `${e.id}:${scheme ? '' : reps || Number(g.m) || Number(g.sec) || 0}@${kg ?? '?'}` }
  })
  const base = { wid: String(w.id), d: w.d as ISODate, at: Number(w.start) || 0, k, sig: same ? [run.mode, run.cfg?.cap || 0, scheme ? scheme.join('-') : run.cfg?.rounds || 0, ...parts.map(p => p.id)].join('|') : null }
  if (run.mode === 'amrap') {
    const rounds = run.rounds || 0, extra = run.extra || 0
    return { ...base, mode: 'amrap', rounds, extra, total: rounds * parts.reduce((n, p) => n + p.reps, 0) + extra }
  }
  if (run.ended === 'done') return { ...base, mode: 'fortime', sec: run.sec || 0 }
  const per = scheme?.length ? scheme : Array.from({ length: Math.max(1, run.cfg?.rounds || 1) }, () => 1)
  const all = per.reduce((a, b) => a + b, 0) * run.stations.length
  const got = run.stations.reduce((n, s) => n + per.slice(0, Math.max(0, s.done || 0)).reduce((a, b) => a + b, 0), 0)
  return { ...base, mode: 'fortime', share: Math.min(1, got / all) }
}
/** Every attempt in the log, oldest first. */
export const attempts = (S: WodDoc, tests: Record<string, string>): Attempt[] =>
  (S.workouts || []).map(w => attemptOf(w, tests)).filter((x): x is Attempt => !!x).sort((a, b) => a.at - b.at)
/** The last attempt before `x` at the very same thing. */
export const beforeOf = (list: Attempt[], x: Attempt): Attempt | null =>
  (x.sig ? list.filter(y => y.k === x.k && y.sig === x.sig && y.at < x.at).at(-1) : null) || null
/** `x` against `was`: seconds or reps gained (positive is better), or only which way when a cap got in between. */
export function gain(x: Attempt, was: Attempt): { by: number; in: 'sec' | 'reps' | 'way' } {
  if (x.mode === 'amrap') return { by: (x.total || 0) - (was.total || 0), in: 'reps' }
  if (x.sec != null && was.sec != null) return { by: was.sec - x.sec, in: 'sec' }
  const rank = (a: Attempt): number => (a.sec != null ? 2 : a.share || 0)
  return { by: Math.sign(rank(x) - rank(was)), in: 'way' }
}
