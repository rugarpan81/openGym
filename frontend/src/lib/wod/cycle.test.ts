// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest'
import { draftCycle, startCycle, endCycle, syncCycle, needsSync, wodOf, saveWod, openSlots, routineIdOf, setTodayKit, changeWod, changeMove, skipSession, putFirst, lightWeek, replan, liftElsewhere, slotKey, startWeekNow, DEFAULT_ATHLETE } from './cycle.ts'
import { loadCtx, strengthLoad, wodLoad, refKg } from './load.ts'
import { MOVE, KIT_KEYS, SKILLS } from './moves.ts'
import { sessionRoutine } from './routine.ts'
import { queueOf, queueNext } from '../queue.ts'
import { circuitOf } from '../circuit.js'
import { buildCombinedEntries } from '../session-merge.js'
import { supersetUnits } from '../history.ts'
import { startProgramme, newProgramme, saveProgramme } from '../programmes.js'
import { DEF } from '../../store/useStore.js'
import type { Kit, WodDoc } from './types.ts'

const FULL: Kit = { items: KIT_KEYS, u: 'kg' }
const MON = '2026-12-21'
const at = (iso: string, h = 18) => new Date(`${iso}T${String(h).padStart(2, '0')}:00:00`).getTime()
let S: WodDoc
const fresh = (): WodDoc => ({ ...(JSON.parse(JSON.stringify(DEF)) as WodDoc), lang: 'en' })
const cyc = () => wodOf(S).cycle!
const ask = { goal: 'general' as const, weeks: 4, days: 4, minutes: 60, seed: 77 }
const begin = (o = {}, today = MON) => { startCycle(S, draftCycle(wodOf(S), { ...ask, ...o }, today)!, today, at(today, 8)) }
const train = (i: number, iso: string) => {
  const id = routineIdOf(cyc(), cyc().w, i)
  S.workouts.push({ id: `w${S.workouts.length}`, d: iso, start: at(iso), end: at(iso, 19), name: S.routines.find(r => r.id === id)!.name, routineIds: [id], entries: [] } as never)
}
beforeEach(() => {
  S = fresh()
  saveWod(S, { kit: FULL, athlete: { ...DEFAULT_ATHLETE, level: 'scaled', skills: { pullup: 'ok', boxjump: 'ok' } } })
})

describe('starting and ending', () => {
  it("puts the week on Home's queue, and your own plan back at the end", () => {
    S.routines = [{ id: 'mine', name: 'Mine', ex: [] }]
    S.week = { 1: ['mine'] }
    begin()
    expect(S.week).toEqual({})
    expect(queueOf(S)!.ids).toHaveLength(4)
    expect(queueNext(S, MON, MON)).toBe(routineIdOf(cyc(), 0, 0))
    endCycle(S, MON)
    expect(S.week).toEqual({ 1: ['mine'] })
    expect(S.queue).toBe(null)
    expect(S.routines.map(r => r.id)).toEqual(['mine'])
    expect(wodOf(S).past[0]).toMatchObject({ done: 0, total: 16 })
  })
  it('puts a running programme aside and resumes it', () => {
    S.routines = [{ id: 'mine', name: 'Mine', ex: [] }]
    S.week = { 1: ['mine'] }
    const p = saveProgramme(S, newProgramme(S, 'Block', 6))!
    startProgramme(S, p.id, MON)
    begin()
    expect((S as Record<string, unknown>).programme).toBe(null)
    endCycle(S, '2027-01-04')
    expect((S as Record<string, unknown>).programme).toMatchObject({ id: p.id, startedOn: '2027-01-04' })
    expect(((S as Record<string, unknown>).programme as Record<string, unknown>).pausedOn).toBeUndefined()
  })
  it('starting on a Friday does not lose the first week on Monday', () => {
    begin({}, '2026-12-25')
    train(0, '2026-12-26')
    syncCycle(S, '2026-12-28', at('2026-12-28', 7))
    expect(cyc().w).toBe(0)
    expect(cyc().state[slotKey(0, 0)]!.st).toBe('done')
  })
})

describe('the routines it writes', () => {
  it('are ones openGym can start: warm-up, strength, WOD on its clock, stretches', () => {
    begin()
    for (const id of queueOf(S)!.ids) {
      const { entries } = buildCombinedEntries(S, [id]) as { entries: { id: string; sg?: string; sets: unknown[]; target: Record<string, unknown> }[] }
      expect(entries.length).toBeGreaterThan(4)
      for (const e of entries) expect(e.sets.length).toBeGreaterThan(0)
      const clocks = supersetUnits(entries as never).map((u: number[]) => circuitOf(entries, u, { onTarget: true })).filter(Boolean)
      expect(clocks.length).toBe(3)
      expect(clocks[1]!.mode).toBe(cyc().plan[0]![queueOf(S)!.ids.indexOf(id)]!.wod.mode)
    }
  })
  it('a 21-15-9 opens with those reps', () => {
    begin()
    const ctx = loadCtx(S, wodOf(S).athlete, FULL)
    const r = sessionRoutine({ type: 'mixed', warm: [], cool: [], wod: { mode: 'fortime', dom: 'short', min: 6, cap: 600, rounds: 3, scheme: [21, 15, 9], moves: [{ k: 'thruster', n: 21 }, { k: 'pullup', n: 21 }] } }, { id: 'x', name: 'x', minutes: 60, c: ctx })
    S.routines.push(r)
    const { entries } = buildCombinedEntries(S, ['x']) as { entries: { sets: { r: number; w: number }[] }[] }
    expect(entries.map(e => e.sets.map(s => s.r))).toEqual([[21, 15, 9], [21, 15, 9]])
    expect(entries[0]!.sets[0]!.w).toBe(20)
  })
})

describe('moving on', () => {
  it('ticks what was trained, and a finished week waits for Monday', () => {
    begin()
    expect(needsSync(S, MON)).toBe(false)
    train(0, MON)
    expect(needsSync(S, MON)).toBe(true)
    syncCycle(S, MON, at(MON, 20))
    expect(openSlots(cyc())).toEqual([1, 2, 3])
    for (const i of [1, 2, 3]) train(i, '2026-12-24')
    syncCycle(S, '2026-12-24', at('2026-12-24', 20))
    expect(cyc().w).toBe(1)
    expect(queueOf(S)!.startsOn).toBe('2026-12-28')
    startWeekNow(S, '2026-12-25')
    expect(queueOf(S)!.startsOn).toBe('2026-12-25')
    train(0, '2026-12-25')
    syncCycle(S, '2026-12-28', at('2026-12-28', 7))
    expect(cyc().w).toBe(1)
    expect(needsSync(S, '2026-12-28')).toBe(false)
  })
  it('lost sessions are dropped, never piled up', () => {
    begin()
    train(0, MON)
    syncCycle(S, MON, at(MON, 20))
    syncCycle(S, '2026-12-28', at('2026-12-28', 7))
    expect(cyc().w).toBe(1)
    expect(queueOf(S)!.ids).toHaveLength(4)
    expect([1, 2, 3].map(i => cyc().state[slotKey(0, i)]!.st)).toEqual(['miss', 'miss', 'miss'])
  })
  it('two lost strength days put strength first', () => {
    begin({ goal: 'endurance', days: 3 })
    for (const n of [0, 1]) {
      const day = ['2026-12-22', '2026-12-29'][n]!
      train(0, day)
      syncCycle(S, day, at(day, 20))
      const next = ['2026-12-28', '2027-01-04'][n]!
      syncCycle(S, next, at(next, 7))
    }
    expect(cyc().w).toBe(2)
    expect(cyc().plan[2]![cyc().order[0]!]!.strength).toBeTruthy()
    expect(cyc().order[0]).toBe(1)
  })
  it('a week nothing was trained in waits, and a long break comes back softer', () => {
    begin()
    syncCycle(S, '2026-12-28', at('2026-12-28', 7))
    expect([cyc().w, cyc().weekOf, cyc().ease]).toEqual([0, '2026-12-28', undefined])
    const before = JSON.parse(JSON.stringify(S.routines))
    syncCycle(S, '2027-01-04', at('2027-01-04', 7))
    expect([cyc().w, cyc().ease]).toEqual([0, 20])
    expect(S.routines).not.toEqual(before)
    expect(needsSync(S, '2027-01-04')).toBe(false)
  })
  it('ends by itself after the last session', () => {
    S.routines = [{ id: 'mine', name: 'Mine', ex: [] }]
    S.week = { 3: ['mine'] }
    begin({ days: 2 })
    let day = new Date(MON + 'T12:00:00')
    for (let w = 0; w < 4; w++) {
      const iso = day.toISOString().slice(0, 10)
      syncCycle(S, iso, at(iso, 7)); startWeekNow(S, iso)
      train(0, iso); train(1, iso)
      syncCycle(S, iso, at(iso, 20))
      day = new Date(day.getTime() + 7 * 86400000)
    }
    expect(wodOf(S).cycle).toBe(null)
    expect(wodOf(S).past[0]).toMatchObject({ done: 8, total: 8 })
    expect(S.week).toEqual({ 3: ['mine'] })
  })
})

describe('changing today', () => {
  it("today's kit changes one session and comes off again", () => {
    begin()
    const plan = JSON.parse(JSON.stringify(cyc().plan))
    expect(setTodayKit(S, 0, { items: ['wall'], u: 'kg' }, MON)).toBe(true)
    expect(cyc().plan[0]![0]!.swaps!.length).toBeGreaterThan(0)
    expect(cyc().plan.slice(1)).toEqual(plan.slice(1))
    expect(cyc().plan[0]!.slice(1)).toEqual(plan[0].slice(1))
    expect(S.routines.find(r => r.id === routineIdOf(cyc(), 0, 0))!.note).toContain('→')
    setTodayKit(S, 0, null, MON)
    expect(cyc().plan).toEqual(plan)
  })
  it('offers a session whose lift can be done', () => {
    begin({ goal: 'strength', days: 3 })
    const c = cyc()
    // Squat day without a rack: the press day still works with the bar alone.
    const i = c.plan[0]!.findIndex(s => s.strength?.k === 'backsquat')
    const e = liftElsewhere(S, i, { items: KIT_KEYS.filter(k => k !== 'rack'), u: 'kg' })
    expect(e.fits).toBe(false)
    expect(e.others.length).toBeGreaterThan(0)
    putFirst(S, e.others[0]!, MON)
    expect(queueNext(S, MON, MON)).toBe(routineIdOf(cyc(), 0, e.others[0]!))
    expect(liftElsewhere(S, i, FULL).fits).toBe(true)
  })
  it('Change WOD, one movement, skip, light week', () => {
    begin()
    const was = cyc().plan[0]![1]!.wod
    changeWod(S, 1, MON)
    expect(cyc().plan[0]![1]!.wod).not.toEqual(was)
    changeMove(S, 1, 0, 'burpee', MON)
    expect(cyc().plan[0]![1]!.wod.moves[0]!.k).toBe('burpee')
    skipSession(S, 0, MON)
    changeWod(S, 2, MON)
    expect(queueOf(S)!.ids).not.toContain(routineIdOf(cyc(), 0, 0))
    lightWeek(S, MON)
    expect(openSlots(cyc()).every(i => cyc().plan[0]![i]!.deload)).toBe(true)
    expect(cyc().log.map(x => x.k)).toEqual(['wod', 'move', 'skip', 'wod', 'deload'])
  })
  it('a new setup rewrites only what is to come', () => {
    begin()
    train(1, MON)
    syncCycle(S, MON, at(MON, 20))
    const done = JSON.parse(JSON.stringify(cyc().plan[0]![1]))
    saveWod(S, { athlete: { ...wodOf(S).athlete, zones: ['knee'] } })
    expect(replan(S, { days: 3 }, MON)).toBe(true)
    expect(cyc().plan[0]![1]).toEqual(done)
    expect(cyc().state[slotKey(0, 1)]!.st).toBe('done')
    expect(cyc().plan.slice(1).every(w => w.length === 3)).toBe(true)
    for (const [w, week] of cyc().plan.entries()) for (const [i, s] of week.entries()) if (w || i !== 1) for (const d of s.wod.moves) expect(MOVE[d.k]!.z).not.toContain('knee')
    // A limit nothing fits changes nothing.
    saveWod(S, { kit: { items: [], u: 'kg' }, athlete: { ...wodOf(S).athlete, zones: ['shoulder', 'wrist', 'back', 'hip', 'knee', 'ankle'], avoid: ['bridge', 'superman'] } })
    const keep = JSON.stringify(cyc())
    expect(replan(S, {}, MON)).toBe(false)
    expect(JSON.stringify(cyc())).toBe(keep)
  })
})

describe('weights', () => {
  const lift = { k: 'backsquat', sets: 5, reps: 5, pct: 75, rpe: 8 }
  const a = () => wodOf(S).athlete
  it('no reference, no load: the empty bar, whatever the week', () => {
    expect(strengthLoad(loadCtx(S, a(), FULL), { ...lift, pct: 85 })).toMatchObject({ w: 20, how: 'start' })
    expect(wodLoad(loadCtx(S, a(), FULL), MOVE.thruster!.load)).toMatchObject({ w: 20, guess: true })
    S.body = 'female'
    expect(strengthLoad(loadCtx(S, a(), FULL), lift).w).toBe(15)
  })
  it('a percentage of the mark, or of what was logged since', () => {
    saveWod(S, { athlete: { ...a(), marks: { backsquat: { w: 100, u: 'kg', d: '2026-12-01' } } } })
    expect(strengthLoad(loadCtx(S, a(), FULL, 0, MON), lift)).toMatchObject({ w: 75, how: 'pct' })
    S.workouts.push({ id: 'a', d: '2026-12-20', start: at('2026-12-20'), entries: [{ id: '0043', sets: [{ w: 110, r: 1, done: true }] }] } as never)
    expect(refKg(loadCtx(S, a(), FULL, 0, MON), 'backsquat')).toBeCloseTo(110, 0)
    // Half a year later that set says nothing about today.
    expect(refKg(loadCtx(S, { ...a(), marks: {} }, FULL, 0, '2027-09-01'), 'backsquat')).toBe(null)
    expect(strengthLoad(loadCtx(S, { ...a(), marks: { backsquat: { w: 100, u: 'kg', d: '2026-12-21' } } }, FULL, 20, MON), lift).w).toBeLessThan(75)
  })
  it('few plates or light bells: more reps, never more weight', () => {
    saveWod(S, { athlete: { ...a(), marks: { backsquat: { w: 140, u: 'kg', d: '2026-12-01' } } } })
    const x = strengthLoad(loadCtx(S, a(), { ...FULL, barMax: 80 }, 0, MON), lift)
    expect(x.w).toBe(80); expect(x.reps).toBeGreaterThan(5)
    expect(wodLoad(loadCtx(S, a(), { ...FULL, kb: [8] }), MOVE.swing!.load)).toMatchObject({ w: 8 })
    expect(wodLoad(loadCtx(S, a(), { ...FULL, kb: [8] }), MOVE.swing!.load).f).toBeGreaterThan(1)
    expect(wodLoad(loadCtx(S, a(), { ...FULL, kb: [32] }), MOVE.swing!.load).f).toBeLessThan(1)
  })
  it('pounds stay pounds', () => {
    S.unit = 'lb'
    expect(strengthLoad(loadCtx(S, { ...a(), marks: { backsquat: { w: 200, u: 'lb', d: MON } } }, FULL, 0, MON), lift).w % 5).toBe(0)
  })
})

it('a whole cycle stays small enough to sync', () => {
  saveWod(S, { athlete: { ...wodOf(S).athlete, skills: Object.fromEntries(SKILLS.map(s => [s.sk, 'ok'])) } })
  begin({ weeks: 12, days: 6, minutes: 75 })
  expect(JSON.stringify(S.wod).length).toBeLessThan(60000)
})
