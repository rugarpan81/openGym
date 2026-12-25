// What goes on the bar (lib/wod/). A session is written in percentages and levels; the kilos are
// worked out when its week begins and again when it changes, from the latest numbers there are.
//
// NO HEAVY LOAD WITHOUT A REFERENCE. A percentage needs a 1RM: one estimated from the last half
// year's sets (lib/onerm.ts) or a mark the athlete typed in. Without either, a barbell opens empty
// and the note says how to find a weight, which then is the reference for the week after.
import { e1rmSeries } from '../onerm.ts'
import { todayISO } from '../format.ts'
import { LIFTS, LIFT, MOVE, lvl } from './moves.ts'
import type { Load } from './moves.ts'
import type { Kit, Lift, Strength, WodDoc, Athlete } from './types.ts'

const LB = 2.2046226
const toKg = (v: number, u: string): number => (u === 'lb' ? v / LB : v)
const fromKg = (v: number, u: string): number => (u === 'lb' ? v * LB : v)
const FRESH_DAYS = 180
const LIFT_EX: Record<Lift, string> = { backsquat: '0043', frontsquat: '0042', deadlift: '0032', press: '1165', pushpress: '1200', bench: '0025', clean: '0648', snatch: '1530' }
// A lift read off its neighbour, for a WOD's lighter bar only, and then 15 % under.
const FROM: Partial<Record<Lift, [Lift, number][]>> = {
  frontsquat: [['backsquat', 0.82]], backsquat: [['frontsquat', 1.15]], press: [['pushpress', 0.75], ['bench', 0.6]], pushpress: [['press', 1.2]],
  clean: [['frontsquat', 0.75], ['backsquat', 0.62]], snatch: [['clean', 0.75], ['backsquat', 0.48]], deadlift: [['backsquat', 1.1]],
}

export interface LoadCtx { S: WodDoc; a: Athlete; kit: Kit; today: string; ease: number; /** % off the WOD, and on or off each lift, from how the sessions went (adapt.ts). */ cut: number; tune: Record<string, number>; memo: Map<string, number | null> }
export const loadCtx = (S: WodDoc, a: Athlete, kit: Kit, ease = 0, today = todayISO(), { cut = 0, tune = {} }: { cut?: number; tune?: Record<string, number> } = {}): LoadCtx =>
  ({ S, a, kit, today, ease: Math.max(0, Math.min(40, ease)) / 100, cut, tune, memo: new Map() })
const daysAgo = (d: string, today: string): number => (new Date(today + 'T12:00:00').getTime() - new Date(d + 'T12:00:00').getTime()) / 86400000

/** The best estimated 1RM of a catalogue exercise in the last half year, in kg, or null. */
export function e1rmKg(c: LoadCtx, id: string): number | null {
  if (c.memo.has(id)) return c.memo.get(id)!
  let best = 0
  for (const p of e1rmSeries(c.S, id)) if (p.d && daysAgo(p.d, c.today) <= FRESH_DAYS && p.y > best) best = p.y
  const kg = best > 0 ? toKg(best, c.S.unit || 'kg') : null
  c.memo.set(id, kg)
  return kg
}
/** A lift's 1RM in kg: the newer of what the log says and what was typed in. */
export function refKg(c: LoadCtx, lift: Lift): number | null {
  const log = e1rmKg(c, LIFT_EX[lift])
  const m = c.a.marks?.[lift]
  const mark = m && m.w > 0 ? toKg(m.w, m.u) : null
  if (log != null && mark != null) {
    // The typed one wins while nothing was logged after it.
    // A WOD noted down from the box (lib/boxday/) is done light and tired: it proves no lower 1RM.
    const heavy = { ...c.S, workouts: (c.S.workouts || []).map(w => (w && 'box' in w ? { ...w, entries: (w.entries || []).filter(e => e.noProg !== true) } : w)) }
    const later = e1rmSeries(heavy, LIFT_EX[lift]).some(p => p.d && p.d > m!.d && daysAgo(p.d, c.today) <= FRESH_DAYS)
    return later ? log : Math.max(mark, log)
  }
  return log ?? mark
}
function looseRef(c: LoadCtx, lift: Lift): number | null {
  const own = refKg(c, lift)
  if (own != null) return own
  for (const [from, f] of FROM[lift] || []) { const v = refKg(c, from); if (v != null) return v * f * 0.85 }
  return null
}

const female = (S: WodDoc): boolean => S.body === 'female'
export const barKg = (c: LoadCtx): number => (c.kit.bar && c.kit.bar > 0 ? toKg(c.kit.bar, c.kit.u) : female(c.S) ? 15 : 20)
/** Onto the bar: rounded down to what plates make, never under the empty bar nor over what there is. */
function onBar(c: LoadCtx, kg: number): number {
  const u = c.S.unit || 'kg'
  const step = u === 'lb' ? 5 : 2.5
  const max = c.kit.barMax && c.kit.barMax > 0 ? toKg(c.kit.barMax, c.kit.u) : Infinity
  const w = fromKg(Math.max(barKg(c), Math.min(max, kg)), u)
  return Math.max(Math.round(fromKg(barKg(c), u) * 2) / 2, Math.floor(w / step + 1e-6) * step)
}
/**
 * A lift's weight moved by `n` % (adapt.ts). Down it rounds down like any other. Up it goes to the
 * nearest the plates make, as 2.5 % of a light bar would never show otherwise, but never past the
 * most a lift moves unasked.
 */
function tunedBar(c: LoadCtx, kg: number, n: number): number {
  if (n <= 0) return onBar(c, kg * (1 + n / 100))
  const u = c.S.unit || 'kg'
  const step = u === 'lb' ? 5 : 2.5
  const near = Math.round(fromKg(kg * (1 + n / 100), u) / step) * step
  const most = fromKg(kg * (1 + Math.max(5, n) / 100), u)
  return near <= most + 1e-6 ? Math.max(onBar(c, kg), onBar(c, toKg(near, u) + 1e-4)) : onBar(c, kg * (1 + n / 100))
}
/** The bell nearest to a target among the ones there are: the heaviest at or under it, else the lightest. */
function bell(c: LoadCtx, on: 'db' | 'kb', kg: number): number {
  const u = c.S.unit || 'kg'
  const own = (c.kit[on] || []).filter(w => w > 0).map(w => toKg(w, c.kit.u)).sort((a, b) => a - b)
  if (!own.length) { const step = u === 'lb' ? 5 : on === 'kb' ? 4 : 2.5; return Math.max(step, Math.floor(fromKg(kg, u) / step + 0.25) * step) }
  const hit = own.filter(w => w <= kg * 1.08).at(-1) ?? own[0]!
  return Math.round(fromKg(hit, u) * 4) / 4
}
/** How the reps move when the weight there is is not the weight asked for. */
const repFactor = (want: number, have: number): number => (have < want * 0.8 ? Math.min(1.4, Math.sqrt(want / have)) : have > want * 1.25 ? Math.max(0.5, want / have) : 1)

export interface Loaded { w: number; f: number; guess: boolean }
/** A WOD movement's weight (profile unit), and the factor its reps take for it. */
export function wodLoad(c: LoadCtx, load: Load | undefined): Loaded {
  if (!load) return { w: 0, f: 1, guess: false }
  const u = c.S.unit || 'kg'
  const level = lvl(c.a.level)
  const soft = 1 - c.ease
  if (load.on === 'bar') {
    const ref = looseRef(c, load.ref)
    if (ref == null) return { w: onBar(c, 0), f: 1, guess: true }
    return { w: onBar(c, ref * load.pct * [0.85, 0.95, 1][level]! * soft), f: 1, guess: false }
  }
  const want = load.kg[level]! * (female(c.S) ? 0.68 : 1) * soft
  if (load.on === 'wb' || load.on === 'sb') return { w: Math.round(fromKg(want, u)), f: 1, guess: false }
  const w = bell(c, load.on, want)
  return { w, f: repFactor(want, toKg(w, u)), guess: false }
}

export interface StrengthLoad { w: number; reps: number; sets: number; how: 'pct' | 'start' | 'rpe' | 'bw' | 'light'; pct?: number; /** Moved up or down from the plan by how it went. */ moved?: 1 | -1 }
/** The strength block's weight: a %1RM where there is one to take it of, else where to start from. */
export function strengthLoad(c: LoadCtx, st: Strength): StrengthLoad {
  const n = c.ease > 0 ? Math.min(0, c.tune[st.k] || 0) : c.tune[st.k] || 0
  if (!n) return loadAt(c, st, 0)
  const plan = loadAt(c, st, 0)
  const now = loadAt(c, st, n)
  const by = Math.sign(now.w - plan.w || now.reps - plan.reps)
  return by ? { ...now, moved: by as 1 | -1 } : now
}
function loadAt(c: LoadCtx, st: Strength, n: number): StrengthLoad {
  const l = LIFT[st.k]!
  const u = c.S.unit || 'kg'
  const sets = Math.max(2, c.ease > 0 ? Math.round(st.sets * (1 - c.ease)) : st.sets)
  if (l.on === 'bw') return { w: 0, reps: Math.max(3, st.reps + (Math.abs(n) >= 5 ? Math.sign(n) : 0)), sets, how: 'bw' }
  // Two reps in reserve at this many reps, off an estimate for this very exercise.
  const own = (est: number): number => est / (1 + (st.reps + 2) / 30) * (1 - c.ease)
  if (l.on === 'bar') {
    const ref = l.ref ? refKg(c, l.ref) : null
    if (ref != null) {
      const w = tunedBar(c, ref * (st.pct / 100) * (1 - c.ease), n)
      const got = (toKg(w, u) / ref) * 100
      // Not enough plates for the percentage: more reps with what there is.
      const short = st.pct * (1 - c.ease) * (1 + n / 100) - got
      return { w, reps: short > 4 ? Math.min(12, st.reps + Math.round(short / 2.5)) : st.reps, sets, how: short > 4 ? 'light' : 'pct', pct: Math.round(got) }
    }
    const est = e1rmKg(c, l.id)
    return est != null && !l.ref ? { w: tunedBar(c, own(est), n), reps: st.reps, sets, how: 'rpe' } : { w: onBar(c, 0), reps: Math.max(5, st.reps), sets, how: 'start' }
  }
  const est = e1rmKg(c, l.id)
  const level = lvl(c.a.level)
  const want = (est != null ? own(est) : l.kg![level]! * (female(c.S) ? 0.68 : 1) * (st.pct / 75) * (1 - c.ease)) * (1 + n / 100)
  const w = bell(c, l.on, want)
  const f = repFactor(want, toKg(w, u))
  return { w, reps: Math.max(3, Math.min(20, Math.round(st.reps * f))), sets, how: f > 1.05 ? 'light' : 'rpe' }
}
/** The marks worth asking for: every lift with a percentage. */
export const MARKS = [...new Set(LIFTS.map(l => l.ref).filter((x): x is Lift => !!x)), 'clean', 'snatch'] as Lift[]
export const loadOf = (k: string): Load | undefined => MOVE[k]?.load
