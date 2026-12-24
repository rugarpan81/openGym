// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest'
import { draftCycle, startCycle, syncCycle, needsSync, wodOf, saveWod, saveFeel, answerAsk, adaptNow, openSlots, routineIdOf, slotKey, startWeekNow, replan, cycleCtx, DEFAULT_ATHLETE } from './cycle.ts'
import { shareDone, feelOf, liftSays, isLight, lightWeekSooner } from './adapt.ts'
import { loadCtx, strengthLoad } from './load.ts'
import { trimWod, wodToday } from './routine.ts'
import { MOVE, LIFT, KIT_KEYS } from './moves.ts'
import { buildCombinedEntries } from '../session-merge.js'
import { DEF } from '../../store/useStore.js'
import type { Cycle, Feel, Kit, Lift, Session, Wod, WodDoc } from './types.ts'
import type { Entry, SetRow, Workout } from '../../types/model.ts'

const FULL: Kit = { items: KIT_KEYS, u: 'kg' }
const MON = '2026-12-21'
const at = (iso: string, h = 18) => new Date(`${iso}T${String(h).padStart(2, '0')}:00:00`).getTime()
const plus = (iso: string, n: number) => new Date(at(iso, 12) + n * 86400000).toISOString().slice(0, 10)
const marks = Object.fromEntries((['backsquat', 'frontsquat', 'deadlift', 'press', 'pushpress', 'bench', 'clean', 'snatch'] as Lift[]).map(k => [k, { w: 100, u: 'kg' as const, d: '2026-12-01' }]))
let S: WodDoc
const cyc = () => wodOf(S).cycle!
const now = () => adaptNow(S)
beforeEach(() => {
  S = { ...(JSON.parse(JSON.stringify(DEF)) as WodDoc), lang: 'en' }
  saveWod(S, { kit: FULL, athlete: { ...DEFAULT_ATHLETE, level: 'scaled', skills: { pullup: 'ok', boxjump: 'ok' }, marks } })
})
const begin = (o = {}) => startCycle(S, draftCycle(wodOf(S), { goal: 'strength', weeks: 8, days: 3, minutes: 60, seed: 77, ...o }, MON)!, MON, at(MON, 8))
/** Trains session `i` exactly as its routine asks, `f` changing the lift's sets, `circuits` its clock. */
function train(i: number, iso: string, { f = (r: SetRow) => r, circuits }: { f?: (r: SetRow) => SetRow; circuits?: unknown[] } = {}): string {
  const id = routineIdOf(cyc(), cyc().w, i)
  const lift = cyc().plan[cyc().w]![i]!.strength
  const { entries } = buildCombinedEntries(S, [id]) as { entries: Entry[] }
  for (const e of entries) e.sets = e.sets.map(r => ({ ...r, done: true })).map(r => (lift && e.id === LIFT[lift.k]!.id && !e.sg && r.phase !== 'warmup' && !r.warmup ? f(r) : r))
  const wid = `w${S.workouts.length}`
  S.workouts.push({ id: wid, d: iso, start: at(iso), end: at(iso, 19), routineIds: [id], entries, ...(circuits ? { circuits } : {}) } as Workout)
  syncCycle(S, iso, at(iso, 20))
  return wid
}
const cap = (done: number[], o = {}) => [{ sg: 'wod', mode: 'fortime', ended: 'cap', cfg: { rounds: 4 }, stations: done.map(n => ({ id: 'x', done: n })), ...o }]
/** Whole weeks, every session answered with `f`. */
function weeks(n: number, f: (w: number, i: number) => Feel | null) {
  for (let k = 0; k < n; k++) {
    const day = plus(MON, 7 * k)
    if (needsSync(S, day)) syncCycle(S, day, at(day, 7))
    startWeekNow(S, day)
    const w = cyc().w
    for (const i of openSlots(cyc())) { const v = f(w, i); const wid = train(i, day); if (v) saveFeel(S, wid, v, day) }
  }
}

describe('what a session says', () => {
  it('a For Time under its cap: hard, or too much with less than two thirds of it', () => {
    const w = (c: unknown[]) => ({ id: 'a', d: MON, entries: [], circuits: c }) as unknown as Workout
    expect(shareDone(w(cap([4, 3])))).toBeCloseTo(7 / 8)
    expect(feelOf(w(cap([4, 3])), {})).toBe(3)
    expect(feelOf(w(cap([2, 2])), {})).toBe(4)
    // 21-15-9: the round of 9 is not a third of the work.
    expect(shareDone(w(cap([2, 2], { cfg: { rounds: 3, scheme: [21, 15, 9] } })))).toBeCloseTo(0.8)
    expect(feelOf(w(cap([4, 4], { ended: 'done' })), {})).toBe(null)
    expect(feelOf(w(cap([1, 1], { ended: 'stopped' })), {})).toBe(null)
    // The cap can make an answer worse, never better.
    expect(feelOf(w(cap([4, 3])), { a: 1 })).toBe(3)
    expect(feelOf(w(cap([4, 3])), { a: 4 })).toBe(4)
  })
  it('missed reps, then the RPE on the sets, then the answer', () => {
    const x = { strength: { k: 'backsquat', sets: 3, reps: 5, pct: 75, rpe: 8 } } as unknown as Session
    const w = (...sets: SetRow[]) => ({ id: 'a', d: MON, entries: [{ id: '0043', target: { reps: 5, weight: 75 }, sets: sets.map(s => ({ w: 75, r: 5, done: true, ...s })) }] }) as unknown as Workout
    expect(liftSays(x, w({}, {}), null)).toBe(0)
    expect(liftSays(x, w({}, {}), 1)).toBe(1)
    expect(liftSays(x, w({}, {}), 3)).toBe(0)
    expect(liftSays(x, w({}, {}), 4)).toBe(-1)
    expect(liftSays(x, w({ rpe: 8 }), 4)).toBe(0)
    expect(liftSays(x, w({ rpe: 6 }, { rpe: 6.5 }), 4)).toBe(1)
    expect(liftSays(x, w({ rir: 0 }), 1)).toBe(-1)
    expect(liftSays(x, w({}, { r: 3 }), 1)).toBe(-1)
    // Fewer reps with more on the bar is a choice, not a miss. Easy with less on it says nothing.
    expect(liftSays(x, w({ w: 90, r: 3 }), null)).toBe(0)
    expect(liftSays(x, w({ w: 60 }), 1)).toBe(0)
    expect(liftSays(x, w({ r: 2, done: false }, {}), null)).toBe(0)
  })
})

describe('the lift', () => {
  const k = () => cyc().plan[0]![0]!.strength!.k
  it('an easy one adds a step to that lift only, and taking the answer back undoes it', () => {
    begin()
    const wid = train(0, MON)
    expect(now().tune).toEqual({})
    saveFeel(S, wid, 1, MON)
    expect(now().tune).toEqual({ [k()]: 2.5 })
    expect(cyc().log.filter(r => r.k === 'load')).toHaveLength(1)
    saveFeel(S, wid, 4, MON)
    expect(now().tune).toEqual({ [k()]: -2.5 })
    expect(cyc().log.filter(r => r.k === 'load')).toHaveLength(1)
    saveFeel(S, wid, null, MON)
    expect(now().tune).toEqual({})
    S.workouts = []
    expect(now()).toEqual({ tune: {}, cut: 0, asks: [] })
  })
  it('missed reps take a step off without any answer', () => {
    begin()
    train(0, MON, { f: r => ({ ...r, r: Number(r.r) - 2 }) })
    expect(now().tune).toEqual({ [k()]: -2.5 })
  })
  it('a session that raised the 1RM adds nothing on top', () => {
    begin()
    const wid = train(0, MON, { f: r => ({ ...r, w: 105 }) })
    saveFeel(S, wid, 1, MON)
    expect(now().tune).toEqual({})
  })
  it('stops at 5 % and asks; a yes adds one step, a no waits for the next time', () => {
    begin()
    // The same lift, four times over, all easy.
    const c = cyc()
    const x = c.plan[0]![0]!
    const put = (n: number, answers: Cycle['answers'] = {}) => {
      const plan = Array.from({ length: 8 }, () => [x, x, x])
      const state: Cycle['state'] = {}
      const feels: Record<string, Feel> = {}
      S.workouts = Array.from({ length: n }, (_, i) => {
        state[slotKey(i, 0)] = { st: 'done', d: plus(MON, i), wid: `e${i}` }; feels[`e${i}`] = 1
        return { id: `e${i}`, d: plus(MON, i), start: at(plus(MON, i)), entries: [{ id: LIFT[x.strength!.k]!.id, target: { reps: 5, weight: 60 }, sets: [{ w: 60, r: 5, done: true }] }] } as unknown as Workout
      })
      saveWod(S, { cycle: { ...c, w: n - 1, plan, state, answers }, feels })
    }
    put(2); expect(now()).toMatchObject({ tune: { [k()]: 5 }, asks: [] })
    put(3); expect(now()).toMatchObject({ tune: { [k()]: 5 }, asks: [{ id: `e2:${k()}`, kind: 'load', dir: 1 }] })
    answerAsk(S, `e2:${k()}`, true, MON)
    expect(now()).toMatchObject({ tune: { [k()]: 7.5 }, asks: [] })
    put(3); answerAsk(S, `e2:${k()}`, false, MON)
    expect(now()).toMatchObject({ tune: { [k()]: 5 }, asks: [] })
    put(4, { [`e2:${k()}`]: 'no' })
    expect(now().asks).toHaveLength(1)
  })
  it('the kilos: a step the plates can make, never past the limit, never up after a break', () => {
    const st = { k: 'backsquat', sets: 5, reps: 5, pct: 75, rpe: 8 }
    const kg = (n: number, w = 100, ease = 0) => strengthLoad(loadCtx(S, { ...wodOf(S).athlete, marks: { backsquat: { w, u: 'kg', d: MON } } }, FULL, ease, MON, { tune: n ? { backsquat: n } : {} }), st)
    expect([kg(-5).w, kg(-2.5).w, kg(0).w, kg(2.5).w, kg(5).w]).toEqual([70, 72.5, 75, 77.5, 77.5])
    expect(kg(2.5)).toMatchObject({ moved: 1, reps: 5 })
    expect(kg(-2.5)).toMatchObject({ moved: -1, reps: 5 })
    expect(kg(0).moved).toBeUndefined()
    for (let w = 40; w <= 220; w += 7) for (const n of [2.5, 5]) expect(kg(n, w).w).toBeLessThanOrEqual(Math.max(kg(0, w).w, w * 0.75 * 1.05) + 1e-6)
    expect(kg(5, 100, 20).w).toBe(kg(0, 100, 20).w)
  })
})

describe('the WOD', () => {
  const run = (list: Feel[]) => {
    begin({ days: 6 })
    list.forEach((v, i) => saveFeel(S, train(i, plus(MON, i)), v, plus(MON, i)))
    return now().cut
  }
  it('two hard ones 10 % less, two too much 20 %, one alone nothing', () => {
    expect(run([3])).toBe(0)
    expect(run([3, 3])).toBe(10)
    expect(run([3, 4])).toBe(10)
    expect(run([4, 4])).toBe(20)
    expect(run([3, 2, 3])).toBe(0)
  })
  it('back to the whole of it after two good ones', () => {
    expect(run([4, 4, 2])).toBe(20)
    expect(run([4, 4, 2, 1])).toBe(0)
  })
  it('reaches the routines still to come this week', () => {
    begin({ days: 6 })
    const left = () => JSON.stringify(S.routines.find(r => r.id === routineIdOf(cyc(), 0, 5))!.ex)
    const before = left()
    for (const i of [0, 1]) saveFeel(S, train(i, MON), 4, MON)
    expect(cyc().log.some(r => r.k === 'vol')).toBe(true)
    expect(left()).not.toBe(before)
    expect(S.routines.find(r => r.id === routineIdOf(cyc(), 0, 5))!.note).toContain('20%')
  })
  it('never cuts more than asked, nor the kinds of movement, in any WOD of many cycles', () => {
    const size = (w: Wod): number => (w.mode === 'amrap' ? w.cap! : w.mode === 'intervals' ? w.rounds! : w.scheme ? w.scheme.reduce((a, b) => a + b, 0) : 0)
    let cuts = 0, all = 0
    for (let seed = 1; seed <= 30; seed++) for (const goal of ['general', 'endurance'] as const) for (const minutes of [30, 60]) {
      const d = draftCycle(wodOf(S), { goal, weeks: 4, days: 4, minutes, seed }, MON)!
      for (const x of d.plan.flat()) for (const pct of [10, 20]) {
        const w = trimWod(x.wod, pct)
        all++
        if (JSON.stringify(w) !== JSON.stringify(x.wod)) cuts++
        expect(w.moves.map(m => m.k)).toEqual(x.wod.moves.map(m => m.k))
        w.moves.forEach((m, i) => { if (!w.scheme || MOVE[m.k]!.u !== 'reps') { expect(m.n).toBeLessThanOrEqual(x.wod.moves[i]!.n); expect(m.n).toBeGreaterThanOrEqual(x.wod.moves[i]!.n * 0.8 - 1e-6) } })
        if (size(x.wod)) { expect(size(w)).toBeLessThanOrEqual(size(x.wod)); expect(size(w)).toBeGreaterThanOrEqual(size(x.wod) * 0.8 - 1e-6) }
      }
    }
    expect(cuts / all).toBeGreaterThan(0.75)
  })
  it('a light day is not cut twice, and a break counts instead of adding up', () => {
    begin()
    const x = cyc().plan[0]![0]!
    const ctx = (ease: number) => ({ ...cycleCtx(S, wodOf(S), FULL), cut: 20, ease })
    expect(wodToday({ ...x, deload: true }, ctx(0))).toEqual(x.wod)
    expect(wodToday(x, ctx(0.2))).toEqual(wodToday(x, { ...ctx(0.2), cut: 0 }))
  })
})

describe('a light week', () => {
  it('is only proposed, and a no is not asked again', () => {
    begin({ days: 6 })
    const plan = JSON.stringify(cyc().plan)
    for (const i of [0, 1]) saveFeel(S, train(i, MON), 4, MON)
    expect(now().asks.map(a => a.kind)).toEqual(['light'])
    expect(JSON.stringify(cyc().plan)).toBe(plan)
    answerAsk(S, now().asks[0]!.id, false, MON)
    expect(now().asks).toEqual([])
    saveFeel(S, train(2, MON), 2, MON)
    expect(now().asks).toEqual([])
  })
  it('in a week already begun, what is left of it', () => {
    begin({ days: 6 })
    for (const i of [0, 1]) saveFeel(S, train(i, MON), 4, MON)
    answerAsk(S, now().asks[0]!.id, true, MON)
    expect(cyc().plan[0]!.map(x => !!x.deload)).toEqual([false, false, true, true, true, true])
    expect(now().asks).toEqual([])
    // Writing the rest of the cycle again keeps it light.
    expect(replan(S, {}, MON)).toBe(true)
    expect(openSlots(cyc()).every(i => cyc().plan[0]![i]!.deload)).toBe(true)
  })
  it('before a week begins, the planned one comes forward', () => {
    begin()
    const was = cyc().plan
    const L = was.findIndex(isLight)
    expect(L).toBeGreaterThan(1)
    weeks(1, () => 4)
    expect(cyc().w).toBe(1)
    answerAsk(S, now().asks.find(a => a.kind === 'light')!.id, true, plus(MON, 1))
    expect(isLight(cyc().plan[1])).toBe(true)
    expect(cyc().plan).toHaveLength(8)
    expect(cyc().plan.filter(isLight)).toHaveLength(1)
    expect(cyc().plan[2]).toEqual(was[1])
    expect(openSlots(cyc())).toEqual([0, 1, 2])
  })
  it('stays where it was when moving it would leave too many hard weeks in a row', () => {
    begin({ weeks: 12 })
    expect(lightWeekSooner(cyc(), 3)).toBe(null)
  })
})

it('a cycle from before all this runs on as it was', () => {
  begin()
  const old = JSON.parse(JSON.stringify(S.wod)) as Record<string, unknown>
  delete old.feels
  S.wod = old as never
  expect(now()).toEqual({ tune: {}, cut: 0, asks: [] })
  weeks(3, () => null)
  expect(now()).toEqual({ tune: {}, cut: 0, asks: [] })
  expect(cyc().w).toBe(3)
})
