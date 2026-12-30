// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest'
import { DEFAULT_ATHLETE, draftCycle, endCycle, needsSync, openSlots, routineIdOf, saveWod, startCycle, stepAside, syncCycle, wodOf } from './cycle.ts'
import { endMixed, isBoxDay, needsMix, nextGym, nextWod, pickToday, setMixDay, setMixed, syncMixed } from './mixed.ts'
import { endProgramme, newProgramme, programmeStatus, saveProgramme, startProgramme } from '../programmes.js'
import { effectiveRoutineIds } from '../history.ts'
import { queueOf } from '../queue.ts'
import { KIT_KEYS } from './moves.ts'
import { DEF } from '../../store/useStore.js'
import type { WodDoc } from './types.ts'

const MON = '2026-12-21', TUE = '2026-12-22', WED = '2026-12-23', NEXT = '2026-12-28', LATER = '2027-01-11'
const at = (iso: string, h = 18) => new Date(`${iso}T${String(h).padStart(2, '0')}:00:00`).getTime()
let S: WodDoc
const prog = () => (S as Record<string, unknown>).programme as { id: string } | null
const train = (iso: string, ...ids: string[]) => { S.workouts.push({ id: `w${S.workouts.length}`, d: iso, start: at(iso), end: at(iso, 19), name: 'x', routineIds: ids, entries: [] } as never) }
const sync = (iso: string) => { if (needsSync(S, iso)) syncCycle(S, iso, at(iso, 20)); if (needsMix(S, iso)) syncMixed(S, iso, at(iso, 20)) }
const cycle = (iso = MON) => startCycle(S, draftCycle(wodOf(S), { goal: 'general', weeks: 4, days: 3, minutes: 60, seed: 77 }, iso)!, iso, at(iso, 8))
const week = { 1: ['a'], 3: ['b', 'x'], 5: ['a'] }
const gym = () => { S.week = structuredClone(week); const p = saveProgramme(S, newProgramme(S, 'Block', 4))!; startProgramme(S, p.id, MON) }

beforeEach(() => {
  S = { ...(JSON.parse(JSON.stringify(DEF)) as WodDoc), lang: 'en' }
  S.routines = ['a', 'b', 'x', 'n'].map(id => ({ id, name: id, ex: [] }))
  saveWod(S, { kit: { items: KIT_KEYS, u: 'kg' }, athlete: { ...DEFAULT_ATHLETE, level: 'scaled' } })
})

describe('a mixed week', () => {
  it('has both plans running and nothing planned until it is chosen', () => {
    gym(); cycle()
    expect(setMixed(S, [2, 4], MON, at(MON, 9))).toBe(true)
    expect(queueOf(S)).toBe(null)
    expect(effectiveRoutineIds(S, MON, MON)).toEqual([])
    expect(programmeStatus(S, MON)).toMatchObject({ week: 1, paused: false })
    expect(wodOf(S).cycle!.paused).toBeUndefined()
    expect(needsSync(S, MON) || needsMix(S, MON)).toBe(false)
    expect(pickToday(S, 'wod', MON)).toEqual([routineIdOf(wodOf(S).cycle!, 0, 0)])
    expect(pickToday(S, 'gym', MON)).toEqual(['a'])
    expect(effectiveRoutineIds(S, MON, MON)).toEqual(['a'])
    pickToday(S, 'rest', MON)
    expect(S.dayPlan![MON]).toBe('rest')
  })
  it('knows the box days, and one day changed', () => {
    setMixed(S, [2, 4], MON)
    const box = () => [MON, TUE].map(d => isBoxDay(wodOf(S).mix!, d))
    expect(box()).toEqual([false, true])
    pickToday(S, 'rest', MON)
    setMixDay(S, MON, 'box', MON)
    expect(S.dayPlan![MON]).toBeUndefined()
    setMixDay(S, TUE, 'free', MON)
    expect(box()).toEqual([true, false])
  })
  it('moves each plan on only when it is trained', () => {
    gym(); cycle(); setMixed(S, [], MON, at(MON, 9))
    train(MON, 'a'); sync(MON)
    expect(nextGym(S)).toEqual(['b', 'x'])
    // Weeks go by: the same session, the same week, and the cycle drops nothing.
    sync(LATER)
    expect(nextGym(S)).toEqual(['b', 'x'])
    expect(programmeStatus(S, LATER)).toMatchObject({ week: 1 })
    train(LATER, routineIdOf(wodOf(S).cycle!, 0, 0)); sync(LATER); sync('2027-01-18')
    expect(wodOf(S).cycle).toMatchObject({ w: 0 })
    expect(openSlots(wodOf(S).cycle!)).toHaveLength(2)
    expect(nextWod(S)).toBe(1)
    // The gym week is over with its third session, on whatever day.
    train('2027-01-18', 'x'); train('2027-01-19', 'a'); sync('2027-01-19')
    expect(nextGym(S)).toEqual(['a'])
    expect(programmeStatus(S, '2027-01-19')).toMatchObject({ week: 2 })
    expect(needsSync(S, '2027-01-19') || needsMix(S, '2027-01-19')).toBe(false)
  })
  it('goes on to the next week of the cycle right after its last session', () => {
    cycle(); setMixed(S, [], MON, at(MON, 9))
    for (const i of [0, 1, 2]) train(WED, routineIdOf(wodOf(S).cycle!, 0, i))
    sync(WED)
    expect(wodOf(S).cycle!.w).toBe(1)
    expect(S.routines.some(r => r.id === pickToday(S, 'wod', WED)[0])).toBe(true)
    expect(queueOf(S)).toBe(null)
  })
  it('gives back the plan that was running, the cycle', () => {
    gym(); cycle(); setMixed(S, [2], MON, at(MON, 9))
    endMixed(S, TUE, at(TUE))
    expect(wodOf(S).mix).toBe(null)
    expect(queueOf(S)!.ids).toHaveLength(3)
    expect(S.week).toEqual({})
    endCycle(S, TUE)
    expect(S.week).toEqual(week)
    expect(programmeStatus(S, TUE)).toMatchObject({ week: 1, paused: false })
  })
  it('gives back the plan that was running, the gym one, with the cycle on hold', () => {
    cycle(); stepAside(S, MON); gym(); setMixed(S, [2], MON, at(MON, 9))
    expect(wodOf(S).cycle!.paused).toBeUndefined()
    endMixed(S, TUE, at(TUE))
    expect(S.week).toEqual(week)
    expect(prog()).toBeTruthy()
    expect(wodOf(S).cycle!.paused).toBe(TUE)
  })
  it('takes in a programme started meanwhile, and the plan from before when it ends', () => {
    S.week = { 1: ['a'] }
    setMixed(S, [2], MON, at(MON, 9))
    const p = saveProgramme(S, { id: 'p', name: 'P', at: 1, weeks: [{}, {}], days: { 2: ['n'] } })!
    stepAside(S, TUE); startProgramme(S, p.id, TUE); sync(TUE)
    expect(nextGym(S)).toEqual(['n'])
    endProgramme(S, NEXT); sync(NEXT)
    expect(nextGym(S)).toEqual(['a'])
    endMixed(S, NEXT)
    expect(S.week).toEqual({ 1: ['a'] })
  })
  it('works with one plan, or none, and is left alone in the middle of a workout', () => {
    S.active = {} as never
    expect(setMixed(S, [2], MON)).toBe(false)
    S.active = null
    setMixed(S, [2], MON)
    expect([nextGym(S), nextWod(S)]).toEqual([null, null])
    cycle(TUE)
    expect(nextWod(S)).toBe(0)
    expect(queueOf(S)).toBe(null)
    endMixed(S, TUE, at(TUE))
    expect(queueOf(S)!.ids).toHaveLength(3)
  })
})
