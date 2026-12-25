// @vitest-environment happy-dom
// A WOD on the phone's clock with a Garmin on the wrist: the watch shows the station the clock is on,
// from the warm-up to the cool-down. The phone's real clock and real sync against the watch's model
// (garmin/test/watch-model.mjs), as one that follows the phone's ticks and as one of the 128 KB
// watches (Forerunner 935, fenix 5...) that does not.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useStore } from '../store/useStore.js'
import { useCircuit } from '../store/useCircuit.js'
import { runStep } from './circuit.js'
import { buildSnapshot, circuitStation, ensureSetIds, watchRestTimer } from './watch-sync.ts'
import { GARMIN_MAX_BYTES, garminSnapshot } from './garmin-snapshot.ts'
import { GarminWatch } from '../../garmin/test/watch-model.mjs'

// Core.next with its groups: the model has the plain case only.
class Big extends GarminWatch {
  next (pos) {
    const es = this.entries(), n = es.length, g = es[pos]?.group
    let lo = pos, hi = pos
    if (g != null) {
      while (lo > 0 && es[lo - 1].group === g) lo--
      while (hi + 1 < n && es[hi + 1].group === g) hi++
    }
    if (hi === lo) return super.next(pos)
    const turn = [...Array(hi - pos).keys()].map(k => pos + 1 + k).concat([...Array(pos - lo + 1).keys()].map(k => lo + k), [...Array(n - hi - 1).keys()].map(k => hi + 1 + k), [...Array(lo).keys()])
    return turn.find(k => this.setIndex(k) != null) ?? n
  }
}
// The (:small) build: Core.followsCur is false and there is no ptick.
class Small extends Big {
  onPhone (d) {
    if (d.active && this.s.w?.id === d.active.id) d.active.cur = this.s.w.cur
    super.onPhone(d)
  }
  doneKeys () { return null }
}

const T0 = 1_800_000_000_000
const block = (sg, ids, sgCircuit, n, t = {}) => ids.map(id => ({
  id, sg, target: { mode: 'reps', reps: 10, sg, sgCircuit, ...t },
  sets: Array.from({ length: n }, () => ({ w: 0, r: 10, ...(t.sec ? { sec: t.sec } : {}), done: false })),
}))
const once = { mode: 'circuit', rounds: 1, gap: 0 }
const timed = sec => ({ mode: 'time', sec })
const original = useStore.getState().S
const seed = (cfg, rows, t) => {
  const entries = [...block('warm', ['0001', '0002'], once, 1, timed(30)), ...block('wod', ['0003', '0006', '0007'], cfg, rows, t), ...block('cool', ['0009', '0010'], once, 1, timed(30))]
  useStore.setState({ S: { ...original, wod: { prefs: { clock: 'station' } }, sound: false, workouts: [], active: { id: 'w1', name: 'WOD', start: T0, d: '2026-12-25', cur: 0, entries } } })
  useStore.getState().update(s => { ensureSetIds(s.active) })
}
const active = () => useStore.getState().S.active
const snapNow = () => garminSnapshot(buildSnapshot(useStore.getState().S, { timer: watchRestTimer(null) }), { station: circuitStation('w1', useCircuit.getState().run) })

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(T0); useCircuit.getState().reset() })
afterEach(() => { useCircuit.getState().reset(); vi.useRealTimers(); useStore.setState({ S: original }) })

const MODES = [
  ['AMRAP', { mode: 'amrap', cap: 600 }, 1],
  ['For Time', { mode: 'fortime', rounds: 3, cap: 900 }, 3],
  ['EMOM', { mode: 'emom', every: 60, count: 9 }, 3],
  ['intervals', { mode: 'intervals', work: 20, rest: 10, rounds: 3 }, 3, timed(20)],
]
describe.each([['a watch that follows ticks', Big], ['a 128 KB watch', Small]])('%s', (_n, Watch) => {
  it.each(MODES)('stays on the station of an %s', (_m, cfg, rows, t) => {
    seed(cfg, rows, t)
    const watch = new Watch({ radio: { transmit: (_msg, l) => l.onComplete() }, now: () => Date.now() })
    let last = '', seen = 0
    const sync = () => {
      const g = JSON.stringify(snapNow())
      if (g === last) return
      last = g
      watch.onPhone({ ...JSON.parse(g), now: Date.now() })
      const run = useCircuit.getState().run
      const step = run && !run.ended ? runStep(run) : null
      if (!step) return
      const e = watch.entryAt(watch.s.pos)
      expect([step.r, e?.i, watch.setIndex(watch.s.pos)]).toEqual([step.r, run.stations[step.m].idx, step.r])
      seen++
    }
    sync()
    for (const first of [0, 2, 5]) {
      useCircuit.getState().openAt(first)
      useCircuit.getState().start()
      sync()
      while (!useCircuit.getState().run.ended) {
        vi.setSystemTime(Date.now() + 1000)
        useCircuit.getState().tick()
        const run = useCircuit.getState().run
        if (!run.ended && runStep(run).sec == null && Date.now() - run.at >= 40_000) useCircuit.getState().done()
        sync()
      }
      if (useCircuit.getState().ask) useCircuit.getState().finish(3)
      sync()
    }
    expect(seen).toBeGreaterThan(12)
  })
})

describe('the snapshot on the clock', () => {
  it('has the station alone, counts the whole workout, and leaves the session as it is', () => {
    seed({ mode: 'amrap', cap: 600 }, 1)
    useCircuit.getState().openAt(2)
    useCircuit.getState().start()
    vi.setSystemTime(T0 + 10_000)
    useCircuit.getState().tick()
    for (let k = 0; k < 3; k++) { vi.setSystemTime(Date.now() + 5000); useCircuit.getState().done() }
    const g = snapNow()
    expect(g.active.entries.map(e => e.i)).toEqual([2])
    expect(g.active.entries[0].sets).toHaveLength(2)
    expect(g.active.entries[0].sets[1]).not.toHaveProperty('sid')
    expect(g.active).toMatchObject({ cur: 2, count: 7, progress: [3, 7] })
    expect(active().entries[2].sets).toHaveLength(1)
    expect(new TextEncoder().encode(JSON.stringify(g)).length).toBeLessThan(GARMIN_MAX_BYTES)
  })
  it('is the usual window again once the clock is over, or runs for another workout', () => {
    seed({ mode: 'emom', every: 60, count: 9 }, 3)
    useCircuit.getState().openAt(2)
    useCircuit.getState().start()
    expect(snapNow().active.entries).toHaveLength(1)
    expect(circuitStation('other', useCircuit.getState().run)).toBe(null)
    useCircuit.getState().stop()
    if (useCircuit.getState().ask) useCircuit.getState().finish(0)
    expect(circuitStation('w1', useCircuit.getState().run)).toBe(null)
    expect(snapNow().active.entries.length).toBeGreaterThan(1)
  })
})
