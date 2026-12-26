// The clock of a pasted part, on the engine of lib/circuit.js, so a pause, a reload and a locked phone
// work as in any other run.
//   AMRAP     "2 x AMRAP 8´, rest 3´" of A and B is get ready, A, the rest, B: intervals with a station
//             for each turn, of its own length. The rounds are not kept in it: they go to the part's scores.
//   EMOM      a station for each turn of the clock, a rest or a second minute of the same block included.
//   Work/rest  intervals again, a station for each turn of the whole run.
//   For time  one open step, the box way (lib/box.js), under the cap if there is one.
import { cleanCircuit, runStep, startRun } from '../circuit.js'
import { lengthOf } from './read.ts'
import type { Part } from './read.ts'
import type { Result } from './save.ts'

export interface Step { k: 'prep' | 'work' | 'rest'; m: number; r: number; sec: number | null }
/** A station: what is called out, and its block. */
interface Station { id: string; b: number; rest?: boolean; /** Its length and the rest after it, in an AMRAP or in work and rest. */ work?: number; after?: number }
/** A run of lib/circuit.js: plain data, kept with the note. */
export interface Run { i: number; at: number; paused: number | null; ended: string | null; endedAt?: number; workFrom?: number; capEndsAt?: number | null; partial?: object | null; log: unknown[]; stations: Station[]; cfg: { mode: string; work: number; rest: number; count: number; cap: number } }

/** What a turn to rest in is called: the screen has the word for it. */
export const REST_TURN = '*rest*'
/** The turns of an EMOM, or of work and rest, in one go through the blocks. Without a letter, a turn is called by its movement. */
const turnsIn = (p: Part): Station[] => p.blocks.flatMap((b, i) => Array.from({ length: b.span || 1 }, () => ({
  id: b.rest ? REST_TURN : b.label || (p.blocks.length > 1 && b.moves[0]?.opts[0]?.name) || '', b: i, ...(b.rest ? { rest: true } : {}) })))
function amrapsIn(p: Part): Station[] {
  const c = p.clock, n = p.blocks.length
  return c.mode !== 'amrap' ? [] : Array.from({ length: c.sets * n }, (_, i) => ({ id: p.blocks[i % n]!.label, b: i % n, work: c.caps?.[i] ?? c.cap, after: c.rests?.[i] ?? c.rest }))
}
function onOffsIn(p: Part): Station[] {
  const c = p.clock, turns = turnsIn(p), n = turns.length
  return c.mode !== 'onoff' ? [] : Array.from({ length: c.turns || c.rounds * n }, (_, i) => ({ ...turns[i % n]!, work: c.on, after: (i + 1) % n ? c.off : c.rest ?? c.off }))
}
function cfgOf(p: Part): Record<string, unknown> | null {
  const c = p.clock
  if (c.mode === 'amrap') return { mode: 'intervals', work: c.cap, rest: c.rest, rounds: 1 }
  if (c.mode === 'every') return { mode: 'emom', every: c.every, count: c.turns || c.rounds * turnsIn(p).length }
  if (c.mode === 'onoff') return { mode: 'intervals', work: c.on, rest: c.off, rounds: 1 }
  return c.mode === 'fortime' ? { mode: 'fortime' } : null
}
/** Whether it can be kept right: within what the clock takes, and the text does not say two lengths. */
export function clockFits(p: Part): boolean {
  const cfg = cfgOf(p), c = p.clock
  if (!cfg || !p.blocks.length) return false
  if (c.mode === 'fortime') return true
  const clean = cleanCircuit(cfg) as Record<string, unknown>
  // A cap shorter than a turn is each turn's: "every 3´, cap 2:15".
  if (c.mode === 'every' && c.cap >= c.every && c.cap < Number(cfg.count) * c.every) return false
  if (c.mode === 'onoff') {
    const n = turnsIn(p).length, all = c.turns || c.rounds * n
    // One turn alone: the text does not say how many. A Tabata of several may be eight of each in a row or by turns.
    if (all < 2 || all > 99 || (n > 1 && c.on === 20 && c.off === 10 && c.rounds === 8)) return false
    // Two rests with a single block, a cap it does not fit in, or something to do before or after the rounds.
    if ((c.rest && (n === 1 || c.rest > 3600)) || (c.cap && lengthOf(p) - c.off > c.cap) || p.blocks.some(b => b.moves.some(m => m.once))) return false
  }
  return Object.keys(cfg).every(k => clean[k] === cfg[k]) && (c.mode !== 'amrap' || (c.sets <= 50 && [...(c.caps || []), ...(c.rests || [])].every(x => x > 0 && x <= 3600)))
}
// Longer than any WOD: a "for time" with no cap in the text.
const NO_CAP = 6 * 3600
/** Whether the time runs out by itself. */
export const hasEnd = (run: Run): boolean => run.cfg.mode !== 'fortime' || run.cfg.cap !== NO_CAP
export function startBoxRun(p: Part, now = Date.now()): Run {
  const c = p.clock, timed = c.mode === 'fortime'
  const stations: Station[] = timed ? [{ id: '', b: 0 }] : c.mode === 'every' ? turnsIn(p) : c.mode === 'onoff' ? onOffsIn(p) : amrapsIn(p)
  const run = startRun({ wid: null, sg: null, unit: [], cfg: cfgOf(p), stations, box: timed }, now) as unknown as Run
  // The engine's own caps stop at an hour, and a board's do not.
  return timed ? { ...run, cfg: { ...run.cfg, cap: c.cap || NO_CAP } } : run
}
/** What the part's result gets from a clock that ended; an AMRAP's rounds are counted by hand. */
export function resultOf(p: Part, run: Run): Result | null {
  const c = p.clock
  if (!run.ended || p.kind === 'warm' || p.kind === 'cool') return null
  if (c.mode === 'fortime') return run.ended === 'done' ? { done: true, sec: Math.floor(((run.endedAt ?? 0) - (run.workFrom ?? 0)) / 1000) } : { done: false }
  // shortcut: a round left halfway is not counted, when each block has its own figure to put right.
  return c.mode === 'every' || c.mode === 'onoff' ? { rounds: run.ended === 'done' ? c.rounds : Math.floor(run.log.length / turnsIn(p).length) } : null
}
/** Which of an AMRAP's scores the clock is on. In a rest, the one just done. */
export function turnAt(p: Part, run: Run): number {
  const s = runStep(run) as Step | null
  return s ? Math.max(0, s.r * p.blocks.length + s.m - (s.k === 'rest' ? 1 : 0)) : 0
}
/** How many of them were started (in an EMOM, finished). */
export const turnsReached = (run: Run): number => run.log.length + (run.partial ? 1 : 0)
