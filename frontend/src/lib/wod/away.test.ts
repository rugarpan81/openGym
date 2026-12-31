// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest'
import { DEFAULT_ATHLETE, addDays, draftCycle, needsSync, openSlots, routineIdOf, saveWod, setupFor, startCycle, syncCycle, wodOf } from './cycle.ts'
import { awayRoutineId, awaySession, backAdvice, endAway, makeAwaySession, needsAway, setAway, syncAway } from './away.ts'
import { oneSession, sessionMin } from './engine.ts'
import { setMixed } from './mixed.ts'
import { newProgramme, programmeStatus, saveProgramme, startProgramme } from '../programmes.js'
import { effectiveRoutineIds } from '../history.ts'
import { workoutsLeft } from '../week-left.js'
import { KIT_KEYS } from './moves.ts'
import { DEF } from '../../store/useStore.js'
import type { Kit, WodDoc } from './types.ts'

const MON = '2026-12-21'
const day = (n: number) => addDays(MON, n)
const at = (iso: string, h = 18) => new Date(`${iso}T${String(h).padStart(2, '0')}:00:00`).getTime()
const NONE: Kit = { items: ['wall'], u: 'kg' }
let S: WodDoc
const train = (iso: string, ...ids: string[]) => { S.workouts.push({ id: `w${S.workouts.length}`, d: iso, start: at(iso), end: at(iso, 19), name: 'x', routineIds: ids, entries: [] } as never) }
// In the order App.jsx runs them.
const open = (iso: string) => { if (needsAway(S, iso)) syncAway(S, iso, at(iso, 9)); if (needsSync(S, iso)) syncCycle(S, iso, at(iso, 9)) }
const cycle = () => startCycle(S, draftCycle(wodOf(S), { goal: 'general', weeks: 4, days: 3, minutes: 60, seed: 77 }, MON)!, MON, at(MON, 8))
const cyc = () => wodOf(S).cycle!
const trip = (from: number, back: number | null, why: string | null = null, today = from) => setAway(S, { from: day(from), back: back == null ? null : day(back), why }, day(today), at(day(today), 9))

beforeEach(() => {
  S = { ...(JSON.parse(JSON.stringify(DEF)) as WodDoc), lang: 'en' }
  S.routines = ['a', 'b'].map(id => ({ id, name: id, ex: [] }))
  saveWod(S, { kit: { items: KIT_KEYS, u: 'kg' }, athlete: { ...DEFAULT_ATHLETE, level: 'scaled' } })
})

describe('days away', () => {
  it('leave the week empty, and only what was picked for one of them stays', () => {
    S.week = { 1: ['a'], 3: ['b'] }
    trip(7, 14, null, 0)
    expect(wodOf(S).away!.on).toBeUndefined()
    expect([0, 7, 9, 14].map(n => effectiveRoutineIds(S, day(n), day(0)))).toEqual([['a'], [], [], ['a']])
    S.dayPlan = { [day(9)]: 'a' }
    expect(effectiveRoutineIds(S, day(9), day(0))).toEqual(['a'])
    expect(workoutsLeft(S, day(7))).toBe(null)
    expect(S.week).toEqual({ 1: ['a'], 3: ['b'] })
  })
  it('hold the cycle, opened or not since the first one, and no session is lost', () => {
    cycle()
    train(MON, routineIdOf(cyc(), 0, 0)); open(MON)
    trip(2, 9, null, 0)
    const left = openSlots(cyc()).length
    // The app is opened again well after the return.
    open(day(10))
    expect(wodOf(S).away).toBe(null)
    expect([cyc().w, cyc().paused, openSlots(cyc()).length]).toEqual([0, undefined, left])
    expect(Object.values(cyc().state).some(x => x.st === 'miss')).toBe(false)
    expect(wodOf(S).back).toMatchObject({ from: day(2), back: day(9) })
  })
  it('hold a programme, and one paused by hand stays paused', () => {
    const p = saveProgramme(S, newProgramme(S, 'Block', 4))!; startProgramme(S, p.id, MON)
    trip(1, 15)
    expect(programmeStatus(S, day(8))).toMatchObject({ week: 1, paused: true })
    open(day(15))
    expect(programmeStatus(S, day(15))).toMatchObject({ week: 1, paused: false })
    cycle(); saveWod(S, { cycle: { ...cyc(), paused: MON } })
    trip(16, 18); open(day(18))
    expect(cyc().paused).toBe(MON)
  })
  it('wait for the workout in progress', () => {
    trip(0, 3); S.active = { entries: [] } as never
    expect(endAway(S, day(3))).toBe(false)
    expect(needsAway(S, day(3))).toBe(false)
  })
})

describe('a session away', () => {
  it('needs nothing, changes when asked, and is another one the day after', () => {
    trip(0, null)
    for (const minutes of [30, 45, 60]) {
      expect(makeAwaySession(S, { minutes, kit: NONE }, MON)).toBe(true)
      const r = S.routines.filter(x => String(x.id).startsWith('wodaway-'))
      expect(r.map(x => x.id)).toEqual([awayRoutineId(S, MON)])
      expect(r[0]!.ex.length).toBeGreaterThan(3)
    }
    const first = awaySession(S, MON)!.session.wod
    train(MON, awayRoutineId(S, MON)!)
    expect(awaySession(S, MON)).toBe(null)
    makeAwaySession(S, { minutes: 60, kit: NONE }, day(1))
    expect(awaySession(S, day(1))!.session.wod.moves).not.toEqual(first.moves)
    expect(wodOf(S).away!.n).toBe(1)
  })
  it('fills most of the time asked for, and never goes over it by much', () => {
    for (const minutes of [30, 45, 60]) for (const kit of [NONE, { items: ['wall', 'dumbbell'], u: 'kg' } as Kit]) for (let seed = 1; seed <= 25; seed++) {
      const w = wodOf(S)
      const min = sessionMin(oneSession(setupFor({ ...w, kit }, { goal: 'general', weeks: 4, days: 3, minutes, seed }), seed)!, minutes, 1)
      expect(min).toBeGreaterThanOrEqual(minutes * 0.7)
      expect(min).toBeLessThanOrEqual(minutes + 3)
    }
  })
  it('has strength when there is time and kit, softer after a break', () => {
    train(day(-15)); trip(0, null)
    makeAwaySession(S, { minutes: 60, kit: { items: ['dumbbell'], u: 'kg' } }, MON)
    expect(awaySession(S, MON)!.session.strength).toBeTruthy()
    expect(S.routines.at(-1)!.note).toContain('20%')
    makeAwaySession(S, { minutes: 30, kit: { items: ['dumbbell'], u: 'kg' } }, MON)
    expect(awaySession(S, MON)!.session.strength).toBeUndefined()
  })
  it('goes with the trip', () => {
    trip(0, null); makeAwaySession(S, { minutes: 30, kit: NONE }, MON)
    endAway(S, day(2))
    expect(S.routines.map(r => r.id)).toEqual(['a', 'b'])
  })
})

describe('the return', () => {
  // The last workout was on MON, the trip begins the day after.
  const back = (n: number, why: string | null = null) => { train(MON); trip(1, null, why); endAway(S, day(n), at(day(n), 9)); return backAdvice(S, day(n))! }
  it.each([[4, 'normal', 0], [5, 'easy', 0], [10, 'easy', 0], [11, 'week', 20], [21, 'week', 20], [22, 'weeks', 30]])('after %i days without training: %s', (n, kind, ease) => {
    expect(back(n)).toMatchObject({ kind, ease, gap: n })
  })
  it('counts what was trained away', () => {
    train(MON); trip(1, null); train(day(20)); endAway(S, day(22))
    // Nineteen days of nothing, two days ago: still the softer week.
    expect(backAdvice(S, day(22))).toMatchObject({ kind: 'week', gap: 20, days: 1, away: 21 })
    S.workouts = []; for (let i = 0; i <= 20; i += 3) train(day(i))
    expect(backAdvice(S, day(22))).toMatchObject({ kind: 'normal', gap: 4, days: 6 })
  })
  it('gives no figures to who was ill, said or noted', () => {
    expect(back(15, 'sick')).toMatchObject({ kind: 'health', ease: 0 })
    saveWod(S, { back: { ...wodOf(S).back!, why: null } })
    S.dayNotes = { [day(3)]: { tag: 'injured' } } as never
    expect(backAdvice(S, day(15))!.kind).toBe('health')
  })
  it('goes by the calendar after a long one, and ends', () => {
    back(25)
    train(day(25)); train(day(30))
    expect([25, 31, 32, 38].map(n => backAdvice(S, day(n))?.ease)).toEqual([30, 30, 15, 15])
    train(day(35)); train(day(38))
    expect(backAdvice(S, day(39))).toBe(null)
    S.workouts = []; train(MON); train(day(25))
    expect(backAdvice(S, day(54))).toBe(null)
  })
  it('softens the cycle by itself: two weeks after a long one', () => {
    cycle(); train(MON, routineIdOf(cyc(), 0, 0)); open(MON)
    trip(1, 28); open(day(28))
    expect([cyc().ease, cyc().easeNext]).toEqual([30, 15])
    for (const [i, s] of openSlots(cyc()).entries()) train(day(28 + i), routineIdOf(cyc(), cyc().w, s))
    open(day(30))
    expect([cyc().w, cyc().ease, cyc().easeNext]).toEqual([1, 15, undefined])
    for (const [i, s] of openSlots(cyc()).entries()) train(day(35 + i), routineIdOf(cyc(), 1, s))
    open(day(38))
    expect([cyc().w, cyc().ease]).toEqual([2, undefined])
  })
  it('softens it too when the first workout was on the last day away, and in a mixed week', () => {
    cycle(); setMixed(S, [2, 4], MON); train(MON)
    trip(1, 26); open(day(12))
    expect(cyc().ease).toBe(20)
    train(day(25)); open(day(26))
    expect([cyc().ease, cyc().easeNext]).toEqual([30, 15])
  })
})
