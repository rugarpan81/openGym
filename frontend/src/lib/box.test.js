// @vitest-environment happy-dom
// The clock the way a box runs it (lib/box.js), from Start to the saved workout: what a run says at
// the end must leave the very session a run marked station by station would.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useStore } from '../store/useStore.js'
import { useCircuit, restoreCircuit } from '../store/useCircuit.js'
import { PREP_SEC, compareResult, runResult, startRun, tickRun } from './circuit.js'
import { resultLine } from './circuit-copy.js'
import { boxFill, boxFits, boxOn, repsMax, roundsMax, spread } from './box.js'
import { circuitStation } from './watch-sync.ts'
import { shareDone } from './wod/adapt.ts'
import { attemptOf } from './wod/bench.ts'

const T0 = 1_000_000
const GO = T0 + PREP_SEC * 1000
const original = useStore.getState().S
const C = () => useCircuit.getState()
const active = () => useStore.getState().S.active
const at = sec => { vi.setSystemTime(GO + sec * 1000); C().tick() }
const entry = (id, cfg, sets, target) => ({ id, sg: 'wod', target: { mode: 'reps', sg: 'wod', sgCircuit: cfg, ...target }, sets: Array.from({ length: sets }, (_, r) => ({ w: target.weight || 0, r: cfg.scheme?.[r] ?? target.reps, ...(target.m ? { m: target.m } : {}), done: false })) })
function seed(cfg, targets, prefs = {}) {
  const sets = cfg.mode === 'amrap' ? 1 : cfg.mode === 'emom' ? Math.ceil(cfg.count / targets.length) : cfg.rounds
  useStore.setState({ S: { ...original, sound: false, workouts: [], wod: { prefs }, active: { id: 'w1', name: 'WOD', routineId: 'wodtest-x', start: T0, d: '2026-12-25', cur: 0, entries: targets.map((t, i) => entry('000' + (i + 1), cfg, sets, t)) } } })
  C().openAt(0)
  C().start()
}
const reps = (...n) => n.map(r => ({ reps: r }))
const done = () => active().entries.map(e => e.sets.filter(s => s.done).map(s => s.r))
const res = () => active().circuits.at(-1)

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(T0); C().reset() })
afterEach(() => { C().reset(); vi.useRealTimers(); useStore.setState({ S: original }) })

describe('AMRAP', () => {
  const cfg = { mode: 'amrap', cap: 600 }
  it('asks for rounds and reps when the time is up, and fills in every set', () => {
    seed(cfg, reps(5, 10, 15))
    at(1)
    expect(circuitStation('w1', C().run)).toBe(null)
    at(601)
    expect(C().ask).toEqual({ box: 'score' })
    expect(active().circuits).toBeUndefined()
    C().answer({ rounds: 3, reps: 12 })
    expect(done()).toEqual([[5, 5, 5, 5], [10, 10, 10, 7], [15, 15, 15]])
    expect(res()).toMatchObject({ mode: 'amrap', rounds: 3, extra: 12, sec: 600, ended: 'cap', roundTimes: [], cfg })
    expect(res().cfg).not.toHaveProperty('box')
    expect(C().ask).toBe(null)
    expect(C().result.rounds).toBe(3)
  })
  it('counts the rounds tapped, with their times, a pause left out', () => {
    seed(cfg, reps(5, 5))
    at(0)
    at(60); C().lap(); C().lap()
    expect(C().run.laps).toEqual([60])
    vi.setSystemTime(GO + 70_000); C().pause()
    vi.setSystemTime(GO + 170_000); C().resume()
    vi.setSystemTime(GO + 230_000); C().lap()
    vi.setSystemTime(GO + 240_000); C().lap(); C().unlap()
    at(701)
    expect(C().ask).toEqual({ box: 'score' })
    C().answer({ rounds: 2, reps: 0 })
    expect(res()).toMatchObject({ rounds: 2, extra: 0, roundTimes: [60, 70] })
  })
  it('never lets the loose reps make a whole round', () => {
    const run = { ...startRun({ sg: 'g', unit: [0], cfg, box: true, stations: [{ id: 'a', mode: 'reps', reps: 5 }, { id: 'b', mode: 'reps', reps: 5 }] }, 0), workFrom: 0, endedAt: 1000, ended: 'cap' }
    expect(repsMax(run, 0)).toBe(9)
    const f = boxFill(run, { rounds: 1, reps: 99 })
    expect(runResult(f.run, { partialReps: f.partialReps })).toMatchObject({ rounds: 1, extra: 9 })
  })
  it('counts a run as done when there are reps after it', () => {
    const run = { cfg, stations: [{ mode: 'distance', m: 200 }, { mode: 'reps', reps: 10 }, { mode: 'distance', m: 200 }] }
    expect(spread(run, 0, 0).map(x => x.full)).toEqual([false, false, false])
    expect(spread(run, 0, 4).map(x => x.full)).toEqual([true, false, false])
    expect(repsMax(run, 0)).toBe(10)
    expect(spread(run, 0, 10).map(x => x.full)).toEqual([true, true, false])
  })
})

describe('For Time', () => {
  const cfg = { mode: 'fortime', rounds: 3, scheme: [21, 15, 9], cap: 600 }
  it('is one tap: the time, and all the work done', () => {
    seed(cfg, [{ reps: 21, weight: 40 }, { reps: 21 }])
    at(300)
    C().done()
    expect(C().ask).toEqual({ box: 'time' })
    vi.setSystemTime(GO + 330_000)
    C().answer()
    expect(done()).toEqual([[21, 15, 9], [21, 15, 9]])
    expect(active().entries[0].sets.every(s => s.w === 40)).toBe(true)
    expect(res()).toMatchObject({ ended: 'done', sec: 300, rounds: 3, extra: 0, skipped: 0, changed: false })
  })
  it('goes on as if nothing had happened when Finished was a slip', () => {
    seed(cfg, reps(21, 21))
    at(100); C().done()
    vi.setSystemTime(GO + 110_000); C().reopen()
    expect(C().run.ended).toBe(null)
    at(250); C().done(); C().answer()
    expect(res().sec).toBe(250)
    expect(active().circuits).toHaveLength(1)
  })
  it('asks how far it got when the cap runs out, and says what share that is', () => {
    seed(cfg, reps(21, 21))
    at(601)
    expect(C().ask).toEqual({ box: 'score' })
    expect(roundsMax(C().run)).toBe(2)
    C().answer({ rounds: 1, reps: 20 })
    expect(done()).toEqual([[21, 15], [21, 5]])
    expect(res()).toMatchObject({ ended: 'cap', rounds: 1, extra: 20 })
    expect(shareDone({ circuits: [res()] })).toBeCloseTo((21 + 15 + 21) / 90)
  })
  it('is a benchmark like one marked station by station', () => {
    const fran = { mode: 'fortime', rounds: 3, scheme: [21, 15, 9], cap: 600 }
    const sig = () => attemptOf({ id: 'w', d: '2026-12-25', start: 1, routineIds: ['wodtest-fran'], entries: active().entries, circuits: active().circuits }, {})
    seed(fran, [{ reps: 21, weight: 43 }, { reps: 21 }], { clock: 'station' })
    at(0)
    for (let k = 1; k <= 6; k++) { at(k * 30); C().done() }
    const slow = sig()
    C().reset()
    vi.setSystemTime(T0)
    seed(fran, [{ reps: 21, weight: 43 }, { reps: 21 }])
    at(170); C().done(); C().answer()
    const fast = sig()
    expect(fast.sig).toBe(slow.sig)
    expect([slow.sec, fast.sec]).toEqual([180, 170])
  })
})

describe('EMOM', () => {
  const cfg = { mode: 'emom', every: 60, count: 6 }
  const run = () => { seed(cfg, reps(10, 12)); at(361) }
  it('asks once at the end, and all done is all done', () => {
    run()
    expect(C().ask).toEqual({ box: 'missed' })
    C().answer()
    expect(done()).toEqual([[10, 10, 10], [12, 12, 12]])
    expect(res()).toMatchObject({ mode: 'emom', ended: 'done', rounds: 3 })
    expect(res()).not.toHaveProperty('missed')
  })
  it('leaves out the ones that were missed', () => {
    run()
    C().answer({ missed: [4, 5] })
    expect(done()).toEqual([[10, 10], [12, 12]])
    expect(res().missed).toBe(2)
    expect(resultLine(res())).toContain('4 of 6')
    expect(compareResult(res(), { ...res(), missed: 0 })).toBe(null)
  })
  it('does not ask when every interval was marked', () => {
    seed(cfg, reps(10, 12))
    for (let k = 0; k < 6; k++) { at(k * 60 + 30); C().done() }
    at(361)
    expect(C().ask).toBe(null)
    expect(res().ended).toBe('done')
  })
})

describe('a result nobody has said yet', () => {
  const cfg = { mode: 'amrap', cap: 60 }
  it('is asked for again after a reload', () => {
    seed(cfg, reps(5, 5))
    at(61)
    useCircuit.setState({ run: null, ask: null, open: false })
    expect(restoreCircuit()).toBe(true)
    expect(C()).toMatchObject({ ask: { box: 'score' }, open: true })
    C().answer({ rounds: 2, reps: 1 })
    expect(res()).toMatchObject({ rounds: 2, extra: 1 })
  })
  it('comes before any other clock, and before the finish goes on', () => {
    seed(cfg, reps(5, 5))
    at(61)
    C().close()
    C().openAt(0)
    expect(C()).toMatchObject({ ask: { box: 'score' }, open: true })
    const then = vi.fn()
    expect(C().owes(then)).toBe(true)
    expect(then).not.toHaveBeenCalled()
    C().answer({ rounds: 1 })
    expect(then).toHaveBeenCalledOnce()
    expect(C().owes(then)).toBe(false)
  })
  it('is no score when a watch finishes the workout: only the rounds that were tapped', () => {
    seed({ mode: 'fortime', rounds: 3, cap: 60 }, reps(5, 5))
    at(61)
    C().wrapUp()
    expect(res()).toMatchObject({ ended: 'stopped', rounds: 0 })
    expect(shareDone({ circuits: [res()] })).toBe(null)
  })
})

it('is the default, except where the rounds have a rest between them', () => {
  expect(boxOn({})).toBe(true)
  expect(boxOn({ wod: { prefs: { clock: 'station' } } })).toBe(false)
  expect(boxFits({ mode: 'fortime' }, 60)).toBe(false)
  expect(boxFits({ mode: 'circuit' })).toBe(false)
  const run = startRun({ sg: 'g', unit: [0], cfg: { mode: 'emom', every: 60, count: 2 }, box: true, stations: [{ id: 'a', mode: 'reps', reps: 5 }] }, 0)
  expect(tickRun(run, 200_000).run.log).toHaveLength(2)
})
