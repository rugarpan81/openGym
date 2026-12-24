// A WOD session as an ordinary openGym routine (lib/wod/). That is the whole trick of the
// integration: the workout screen, the full-screen clock, the watches, the history, the records and
// the widgets all run a routine already, so a session is written as one and they never have to know.
//
// The clock blocks are groups with a circuit (lib/circuit.js); warm-up and stretches are timed
// circuits, the WOD whatever it is. Targets are the session's own (`excludeFromProgression`):
// openGym's progression rules neither move them nor learn from them. The sets still count for the
// history, the records and the estimated 1RMs the next week's weights are taken from.
import type { Routine, RoutineSlot } from '../../types/model.ts'
import { t } from '../i18n-core.ts'
import { MOVE, LIFT, lvl } from './moves.ts'
import type { Move } from './moves.ts'
import { restOf, budgetOf, neat } from './engine.ts'
import { plain } from './bench.ts'
import { wodLoad, strengthLoad } from './load.ts'
import type { LoadCtx } from './load.ts'
import { sessionTitle, wodTitle, anyName } from './names.ts'
import type { Session, Dose, Wod } from './types.ts'

export const WOD_FOLDER = 'WOD'
/** Movement `i`'s frozen weight in the profile's unit, or null. */
export function fixOf(c: LoadCtx, w: Wod, i: number): number | null {
  const v = w.fix?.w[i]
  if (v == null) return null
  const u = c.S.unit === 'lb' ? 'lb' : 'kg'
  return w.fix!.u === u ? v : Math.round((u === 'lb' ? v * 2.2046226 : v / 2.2046226) * 2) / 2
}
/** The clock a WOD runs on, as lib/circuit.js keeps it. */
export function clockOf(w: Wod): Record<string, unknown> {
  if (w.mode === 'amrap') return { mode: 'amrap', cap: w.cap }
  if (w.mode === 'emom') return { mode: 'emom', every: w.every, count: w.count }
  if (w.mode === 'intervals') return { mode: 'intervals', work: w.work, rest: w.rest, rounds: w.rounds }
  return { mode: 'fortime', rounds: w.rounds, cap: w.cap, ...(w.scheme ? { scheme: [...w.scheme] } : {}) }
}
const rowsOf = (w: Wod): number => (w.mode === 'emom' ? Math.ceil(w.count! / w.moves.length) : w.mode === 'amrap' ? 1 : w.rounds || 1)

/** The dose a movement is really asked for: its reps move when the bell there is is not the one asked for. `kg`: a benchmark's own weight. */
export function realDose(c: LoadCtx, d: Dose, fixed: boolean, kg: number | null = null): { n: number; w: number; guess: boolean } {
  const m = MOVE[d.k]!
  if (kg != null) return { n: d.n, w: kg, guess: false }
  const l = wodLoad(c, m.load)
  return { n: fixed || m.u !== 'reps' ? d.n : neat(m, Math.max(1, d.n * l.f)), w: l.w, guess: l.guess }
}

function slotFor(c: LoadCtx, d: Dose, sets: number, { fixed = false, sec = 0, kg = null as number | null } = {}): RoutineSlot {
  const m: Move = MOVE[d.k]!
  const { n, w, guess } = realDose(c, d, fixed, kg)
  const base: RoutineSlot = { id: m.id, sets, weight: w, ...(m.load ? {} : { bodyweight: true }) }
  const note = guess ? t('Start with the empty bar and add only what you can move without stopping.') : ''
  const withNote = note ? { note } : {}
  if (sec > 0) return { ...base, mode: 'time', sec, ...withNote }
  if (m.u === 'sec') return { ...base, mode: 'time', sec: n }
  if (m.u === 'm') return { ...base, mode: 'distance', m: n, ...withNote }
  return { ...base, mode: 'reps', reps: n, ...withNote }
}

export function sessionRoutine(s: Session, { id, name, minutes, c }: { id: string; name: string; minutes: number; c: LoadCtx }): Routine {
  const ex: RoutineSlot[] = []
  const b = budgetOf(minutes)
  const softer = c.ease > 0
  const group = (sg: string, title: string, slots: RoutineSlot[], circuit: Record<string, unknown> | null, rest = 0) => {
    for (const x of slots) ex.push({ ...x, sg, sgName: title, ...(rest > 0 ? { sgRest: rest } : {}), ...(circuit ? { sgCircuit: { ...circuit } } : {}) })
  }
  if (s.warm.length) {
    const rounds = b.warm >= 8 ? 3 : 2
    const sec = Math.round((b.warm * 60) / (rounds * s.warm.length) / 5) * 5
    group('warm', t('Warm-up'), s.warm.map(x => ({ id: x, mode: 'time', sets: rounds, sec, weight: 0, bodyweight: true })), { mode: 'circuit', rounds, gap: 0 })
  }
  if (s.strength) {
    const l = LIFT[s.strength.k]!
    const st = strengthLoad(c, s.strength)
    const why = st.how === 'pct' ? t('{0}% of your 1RM, about RPE {1}.', st.pct, s.strength.rpe)
      : st.how === 'start' ? t('No 1RM yet: start with the empty bar and add weight every set until it feels like RPE {0}. That set becomes your reference.', Math.min(7, s.strength.rpe))
      : st.how === 'light' ? t('Light for you, so more reps: lower for 3 seconds on every one.')
      : st.how === 'bw' ? t('Slow and clean. If all sets feel easy, lower for 3 seconds.')
      : t('Pick a weight that feels like RPE {0} at the end of the set.', s.strength.rpe)
    ex.push({
      id: l.id, mode: 'reps', sets: st.sets, reps: st.reps, weight: st.w, restSec: restOf(s.strength), prog: 'off',
      warmupSets: l.on === 'bar' && st.how === 'pct' ? 3 : l.on === 'bw' || st.how === 'start' ? 0 : 1, ...(l.on === 'bw' ? { bodyweight: true } : {}),
      note: (st.moved ? (st.moved > 0 ? t('A little more than planned: last time it was easy.') : t('A little less than planned, after how last time went.')) + ' ' : '') + (s.strength.last && st.how === 'pct' ? why + ' ' + t('Last set: as many clean reps as you can, stopping one short of failure.') : why),
    })
  }
  if (s.skill) {
    const sets = softer ? Math.max(2, Math.round(s.skill.sets * (1 - c.ease))) : s.skill.sets
    group('skill', s.skill.sk ? t('Technique') : t('Accessory work'), s.skill.moves.map(d => slotFor(c, d, sets)), null, 45)
  }
  const wod = wodToday(s, c)
  const sets = rowsOf(wod)
  group('wod', wodTitle(wod), wod.moves.map((d, i) => {
    const slot = slotFor(c, d, sets, { fixed: !!wod.scheme || !!wod.bench, kg: fixOf(c, wod, i), sec: wod.mode === 'intervals' ? wod.work : 0 })
    return wod.scheme && slot.mode === 'reps' ? { ...slot, pyramid: [...wod.scheme], sgScheme: true } : slot
  }), clockOf(wod))
  if (s.cool.length) group('cool', t('Cool-down'), s.cool.map(x => ({ id: x, mode: 'time', sets: 1, sec: Math.round((b.cool * 60) / s.cool.length / 5) * 5, weight: 0, bodyweight: true })), { mode: 'circuit', rounds: 1, gap: 0 })
  const notes = [
    softer ? t('Softer week after your break: {0}% less load and volume.', Math.round(c.ease * 100)) : s.deload ? t('Light week on purpose. Leave wanting more.') : '',
    !softer && !s.deload && c.cut > 0 ? t('Your last sessions were hard: {0}% less WOD.', c.cut) : '',
    wod.bench ? t('Benchmark: keep the weights and the reps as they are, so the next one can be compared.') : '',
    s.swaps?.length ? t('Adapted: {0}', s.swaps.map(x => `${anyName(x.from)} → ${anyName(x.to)}`).join(', ')) : '',
  ].filter(Boolean)
  return {
    id, name: name + ' · ' + sessionTitle({ ...s, wod }), emoji: s.type === 'engine' ? 'figureRun' : s.strength || s.type === 'oly' ? 'barbell' : 'pullup', folder: WOD_FOLDER,
    prog: 'off', excludeFromProgression: true, ex, ...(notes.length ? { note: notes.join('\n') } : {}),
  }
}

/** A WOD with `ease` less of it: a shorter clock or fewer rounds, never fewer kinds of movement. */
export function softWod(w: Wod, ease: number): Wod {
  const f = 1 - ease
  if (w.mode === 'amrap') return { ...w, cap: Math.max(180, Math.round((w.cap! * f) / 60) * 60) }
  if (w.mode === 'emom') return { ...w, count: Math.max(w.moves.length, Math.round((w.count! * f) / w.moves.length) * w.moves.length) }
  if (w.scheme) {
    const scheme = w.scheme.map(n => Math.max(1, Math.round(n * f)))
    return { ...w, scheme, moves: w.moves.map(d => ({ k: d.k, n: MOVE[d.k]!.u === 'reps' ? scheme[0]! : d.n })) }
  }
  return { ...w, rounds: Math.max(1, Math.round(w.rounds! * f)) }
}
/**
 * A WOD with at most `pct` % off, after hard sessions (adapt.ts): the same rounds with fewer reps
 * where it has rounds, else a shorter clock. Never more off than asked for: a WOD too small to cut
 * stays as it is.
 */
export function trimWod(w: Wod, pct: number): Wod {
  if (!(pct > 0)) return w
  const f = 1 - pct / 100
  const up = (n: number, step = 1): number => Math.min(n, Math.ceil((n * f) / step - 1e-9) * step)
  // Whole minutes and rounds: the nearest, unless that takes off more than a fifth.
  const near = (n: number): number => { const r = Math.round(n * f); return r >= n * 0.8 ? r : r + 1 }
  if (w.mode === 'amrap') return { ...w, cap: near(w.cap! / 60) * 60, min: near(w.cap! / 60) }
  if (w.mode === 'intervals') { const rounds = near(w.rounds!); return { ...w, rounds, min: Math.ceil((rounds * w.moves.length * (w.work! + w.rest!)) / 60) } }
  const dose = (d: Dose): Dose => { const m = MOVE[d.k]!; return { k: d.k, n: up(d.n, m.u === 'm' ? (m.p === 'mono' ? 50 : 5) : m.u === 'sec' ? 5 : 1) } }
  if (w.scheme) {
    const scheme = w.scheme.map(n => up(n))
    return { ...w, scheme, moves: w.moves.map(d => (MOVE[d.k]!.u === 'reps' ? { k: d.k, n: scheme[0]! } : dose(d))) }
  }
  return { ...w, moves: w.moves.map(dose) }
}
/**
 * The WOD as it is done today: softer after a break, or trimmed after hard sessions, never both. A
 * benchmark is never trimmed, and one done softer is not a benchmark.
 */
export function wodToday(s: Session, c: LoadCtx): Wod {
  if (s.wod.bench && !(c.ease > 0)) return s.wod
  if (c.ease > 0) return softWod(plain(s.wod), Math.max(c.ease, s.deload ? 0 : c.cut / 100))
  return s.deload ? s.wod : trimWod(s.wod, c.cut)
}
export const levelOf = (c: LoadCtx): number => lvl(c.a.level)
