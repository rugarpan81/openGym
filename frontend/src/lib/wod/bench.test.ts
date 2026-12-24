// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest'
import { BENCHES, BENCH, asNamed, attempts, attemptOf, beforeOf, benchWod, gain } from './bench.ts'
import { generate, lighten, rerollWod, swapMove, adaptTo, unadapt, testSlots, wodMax, sessionMin, WEEKS, DAYS, MINUTES } from './engine.ts'
import { DEFAULT_ATHLETE, DEFAULT_PREFS, benchRoutine, benchNow, draftCycle, lightWeek, replan, routineIdOf, saveWod, setTodayKit, skipSession, slotKey, startCycle, syncCycle, wodOf } from './cycle.ts'
import { testRows, weekRows } from './progress.ts'
import { MOVE, LIFT, KIT_KEYS, SKILLS, blocked, lvl } from './moves.ts'
import { sessionRoutine, wodToday } from './routine.ts'
import { loadCtx } from './load.ts'
import { buildCombinedEntries } from '../session-merge.js'
import { circuitOf } from '../circuit.js'
import { DEF } from '../../store/useStore.js'
import type { Athlete, Goal, Kit, KitKey, Session, Setup, Wod, WodDoc } from './types.ts'

const FULL: Kit = { items: KIT_KEYS, u: 'kg' }
const ALL_OK = Object.fromEntries(SKILLS.map(s => [s.sk, 'ok'])) as Athlete['skills']
const MARKS = Object.fromEntries((['backsquat', 'deadlift', 'press', 'clean', 'snatch'] as const).map(k => [k, { w: 80, u: 'kg', d: '2026-12-01' }])) as Athlete['marks']
const rx: Athlete = { level: 'rx', skills: ALL_OK, avoid: [], zones: [], marks: MARKS }
const setup = (o: Partial<Setup> = {}): Setup => ({ goal: 'general', weeks: 6, days: 4, minutes: 60, seed: 5, kit: FULL, athlete: rx, prefs: DEFAULT_PREFS, ...o })
const tested = (p: Session[][]) => p.flatMap((week, w) => week.flatMap((x, s) => (x.wod.bench ? [{ w, s, x }] : [])))

describe('the benchmarks', () => {
  it('are the known ones for someone who does them as written', () => {
    for (const b of BENCHES) expect(asNamed(benchWod(b, rx, FULL)!), b.k).toBe(true)
    expect(benchWod(BENCH.cindy!, rx, FULL)).toMatchObject({ mode: 'amrap', cap: 1200, moves: [{ k: 'pullup', n: 5 }, { k: 'pushup', n: 10 }, { k: 'airsq', n: 15 }] })
    expect(benchWod(BENCH.fran!, rx, FULL)).toMatchObject({ mode: 'fortime', scheme: [21, 15, 9] })
    expect(benchWod(BENCH.murph!, rx, FULL)!.moves.map(d => d.n)).toEqual([1600, 100, 200, 300, 1600])
  })
  it('are made to fit, inside what a level does in one WOD, or not offered', () => {
    for (const level of ['beginner', 'scaled', 'rx'] as const) for (const skills of [{}, ALL_OK]) for (const items of [KIT_KEYS, ['dumbbell', 'wall'], ['kettlebell', 'jumprope'], []] as KitKey[][]) {
      const a = { ...rx, level, skills }
      for (const b of BENCHES) {
        const w = benchWod(b, a, { items, u: 'kg' })
        if (!w) continue
        for (const d of w.moves) {
          expect(blocked(MOVE[d.k]!, a, { items, u: 'kg' }), b.k + d.k).toBe(null)
          const n = w.mode === 'amrap' ? 0 : w.scheme && MOVE[d.k]!.u === 'reps' ? w.scheme.reduce((x, y) => x + y, 0) : d.n * w.rounds!
          if (!b.hand) expect(n, `${b.k} ${level} ${d.k}`).toBeLessThanOrEqual(MOVE[d.k]!.max[lvl(level)]!)
        }
      }
    }
    expect(benchWod(BENCH.karen!, rx, { items: [], u: 'kg' })).toBe(null)
  })
})

describe('in a cycle', () => {
  // Every setup there is: one test per goal, with room for a slow machine.
  it.each((['general', 'strength', 'endurance', 'gymnastics'] as Goal[]).map((goal, i) => ({ goal, i })))('$goal: the same one in the first and the last week, for everyone it fits, inside the clock', { timeout: 30000 }, ({ goal, i }) => {
    const from = i * WEEKS.length * DAYS.length * MINUTES.length * 3
    let n = from, some = 0
    for (const weeks of WEEKS) for (const days of DAYS) for (const minutes of MINUTES) for (const items of [KIT_KEYS, [], ['dumbbell']] as KitKey[][]) {
      const st = setup({ goal, weeks, days, minutes, seed: ++n, kit: { items, u: 'kg' }, athlete: { ...rx, level: (['beginner', 'scaled', 'rx'] as const)[n % 3]! } })
      const plan = generate(st)!
      const got = tested(plan)
      const tag = [goal, weeks, days, minutes, items].join('/')
      expect(got.length, tag).toBe(2)
      some++
      expect([got[0]!.w, got[1]!.w], tag).toEqual([0, weeks - 1])
      expect(got[0]!.x.wod, tag).toEqual(got[1]!.x.wod)
      expect(BENCH[got[0]!.x.wod.bench!]!.hand).toBeFalsy()
      // Both fresh, or both after the lift; and never the lift of the day in the test.
      expect(!!got[0]!.x.strength, tag).toBe(!!got[1]!.x.strength)
      for (const { x } of got) {
        expect(x.skill).toBeUndefined()
        expect(sessionMin(x, minutes, lvl(st.athlete.level)), tag).toBeLessThanOrEqual(minutes)
        if (x.strength) expect(x.wod.moves.map(d => MOVE[d.k]!.id), tag).not.toContain(LIFT[x.strength.k]!.id)
      }
    }
    expect(some).toBe(n - from)
    expect(some).toBe(240)
  })
  it('only when wanted, and none is a cycle too', () => {
    expect(tested(generate(setup({ prefs: { ...DEFAULT_PREFS, tests: false } }))!)).toEqual([])
    expect(tested(generate(setup(), null)!)).toEqual([])
    expect(generate(setup({ prefs: { ...DEFAULT_PREFS, tests: false } }))).toEqual(generate(setup(), null))
  })
  it('a bar only with a 1RM to load it from', () => {
    for (let seed = 1; seed < 60; seed++) for (const { x } of tested(generate(setup({ seed, athlete: { ...rx, marks: {} } }))!)) for (const d of x.wod.moves) expect(MOVE[d.k]!.load?.on).not.toBe('bar')
  })
  it('has its place in every week there is', () => {
    for (const goal of ['general', 'strength', 'endurance', 'gymnastics'] as Goal[]) for (const weeks of WEEKS) for (const days of DAYS) expect(testSlots({ goal, weeks, days, minutes: 60 })).toBeTruthy()
  })
  it('changed in any way it is not one', () => {
    const plan = generate(setup())!
    const { w, s, x } = tested(plan)[0]!
    expect(swapMove(x, 0, 'burpee', setup()).wod.bench).toBeUndefined()
    expect(lighten(x).wod.bench).toBeUndefined()
    expect(rerollWod(plan, w, s, setup())!.wod.bench).toBeUndefined()
    const away = adaptTo({ ...x, wod: benchWod(BENCH.cindy!, rx, FULL)! }, { items: [], u: 'kg' }, setup())
    expect(away.wod.bench).toBeUndefined()
    expect(unadapt(away).wod.bench).toBe('cindy')
    // Trimmed after hard sessions: not this one. Softer after a break: yes, and then it is no test.
    const S = { ...DEF, workouts: [] } as unknown as WodDoc
    expect(wodToday(x, loadCtx(S, rx, FULL, 0, '2026-12-21', { cut: 20 }))).toEqual(x.wod)
    expect(wodToday(x, loadCtx(S, rx, FULL, 20, '2026-12-21')).bench).toBeUndefined()
  })
  it('another bell than the one it was frozen with is not the same', () => {
    const wod: Wod = { ...benchWod(BENCH.bells!, rx, FULL)!, fix: { u: 'kg', w: [24, 24, null] } }
    const x: Session = { type: 'mixed', warm: [], cool: [], wod }
    expect(adaptTo(x, { ...FULL, kb: [16, 24] }, setup()).wod.bench).toBe('bells')
    expect(adaptTo(x, { ...FULL, kb: [16] }, setup()).wod.bench).toBeUndefined()
  })
})

const MON = '2026-12-21'
const at = (iso: string, h = 18) => new Date(`${iso}T${String(h).padStart(2, '0')}:00:00`).getTime()
let S: WodDoc
const cyc = () => wodOf(S).cycle!
type E = { id: string; sg?: string; target: Record<string, unknown>; sets: { r?: number; w?: number; done?: boolean }[] }
/** Routine `id` done as written, its clock ending as `run` says. */
function perform(id: string, iso: string, run: Record<string, unknown>, change: (e: E, i: number) => void = () => {}) {
  const { entries } = buildCombinedEntries(S, [id]) as { entries: E[] }
  const wod = entries.filter(e => e.sg === 'wod')
  wod.forEach((e, i) => { for (const s of e.sets) s.done = true; change(e, i) })
  const cfg = circuitOf(entries, wod.map(e => entries.indexOf(e)), { onTarget: true })!
  const w = { id: `w${S.workouts.length}`, d: iso, start: at(iso), end: at(iso, 19), name: 'x', routineIds: [id], entries, circuits: [{ mode: 'circuit', sg: 'warm', ended: 'done', stations: [{}] }, { mode: cfg.mode, sg: 'wod', cfg, ended: 'done', rounds: 0, extra: 0, sec: 0, skipped: 0, stations: wod.map(e => ({ id: e.id, done: e.sets.length })), ...run }] }
  S.workouts.push(w as never)
  return w as never as WodDoc['workouts'][number]
}
beforeEach(() => {
  S = { ...(JSON.parse(JSON.stringify(DEF)) as WodDoc), lang: 'en' }
  saveWod(S, { kit: FULL, athlete: { ...DEFAULT_ATHLETE, level: 'rx', skills: ALL_OK } })
})

describe('the result', () => {
  const by = (k: string, iso: string, run: Record<string, unknown>, change?: (e: E, i: number) => void) => { const id = benchRoutine(S, k)!; return attemptOf(perform(id, iso, run, change), {})! }
  it('an AMRAP is rounds and reps, a For Time its time, or how much of it', () => {
    expect(by('cindy', MON, { ended: 'cap', rounds: 12, extra: 7 })).toMatchObject({ k: 'cindy', rounds: 12, extra: 7, total: 367 })
    expect(by('helen', MON, { sec: 600 })).toMatchObject({ sec: 600 })
    expect(by('helen', MON, { ended: 'cap', stations: [{ done: 2 }, { done: 2 }, { done: 1 }] }).share).toBeCloseTo(5 / 9)
    expect(attemptOf(perform('wodtest-helen', MON, { ended: 'stopped' }), {})).toBe(null)
  })
  it('compares the same with the same, and nothing else', () => {
    by('helen', '2026-11-01', { sec: 700 })
    by('helen', '2026-11-10', { sec: 640 }, (e, i) => { if (i === 1) for (const s of e.sets) s.w = 16 })
    by('helen', '2026-11-20', { sec: 600 }, (e, i) => { if (i === 2) e.sets[0]!.r = 3 })
    by('helen', '2026-12-01', { sec: 650 })
    const list = attempts(S, {})
    expect(beforeOf(list, list[1]!)).toBe(null)
    expect(list[2]!.sig).toBe(null)
    expect(beforeOf(list, list[3]!)).toBe(list[0])
    expect(gain(list[3]!, list[0]!)).toEqual({ by: 50, in: 'sec' })
    expect(testRows(S, wodOf(S))[0]!.list.map(x => x.gain?.by ?? null)).toEqual([50, null, null, null])
  })
  it('finishing beats the cap, whatever the time', () => {
    const a = by('helen', '2026-11-01', { ended: 'cap', stations: [{ done: 2 }, { done: 2 }, { done: 2 }] }), b = by('helen', MON, { sec: 900 })
    expect(gain(b, a)).toEqual({ by: 1, in: 'way' })
  })
  it('Murph runs twice and is one clock', () => {
    const id = benchRoutine(S, 'murph')!
    const { entries } = buildCombinedEntries(S, [id]) as { entries: E[] }
    const wod = entries.filter(e => e.sg === 'wod')
    expect(wod.map(e => e.id)).toEqual(['0685', '0652', '0662', '3948', '0685'])
    expect(circuitOf(entries, wod.map(e => entries.indexOf(e)), { onTarget: true })).toMatchObject({ mode: 'fortime', rounds: 1, cap: 3600 })
    expect(attemptOf(perform(id, MON, { sec: 3000 }), {})).toMatchObject({ sec: 3000 })
  })
  it('by hand it stays as it was last time, until asked for anew', () => {
    benchRoutine(S, 'helen')
    saveWod(S, { athlete: { ...wodOf(S).athlete, level: 'beginner' } })
    expect(benchNow(S, 'helen')!.moves[0]!.n).toBe(400)
    expect(benchNow(S, 'helen', true)!.moves[0]!.n).toBe(200)
    saveWod(S, { kit: { items: [], u: 'kg' } })
    expect(benchNow(S, 'helen')).toBe(null)
  })
})

describe('over a cycle', () => {
  const begin = (o = {}) => startCycle(S, draftCycle(wodOf(S), { goal: 'general', weeks: 4, days: 4, minutes: 60, seed: 3, ...o }, MON)!, MON, at(MON, 8))
  const first = () => tested(cyc().plan)[0]!, last = () => tested(cyc().plan).at(-1)!
  it('keeps the weights that were really used for the last week, and names both', () => {
    let seed = 1
    do { S.workouts = []; begin({ seed: seed++ }) } while (!first().x.wod.moves.some(d => MOVE[d.k]!.load?.on === 'kb'))
    const { s, x } = first()
    const j = x.wod.moves.findIndex(d => MOVE[d.k]!.load?.on === 'kb')
    expect(x.wod.fix!.w[j]).toBeGreaterThan(0)
    const w = perform(routineIdOf(cyc(), 0, s), MON, x.wod.mode === 'amrap' ? { ended: 'cap', rounds: 5 } : { sec: 500 }, (e, i) => { if (i === j) for (const r of e.sets) r.w = 20 })
    syncCycle(S, MON, at(MON, 20))
    expect(wodOf(S).tests).toEqual({ [String(w.id)]: x.wod.bench })
    expect(last().w).toBe(3)
    expect(last().x.wod.fix!.w[j]).toBe(20)
    const r = sessionRoutine(last().x, { id: 'z', name: 'z', minutes: 60, c: loadCtx(S, wodOf(S).athlete, FULL) })
    S.routines.push(r)
    const again = perform('z', '2027-01-12', x.wod.mode === 'amrap' ? { ended: 'cap', rounds: 6 } : { sec: 450 })
    saveWod(S, { tests: { ...wodOf(S).tests, [String(again.id)]: x.wod.bench! } })
    expect(testRows(S, wodOf(S))[0]!.list[0]!.gain!.by).toBeGreaterThan(0)
    expect(weekRows(S, wodOf(S), 8, '2027-01-12').map(q => q.feels.length)).toEqual([1])
  })
  it('a new setup keeps the test that was begun, or has none', () => {
    begin()
    const { s, x } = first()
    perform(routineIdOf(cyc(), 0, s), MON, x.wod.mode === 'amrap' ? { ended: 'cap', rounds: 5 } : { sec: 500 })
    syncCycle(S, MON, at(MON, 20))
    const was = last().x.wod
    expect(replan(S, { days: 3 }, MON)).toBe(true)
    expect(last().w).toBe(3)
    expect(last().x.wod).toEqual(was)
    saveWod(S, { athlete: { ...wodOf(S).athlete, avoid: was.moves.map(d => d.k) } })
    expect(replan(S, {}, MON)).toBe(true)
    expect(tested(cyc().plan).filter(q => q.w > 0)).toEqual([])
  })
  it('a cycle from before there were any gets none', () => {
    saveWod(S, { prefs: { ...DEFAULT_PREFS, tests: false } })
    begin()
    saveWod(S, { cycle: { ...cyc(), v: 1 }, prefs: DEFAULT_PREFS })
    const was = JSON.stringify(cyc().plan)
    expect(replan(S, {}, MON)).toBe(true)
    expect(JSON.stringify(cyc().plan)).toBe(was)
  })
  it('done another way it is not one: other kit, a light week, left out', () => {
    begin()
    const { s } = first()
    setTodayKit(S, s, { items: [], u: 'kg' }, MON)
    const x = cyc().plan[0]![s]!
    if (!x.wod.bench) { perform(routineIdOf(cyc(), 0, s), MON, { sec: 300 }); syncCycle(S, MON, at(MON, 20)); expect(wodOf(S).tests).toEqual({}) }
    lightWeek(S, MON)
    for (const [i, y] of cyc().plan[0]!.entries()) if (!cyc().state[slotKey(0, i)]) expect(y.wod.bench).toBeUndefined()
    skipSession(S, cyc().order.find(i => !cyc().state[slotKey(0, i)])!, MON)
    expect(last().w).toBe(3)
  })
})
