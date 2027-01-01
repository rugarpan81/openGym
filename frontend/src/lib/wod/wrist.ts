// A running clock as the Garmin app keeps it (garmin-wod/): every step from the start, sent once. The watch goes on
// alone, so the message is the same until somebody pauses, skips or stops, and only then goes again.
import { runStep, stepAt, stepCount } from '../circuit.js'
import { REST_TURN } from '../boxday/clock.ts'
import { shortName } from './short.ts'
import type { Run, Step } from '../boxday/clock.ts'

/** What the numbers of `k` stand for. REST is between turns; RESTS is a turn of its own, and counts as one. */
const PREP = 0, WORK = 1, REST = 2, RESTS = 3

/** `from`: when the first step began (ms). `s`, `k`, `n`: length, kind and name (an index of `names`) of each step; a length
 *  of 0 has no end. `up`: the time goes up. `paused`: when. Or `done`: seconds it took. Or `off`: nothing to show. */
export type Wrist = { from: number; title: string; s: number[]; k: number[]; n: number[]; names: string[]; up?: boolean; paused?: number } | { done: number } | { off: true }

/** Null: nothing to tell (it ended by itself, which the watch knows, or a step waits for a tap and has no time). */
export function wristClock(run: Run | null, title: string, nameOf: (id: string) => string, hasEnd = true): Wrist | null {
  if (!run) return { off: true }
  const box = (runStep({ ...run, i: 1 }) as { box?: boolean } | null)?.box
  if (run.ended) return run.ended === 'stopped' ? { off: true } : run.ended === 'done' && box ? { done: Math.floor(((run.endedAt ?? 0) - (run.workFrom ?? 0)) / 1000) } : null
  const s: number[] = [], k: number[] = [], n: number[] = [], names: string[] = []
  for (let i = 0, all = stepCount(run.cfg, run.stations.length, run.stations); i < all; i++) {
    const x = stepAt(run.cfg, run.stations, i) as Step | null, id = run.stations[x?.m ?? 0]?.id ?? ''
    if (!x || (x.sec == null && !box)) return null
    const turnOff = x.k === 'work' && id === REST_TURN
    const name = x.k === 'work' && !box && !turnOff ? shortName(nameOf(id)) : ''
    if (!names.includes(name)) names.push(name)
    s.push(x.sec ?? (hasEnd ? run.cfg.cap : 0)); k.push(x.k === 'prep' ? PREP : x.k === 'rest' ? REST : turnOff ? RESTS : WORK); n.push(names.indexOf(name))
  }
  return { from: run.at - s.slice(0, run.i).reduce((a, b) => a + b, 0) * 1000, title, s, k, n, names, ...(box && run.cfg.mode === 'fortime' ? { up: true } : {}), ...(run.paused != null ? { paused: run.paused } : {}) }
}
