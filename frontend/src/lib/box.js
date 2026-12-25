// The clock as a box runs it (openGym WOD): you see the whole WOD and the time, you train, and you
// say the result once, at the end. The default for AMRAP, For Time and EMOM; station by station
// (lib/circuit.js as it was) is the other choice, S.wod.prefs.clock === 'station'.
//
// AMRAP and For Time: the run is get ready and ONE open step under the cap (circuit.js stepAt with
// `cfg.box`), so pause, the cap, the lock screen and a reload work as in any other run. What was
// done is told afterwards, as rounds and loose reps, and boxFill turns that into the log a run made
// station by station would have. So the sets, the history, the benchmarks and what a cycle learns
// never know which way the clock was used.
// EMOM: the clock moves on by itself as always; only the intervals missed are asked for at the end.
import { isCapped, runStep, stationNow, tickRun } from './circuit.js'
import { isWarmupRow } from './workout-model.ts'

export const BOX_MODES = ['amrap', 'fortime', 'emom']
/** Whether this profile's clock runs the box way. */
export const boxOn = S => S?.wod?.prefs?.clock !== 'station'
/** Whether a clock can: a rest between the rounds is a step of its own, which one open step has not. */
export const boxFits = (cfg, roundRest = 0) => BOX_MODES.includes(cfg?.mode) && !(isCapped(cfg) && roundRest > 0)
/** A run that is one open step. */
export const isBox = run => !!run?.cfg?.box && isCapped(run.cfg)

/** Two taps this close are one. */
const TWICE_MS = 1500
const onWork = run => isBox(run) && !run.ended && run.paused == null && runStep(run)?.k === 'work'

/** "+1 round": noted as seconds of work, so a pause moves nothing. */
export function boxLap(prev, now = Date.now()) {
  const { run } = tickRun(prev, now)
  if (!onWork(run)) return prev
  const at = (now - run.workFrom) / 1000
  const laps = run.laps || []
  return laps.length && at - laps.at(-1) < TWICE_MS / 1000 ? prev : { ...run, laps: [...laps, at] }
}
export const boxUnlap = run => (run?.laps?.length ? { ...run, laps: run.laps.slice(0, -1) } : run)

/** "Finished": the clock stops now. `{ run, events }`, as the other steps of a run. */
export function boxDone(prev, now = Date.now()) {
  const { run, events } = tickRun(prev, now)
  if (!onWork(run)) return { run, events }
  return { run: { ...run, ended: 'done', endedAt: now, partial: null }, events: [...events, { type: 'end', reason: 'done', at: now }] }
}
/** Tapped by mistake: the clock was running all along. */
export function boxReopen(run) {
  if (!isBox(run) || run.ended !== 'done') return run
  const { endedAt: _e, ...rest } = run
  return { ...rest, ended: null }
}

/** What is still to be said about a run that ended, or null: 'time' (only to confirm), 'score', 'missed'. */
export function boxAsk(run) {
  if (!run?.ended || !run.cfg?.box) return null
  if (isBox(run)) return run.workFrom == null ? null : run.ended === 'done' ? 'time' : 'score'
  // An EMOM finished with Done in every interval has said it already.
  return run.ended === 'done' && ranOut(run).length ? 'missed' : null
}

/* ---------- rounds and loose reps ---------- */

const mostRounds = run => (run.cfg.mode === 'fortime' ? run.cfg.rounds : 999)
/** The most rounds that can be answered: a For Time cut by its cap was not finished. */
export const roundsMax = run => Math.max(0, mostRounds(run) - (run.cfg.mode === 'fortime' && run.ended !== 'done' ? 1 : 0))
const repsOf = (run, m, r) => { const s = stationNow(run, m, r); return s?.mode === 'reps' ? Math.max(0, s.reps || 0) : 0 }
/** The most loose reps of round `r`: one more would be the whole round. */
export function repsMax(run, r) {
  const all = run.stations.reduce((n, _s, m) => n + repsOf(run, m, r), 0)
  return run.stations.at(-1)?.mode === 'reps' ? Math.max(0, all - 1) : all
}
/**
 * How far `extra` reps go in round `r`, station by station: `{ m, of, reps, full }`. What is not
 * counted in reps (a run, a plank) is done when there are reps after it.
 */
export function spread(run, r, extra) {
  let left = Math.max(0, Math.round(Number(extra) || 0))
  return run.stations.map((s, m) => {
    if (s.mode !== 'reps') return { m, of: 0, reps: 0, full: left > 0 }
    const of = repsOf(run, m, r)
    const full = left > 0 && left >= of
    const reps = Math.min(of, left)
    left -= reps
    return { m, of, reps, full }
  })
}

/**
 * The answer as the log of a run: every station of `rounds` full rounds, then what the loose reps
 * reach. `{ run, partialReps }`: the station left halfway is `run.partial`, as when a cap cuts one.
 * The times inside the run are spread evenly, except where "+1 round" says when each one ended.
 */
export function boxFill(run, { rounds = 0, reps = 0 } = {}) {
  const n = Math.max(0, Math.min(roundsMax(run), Math.round(Number(rounds) || 0)))
  const from = run.workFrom ?? run.startedAt
  const end = Math.max(from, run.endedAt ?? from)
  const rest = run.ended === 'done' ? [] : spread(run, n, Math.min(reps, repsMax(run, n)))
  const open = rest.some(x => x.reps > 0)
  const laps = run.laps?.length === n ? run.laps.map(s => Math.min(end, from + s * 1000)) : null
  const edge = r => (r <= 0 ? from : laps ? (r <= n ? laps[r - 1] : end) : from + ((end - from) * r) / Math.max(1, n + (open ? 1 : 0)))
  const log = []
  const put = (m, r) => {
    const s = stationNow(run, m, r)
    const a = edge(r), step = (edge(r + 1) - a) / run.stations.length
    log.push({ i: 1, m, r, from: Math.round(a + step * m), to: Math.round(a + step * (m + 1)), reps: s.reps || 0, ...(s.w ? { w: s.w } : {}) })
  }
  for (let r = 0; r < n; r++) for (let m = 0; m < run.stations.length; m++) put(m, r)
  for (const x of rest) if (x.full) put(x.m, n)
  const half = rest.find(x => x.reps > 0 && !x.full)
  return {
    run: { ...run, log, partial: half ? { m: half.m, r: n } : null, roundTimes: laps ? laps.map((t, r) => Math.max(1, Math.round((t - edge(r)) / 1000))) : [] },
    partialReps: half ? half.reps : 0,
  }
}

/* ---------- an EMOM ---------- */

/** The intervals that ran to their end without a Done: `{ i, m, r }`, `i` counted from 1. */
export const ranOut = run => (run?.cfg?.mode !== 'emom' ? [] : run.log.filter(x => !x.skipped && x.to - x.from >= run.cfg.every * 1000 - 50).map(x => ({ i: x.i, m: x.m, r: x.r })))
/** The run with the intervals in `missed` left out. */
export const missOut = (run, missed) => ({ ...run, log: run.log.map(x => (missed.includes(x.i) ? { ...x, skipped: true } : x)) })
/** Takes the tick off the set logStation wrote for station `s` in round `r`. */
export function untick(entries, s, r) {
  const rows = (entries?.[s.idx]?.sets || []).filter(x => !isWarmupRow(x))
  const row = rows[(Number(s.base) || 0) + r * (s.slots || 1) + (s.slot || 0)]
  if (row) { row.done = false; delete row.at }
}
