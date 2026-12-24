// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest'
import { DEF } from '../../store/useStore.js'
import { WEEKS, GOALS, LEVELS, MINUTES, PLACES, ZONES, FOCUSES, DEFAULT_ASK, askOf, allowed, askStart, daysFor, draftPlan, dropItem, gymNow, kitOf, markAsked, minutesOf, optionsFor, startPlan, swapItem, weeksOf } from './plan.ts'
import type { GymAsk, GymDoc } from './plan.ts'
import { GYM } from './pool.ts'
import { endProgramme, programmeStatus } from '../programmes.js'
import { effectiveRoutineIds } from '../history.ts'
import { buildSessionEntry } from '../session-start.js'
import { draftCycle, resumeCycle, startCycle, endCycle, wodOf } from '../wod/cycle.ts'

const MON = '2026-12-21'
const words = { name: 'Muscle', folder: 'Gym', note: 'n', session: (k: string) => k }
const ask = (o: Partial<GymAsk> = {}): GymAsk => ({ ...DEFAULT_ASK, ...o })
const ids = (a: GymAsk, seed = 0) => draftPlan(a, seed)!.sessions.flatMap(s => s.items.map(x => x.id))
let S: GymDoc
beforeEach(() => { S = JSON.parse(JSON.stringify(DEF)) as GymDoc })

describe('writing a plan', () => {
  it('keeps to the kit, the level, the sore spots and the time, whatever is answered', () => {
    let n = 0
    const bad: string[] = []
    for (const goal of GOALS) for (const level of LEVELS) for (const minutes of MINUTES) for (const place of PLACES) for (const d of [2, 3, 4, 5, 6]) for (const zone of [null, ...ZONES]) {
      const a = ask({ goal, level, minutes, place, kit: ['barbell', 'band'], days: daysFor(d), zones: zone ? [zone] : [], focus: FOCUSES[n % FOCUSES.length]! })
      const p = draftPlan(a, n % 3)
      n++
      const no = (why: string) => bad.push(why + ' ' + JSON.stringify(a))
      if (!p) { no('nothing'); continue }
      if (String(p.sessions.map(s => s.day)) !== String(a.days)) no('days')
      for (const s of p.sessions) {
        if (new Set(s.items.map(x => x.id)).size !== s.items.length) no('twice')
        if (s.min > minutes) no('long')
        for (const x of s.items) {
          const e = GYM[x.id]!
          if (!allowed(e, a, true) || !e.need.every(k => kitOf(a).includes(k)) || (zone && e.z.includes(zone))) no(e.en)
          if (x.sets < 2 || x.sets > 5) no('sets')
        }
      }
    }
    expect(bad.slice(0, 5)).toEqual([])
  })
  it('covers legs, a push and a pull every week with nothing sore', () => {
    const bad: string[] = []
    for (const place of ['gym', 'dumbbells', 'none'] as const) for (const level of LEVELS) for (const minutes of MINUTES) for (const d of [2, 3, 4, 5, 6]) {
      const slots = new Set(ids(ask({ place, level, minutes, days: daysFor(d) })).map(id => GYM[id]!.slot))
      for (const need of [['quad', 'lunge'], ['hinge', 'glute'], ['push', 'incline'], ['row', 'pull']] as const) if (!need.some(k => slots.has(k))) bad.push([need, place, level, minutes, d].join(' '))
    }
    expect(bad).toEqual([])
  })
  it('stands in for a sore job with another kind of work, not the same one twice', () => {
    const first = draftPlan(ask({ zones: ['knee'] }))!.sessions[0]!.items.map(x => GYM[x.id]!.slot)
    expect(first.filter(s => s === 'glute')).toHaveLength(1)
    expect(first).toContain('hinge')
  })
  it('is the same for the same answers, and another one when asked for', () => {
    expect(draftPlan(ask())).toEqual(draftPlan(ask()))
    expect(ids(ask(), 1234)).not.toEqual(ids(ask(), 0))
  })
  it('asks a beginner for no barbell lift in a full gym, and nobody new for a pull-up', () => {
    expect(ids(ask()).filter(id => GYM[id]!.lv > 0)).toEqual([])
    expect(ids(ask({ place: 'own', kit: ['pullup'] }))).not.toContain('0652')
  })
  it('gives strength heavier sets than general fitness, and a focus more work', () => {
    const top = (g: GymAsk['goal']) => draftPlan(ask({ goal: g, level: 'regular' }))!.sessions[0]!.items[0]!
    expect(top('strength').reps!).toBeLessThan(top('general').reps!)
    expect(top('strength').rest).toBeGreaterThan(top('general').rest)
    const arms = (focus: GymAsk['focus']) => draftPlan(ask({ level: 'regular', days: daysFor(4), minutes: 45, focus }))!.sessions.flatMap(s => s.items).filter(x => x.slot === 'bi' || x.slot === 'tri').reduce((n, x) => n + x.sets, 0)
    expect(arms('arms')).toBeGreaterThan(arms(null))
  })
  it('reads answers it does not know at their defaults', () => {
    expect(askOf(null)).toEqual(DEFAULT_ASK)
    expect(askOf({ goal: 'x', days: [1], minutes: 7, zones: ['ear', 'knee'], kit: 'no' })).toEqual({ ...DEFAULT_ASK, zones: ['knee'] })
  })
})

describe('changing it first', () => {
  it('swaps one exercise for another that fits, and takes one out', () => {
    const d = draftPlan(ask({ zones: ['knee'] }))!
    const list = optionsFor(d, 0, 0)
    expect(list.length).toBeGreaterThan(0)
    expect(list.every(e => allowed(e, d.ask, true))).toBe(true)
    const next = swapItem(d, 0, 0, list[0]!.id)
    expect(next.sessions[0]!.items[0]!.id).toBe(list[0]!.id)
    expect(next.sessions[0]!.min).toBe(minutesOf(next.sessions[0]!.items))
    expect(dropItem(d, 0, 0).sessions[0]!.items).toHaveLength(d.sessions[0]!.items.length - 1)
    expect(swapItem(d, 0, 0, d.sessions[0]!.items[1]!.id)).toBe(d)
  })
})

describe('starting it', () => {
  const start = (o: Partial<GymAsk> = {}, today = MON) => startPlan(S, draftPlan(ask(o))!, words, today)
  it('puts its sessions on their days for eight weeks, two of them light, and your plan back at the end', () => {
    S.routines = [{ id: 'mine', name: 'Mine', ex: [] }]
    S.week = { 2: ['mine'] }
    expect(start()).toBe(true)
    expect(S.routines).toHaveLength(4)
    expect(effectiveRoutineIds(S, MON)).toEqual([S.routines[1]!.id])
    expect(effectiveRoutineIds(S, '2026-12-22')).toEqual([])
    expect(gymNow(S, MON)).toMatchObject({ week: 1, weeks: WEEKS, done: false })
    expect((programmeStatus(S, '2027-01-11') as { current: object }).current).toMatchObject({ deload: true })
    expect(gymNow(S, '2027-02-15')).toMatchObject({ done: true })
    endProgramme(S, '2027-02-15')
    expect(S.week).toEqual({ 2: ['mine'] })
    expect(S.routines).toHaveLength(4)
  })
  it('counts week 1 from the next Monday when this one is half gone, and trains already', () => {
    start({}, '2026-12-24')
    expect(gymNow(S, '2026-12-25')).toMatchObject({ week: 1 })
    expect(gymNow(S, '2026-12-28')).toMatchObject({ week: 1 })
    expect(gymNow(S, '2027-01-04')).toMatchObject({ week: 2 })
    expect(effectiveRoutineIds(S, '2026-12-25')).toHaveLength(1)
  })
  it('builds sessions the workout screen can run', () => {
    start({ level: 'regular', days: daysFor(6), minutes: 75 })
    for (const r of S.routines) for (const cfg of r.ex) {
      const e = buildSessionEntry(S, cfg.id, cfg, r, null) as unknown as { sets: unknown[] }
      expect(e.sets.length, cfg.id).toBeGreaterThanOrEqual(cfg.sets!)
    }
  })
  it('never starts over a workout', () => {
    S.active = { id: 'a' } as never
    const was = JSON.stringify(S)
    expect(start()).toBe(false)
    expect(JSON.stringify(S)).toBe(was)
  })
  it('pauses a WOD cycle, which can go on later with the gym plan put aside', () => {
    S.routines = [{ id: 'mine', name: 'Mine', ex: [] }]
    S.week = { 2: ['mine'] }
    startCycle(S, draftCycle(wodOf(S), { goal: 'general', weeks: 4, days: 3, minutes: 45, seed: 5 }, MON)!, MON)
    start()
    expect(wodOf(S).cycle!.paused).toBe(MON)
    expect(effectiveRoutineIds(S, MON)).toEqual([S.routines.at(-3)!.id])
    resumeCycle(S, MON)
    expect(gymNow(S, MON)).toBeNull()
    expect(S.week).toEqual({})
    endCycle(S, MON)
    expect(gymNow(S, MON)).toMatchObject({ week: 1 })
    expect(Object.keys(S.week!)).toEqual(['1', '3', '5'])
  })
  it('a second plan leaves the routines of the first, and your own plan is still the one that comes back', () => {
    S.routines = [{ id: 'mine', name: 'Mine', ex: [] }]
    S.week = { 2: ['mine'] }
    start()
    start({ days: daysFor(2) })
    expect(S.routines).toHaveLength(6)
    endProgramme(S, MON)
    expect(S.week).toEqual({ 2: ['mine'] })
  })
  it('has a light fourth and eighth week at every level', () => {
    for (const l of LEVELS) expect(weeksOf(l).map(w => !!w.deload)).toEqual([false, false, false, true, false, false, false, true])
  })
})

it('asks how you want to train once, and nobody who has something here', () => {
  expect(askStart(S)).toBe(true)
  expect(askStart({ ...S, routines: [{ id: 'r', name: 'R', ex: [] }] })).toBe(false)
  expect(askStart({ ...S, workouts: [{ id: 'w' }] as never })).toBe(false)
  markAsked(S)
  expect(askStart(S)).toBe(false)
})
