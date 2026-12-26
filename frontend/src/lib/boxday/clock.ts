// The clock of a pasted AMRAP: "2 x AMRAP 8´, rest 3´" of A and B is get ready, A, the rest, B. It is
// the intervals of lib/circuit.js with a block of the board as each station, so a pause, a reload and
// a locked phone work as in any other run. The rounds are not kept in it: they go to the part's scores.
import { cleanCircuit, runStep, startRun } from '../circuit.js'
import type { Part } from './read.ts'

export interface Step { k: 'prep' | 'work' | 'rest'; m: number; r: number; sec: number }
/** A run of lib/circuit.js: plain data, kept with the note. */
export interface Run { i: number; at: number; paused: number | null; ended: string | null; endedAt?: number; partial?: object | null; log: unknown[]; stations: { id: string }[]; cfg: { work: number; rest: number } }

const cfgOf = (p: Part) => (p.clock.mode === 'amrap' ? { mode: 'intervals', work: p.clock.cap, rest: p.clock.rest, rounds: p.clock.sets } : null)
/** Whether it can be kept right: one length for all of them, and within what the clock takes. */
export function clockFits(p: Part): boolean {
  const cfg = cfgOf(p), c = cfg && (cleanCircuit(cfg) as typeof cfg)
  return !!c && !!cfg && c.work === cfg.work && c.rest === cfg.rest && c.rounds === cfg.rounds && p.blocks.length > 0 && !p.blocks.some(b => b.cap)
}
export const startBoxRun = (p: Part, now = Date.now()): Run => startRun({ wid: null, sg: null, unit: [], cfg: cfgOf(p), stations: p.blocks.map(b => ({ id: b.label })) }, now) as unknown as Run
/** Which of the part's scores the clock is on. In a rest, the one just done. */
export function turnAt(p: Part, run: Run): number {
  const s = runStep(run) as Step | null
  return s ? Math.max(0, s.r * p.blocks.length + s.m - (s.k === 'rest' ? 1 : 0)) : 0
}
/** How many of them were started. */
export const turnsReached = (run: Run): number => run.log.length + (run.partial ? 1 : 0)
