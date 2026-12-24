// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest'
import { draftCycle, startCycle, endCycle, syncCycle, needsSync, wodOf, saveWod, saveFeel, openSlots, routineIdOf, replan, slotKey, pauseCycle, resumeCycle, DEFAULT_ATHLETE } from './cycle.ts'
import { nextCycle } from './next.ts'
import { KIT_KEYS } from './moves.ts'
import { queueOf, queueNext } from '../queue.ts'
import { DEF } from '../../store/useStore.js'
import type { Feel, PastCycle, WodDoc } from './types.ts'

const MON = '2026-12-21'
const at = (iso: string, h = 18) => new Date(`${iso}T${String(h).padStart(2, '0')}:00:00`).getTime()
let S: WodDoc
const cyc = () => wodOf(S).cycle!
const begin = (o = {}, today = MON) => { startCycle(S, draftCycle(wodOf(S), { goal: 'general', weeks: 4, days: 4, minutes: 60, seed: 77, ...o }, today)!, today, at(today, 8)) }
const train = (i: number, iso: string) => { S.workouts.push({ id: `w${S.workouts.length}`, d: iso, start: at(iso), end: at(iso, 19), name: 'x', routineIds: [routineIdOf(cyc(), cyc().w, i)], entries: [] } as never) }
beforeEach(() => {
  S = { ...(JSON.parse(JSON.stringify(DEF)) as WodDoc), lang: 'en' }
  saveWod(S, { kit: { items: KIT_KEYS, u: 'kg' }, athlete: { ...DEFAULT_ATHLETE, level: 'scaled', skills: { pullup: 'ok' } } })
})

describe('a pause', () => {
  it('leaves Home, lets weeks go by and comes back to the same sessions, softer', () => {
    begin()
    train(0, MON)
    pauseCycle(S, MON, at(MON, 20))
    const plan = JSON.stringify(cyc().plan)
    expect(S.queue).toBe(null)
    expect(cyc().state[slotKey(0, 0)]!.st).toBe('done')
    expect(needsSync(S, '2027-01-18')).toBe(false)
    syncCycle(S, '2027-01-18', at('2027-01-18', 7))
    expect([cyc().w, cyc().paused]).toEqual([0, MON])
    resumeCycle(S, '2027-01-18', at('2027-01-18', 8))
    expect([cyc().w, cyc().weekOf, cyc().ease, cyc().paused]).toEqual([0, '2027-01-18', 20, undefined])
    expect(openSlots(cyc())).toEqual([1, 2, 3])
    expect(JSON.stringify(cyc().plan)).toBe(plan)
    expect(queueNext(S, '2027-01-18', '2027-01-18')).toBe(routineIdOf(cyc(), 0, 1))
    expect(needsSync(S, '2027-01-18')).toBe(false)
    expect(cyc().log.map(x => [x.k, x.t])).toEqual([['pause', undefined], ['resume', '28'], ['ease', '20']])
  })
  it('a short one is not softer, and back late in the week nothing is lost on Monday', () => {
    begin()
    train(0, MON)
    pauseCycle(S, '2026-12-22', at('2026-12-22'))
    resumeCycle(S, '2026-12-31', at('2026-12-31', 8))
    expect(cyc().ease).toBeUndefined()
    syncCycle(S, '2027-01-04', at('2027-01-04', 7))
    expect([cyc().w, openSlots(cyc()).length]).toEqual([0, 3])
  })
  it('answers, a new setup and a session trained meanwhile do not end it nor get lost', () => {
    begin()
    train(0, MON)
    pauseCycle(S, MON, at(MON, 20))
    saveFeel(S, 'w0', 4, MON)
    expect(replan(S, { days: 3 }, MON)).toBe(true)
    expect([S.queue, cyc().paused]).toEqual([null, MON])
    train(1, '2026-12-23')
    resumeCycle(S, '2026-12-28', at('2026-12-28', 7))
    expect(cyc().state[slotKey(0, 1)]!.st).toBe('done')
    expect(cyc().w).toBe(0)
  })
  it('a finished week moves on when it is resumed', () => {
    begin({ days: 2 })
    pauseCycle(S, MON, at(MON, 9))
    train(0, MON); train(1, '2026-12-22')
    resumeCycle(S, '2026-12-23', at('2026-12-23', 8))
    expect(cyc().w).toBe(1)
    expect(queueOf(S)!.startsOn).toBe('2026-12-28')
  })
  it('a plan of your own made in the pause is put aside and comes back; ended paused, the old one does', () => {
    S.routines = [{ id: 'mine', name: 'Mine', ex: [] }, { id: 'trip', name: 'Trip', ex: [] }]
    S.week = { 1: ['mine'] }
    begin()
    const early = JSON.parse(JSON.stringify(S))
    pauseCycle(S, MON, at(MON, 9))
    S.week = { 2: ['trip'] }
    resumeCycle(S, '2026-12-28', at('2026-12-28', 8))
    expect(S.week).toEqual({})
    expect(queueOf(S)!.ids).toHaveLength(4)
    endCycle(S, '2026-12-29')
    expect(S.week).toEqual({ 2: ['trip'] })
    S = early
    pauseCycle(S, MON, at(MON, 9))
    endCycle(S, '2026-12-29')
    expect(S.week).toEqual({ 1: ['mine'] })
    expect(S.routines.map(r => r.id)).toEqual(['mine', 'trip'])
  })
  it('is not possible in the middle of a workout', () => {
    begin()
    S.active = { start: 1, entries: [] } as never
    pauseCycle(S, MON, at(MON, 9))
    expect(cyc().paused).toBeUndefined()
    expect(S.queue).not.toBe(null)
  })
})

describe('the next cycle', () => {
  const END = '2027-02-01'
  const past = (o: Partial<PastCycle>, feels: number[] = []) => {
    const p: PastCycle = { id: 'p', goal: 'general', weeks: 4, days: 4, minutes: 60, startedOn: '2027-01-04', endedOn: END, done: 16, total: 16, due: 16, ran: 4, ...o }
    S.workouts = feels.map((_, i) => ({ id: `f${i}`, d: '2027-01-10', start: i + 1, routineIds: [`wod-p-0-${i}`], entries: [] })) as never
    saveWod(S, { past: [p], feels: Object.fromEntries(feels.map((f, i) => [`f${i}`, f as Feel])) })
    return nextCycle(S, wodOf(S), END)
  }
  it('fewer days when under 60 % was done, or fewer minutes with two days already', () => {
    expect(past({ done: 9 })).toMatchObject({ change: { days: 3 }, why: [{ because: 'missed', n: 9, of: 16 }] })
    expect(past({ days: 6, done: 7, due: 24 })!.change).toEqual({ days: 2 })
    expect(past({ done: 10 })!.change).toEqual({})
    expect(past({ days: 2, done: 3, due: 8 })!.change).toEqual({ minutes: 45 })
    expect(past({ days: 2, done: 3, due: 8, minutes: 45 })).toBe(null)
  })
  it('less when most were hard, more when most were easy, one change of load at a time', () => {
    expect(past({}, [3, 4, 3, 2])!.change).toEqual({ days: 3 })
    expect(past({ days: 3 }, [3, 4, 3, 2])!.change).toEqual({ minutes: 45 })
    expect(past({}, [1, 1, 1, 2])!.change).toEqual({ days: 5 })
    expect(past({ days: 5 }, [1, 1, 1, 2])!.change).toEqual({})
    expect(past({ done: 11 }, [1, 1, 1, 2])!.change).toEqual({})
    expect(past({}, [4, 4, 4])!.change).toEqual({})
    expect(past({ done: 5 }, [4, 4, 4, 4])!.why).toHaveLength(1)
  })
  it('a shorter cycle when it was left halfway, counting only what came up', () => {
    expect(past({ weeks: 12, total: 48, due: 14, done: 13, ran: 4 })).toEqual({ change: { weeks: 4 }, why: [{ k: 'weeks', to: 4, ran: 4, of: 12 }] })
    expect(past({ weeks: 8, total: 32, due: 20, done: 19, ran: 5 })!.change).toEqual({})
  })
  it('says nothing with little to go on, long after, or for an old line ended early', () => {
    expect(past({ due: 3, done: 1, ran: 1 })).toBe(null)
    expect(past({ due: undefined, ran: undefined, done: 6 })).toBe(null)
    expect(past({ due: undefined, ran: undefined })!.why[0]!.k).toBe('same')
    expect(past({ endedOn: '2026-10-01' })).toBe(null)
  })
  it('a cycle writes the line it is read from', () => {
    begin()
    train(0, MON)
    syncCycle(S, '2026-12-28', at('2026-12-28', 7))
    train(0, '2026-12-28')
    syncCycle(S, '2027-01-04', at('2027-01-04', 7))
    expect(nextCycle(S, wodOf(S), '2027-01-04')).toBe(null)
    endCycle(S, '2027-01-04')
    expect(wodOf(S).past[0]).toMatchObject({ done: 2, due: 8, ran: 2, total: 16, minutes: 60 })
    expect(nextCycle(S, wodOf(S), '2027-01-04')!.change).toEqual({ days: 2 })
  })
})
