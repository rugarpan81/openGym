// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest'
import { DAYS12, THREE_AMRAPS, ON_OFF, CHIPPER, ROUNDS, COMPLEX, SAMPLES } from './samples.ts'
import { SPRINT, TWO_AMRAPS, THREE_RM, SYNCHRO, INTERVALS, WALL_CLIMB, SAMPLES2 } from './samples2.ts'
import { HIGH_BOX } from './samples3.ts'
import { missingIn, shownParts } from './detail.ts'
import { workoutText } from '../workout-text.js'
import { boxHeads } from '../../components/boxday/BoxResults.jsx'
import { readBoxText, lengthOf, readMoves, secondsOf } from './read.ts'
import { matchName } from './names.ts'
import { buildBoxWorkout, emptyDraft, figures, keepDraft, linesOf, loadDraft, nameOf, recall } from './save.ts'
import type { Draft } from './save.ts'
import { appendLoggedWorkout } from '../log-workout.ts'
import type { LogProfile } from '../log-workout.ts'
import { editCompletedSession, saveWorkoutEdit } from '../session-edit.js'
import { mergeStates } from '../sync-merge.ts'
import { EXIDX } from '../exercises.ts'
import { loadCtx, refKg } from '../wod/load.ts'
import { todayISO } from '../format.ts'

const S = (x: object = {}): LogProfile => ({ unit: 'kg', workouts: [], routines: [], customEx: [], exWeights: {}, ...x }) as unknown as LogProfile
const wod = (text: string) => { const day = readBoxText(text); const p = day.parts.findIndex(x => x.kind === 'wod'); return { day, p, part: day.parts[p]! } }
const draft = (text: string, x: Partial<Draft> = {}): Draft => ({ ...emptyDraft(), text, ...x })
const reps = (w: { entries: { id: string; sets: { r?: number | null }[] }[] }, id?: string): number => w.entries.filter(e => !id || e.id === id).flatMap(e => e.sets).reduce((n, s) => n + (s.r || 0), 0)
const save = { name: 'Box', d: '2026-01-10', min: 60 }
/** The key of the first line that says `name`. */
const key = (text: string, name: RegExp): string => { const day = readBoxText(text); for (const [p, part] of day.parts.entries()) for (const l of linesOf(S(), part, p, draft(text)).flat()) if (name.test(l.move.raw)) return l.key; throw new Error('no line') }

describe('reading', () => {
  it('finds the parts, and leaves no line unread', () => {
    for (const [k, text] of Object.entries(SAMPLES)) {
      const day = readBoxText(text)
      expect(day.parts.map(p => p.kind), k).toEqual(k === 'DAYS12' || k === 'THREE_AMRAPS' ? ['warm', 'wod'] : ['warm', 'strength', 'wod'])
      expect(day.parts.flatMap(p => p.unread), k).toEqual([])
    }
  })
  it('reads the clocks', () => {
    const clocks = (t: string) => readBoxText(t).parts.map(p => p.clock)
    expect(clocks(DAYS12)).toEqual([{ mode: 'every', every: 60, rounds: 1, cap: 0 }, { mode: 'fortime', rounds: 1, cap: 2100, ladder: 12 }])
    expect(clocks(THREE_AMRAPS)).toEqual([{ mode: 'amrap', cap: 360, sets: 1, rest: 0 }, { mode: 'amrap', cap: 240, sets: 2, rest: 120 }])
    expect(clocks(ON_OFF)).toEqual([{ mode: 'onoff', on: 25, off: 10, rounds: 3, cap: 0 }, { mode: 'sets', rounds: 5, rest: 90, cap: 720 }, { mode: 'onoff', on: 60, off: 30, rounds: 5, cap: 0 }])
    expect(clocks(CHIPPER)).toEqual([{ mode: 'amrap', cap: 360, sets: 1, rest: 0 }, { mode: 'every', every: 90, rounds: 4, cap: 1080 }, { mode: 'fortime', rounds: 1, cap: 480 }])
    expect(clocks(ROUNDS)).toEqual([{ mode: 'every', every: 30, rounds: 3, cap: 0 }, { mode: 'sets', rounds: 5, rest: 90, cap: 780 }, { mode: 'fortime', rounds: 4, cap: 900 }])
    expect(clocks(COMPLEX)).toEqual([{ mode: 'amrap', cap: 360, sets: 1, rest: 0 }, { mode: 'every', every: 120, rounds: 4, cap: 0 }, { mode: 'amrap', cap: 480, sets: 1, rest: 180 }])
  })
  it('comes to the length the box wrote', () => {
    expect(lengthOf(wod(THREE_AMRAPS).part)).toBe(34 * 60) // T.C. 36, the last rest included
    expect(lengthOf(readBoxText(CHIPPER).parts[1]!)).toBe(18 * 60)
  })
  it('reads six more days: their parts, their clocks and how long they take', () => {
    const of = (t: string) => readBoxText(t).parts.map(p => [p.kind, p.clock.mode, lengthOf(p) / 60])
    expect(of(SPRINT)).toEqual([['warm', 'amrap', 6], ['skill', 'every', 12], ['wod', 'fortime', 10]])
    expect(of(TWO_AMRAPS)).toEqual([['warm', 'amrap', 6], ['strength', 'sets', 13], ['wod', 'amrap', 18]])
    expect(of(THREE_RM)).toEqual([['warm', 'amrap', 7], ['strength', 'sets', 15], ['wod', 'every', 15]])
    expect(of(SYNCHRO)).toEqual([['warm', 'amrap', 5], ['wod', 'amrap', 35]]) // 36, the last rest included
    expect(of(INTERVALS)).toEqual([['warm', 'onoff', 5], ['skill', 'every', 11.25], ['wod', 'every', 16]])
    expect(of(WALL_CLIMB)).toEqual([['warm', 'every', 6], ['strength', 'every', 8.75], ['wod', 'amrap', 15]])
    for (const t of Object.values(SAMPLES2)) expect(readBoxText(t).parts.flatMap(p => p.unread)).toEqual([])
  })
  it('gives a rest its turn, and does not take it for a movement', () => {
    const blocks = [readBoxText(SPRINT).parts[1]!, readBoxText(INTERVALS).parts[2]!].map(p => p.blocks)
    expect(blocks.map(b => b.length)).toEqual([3, 4])
    expect(blocks.map(b => [b.at(-1)!.rest, b.at(-1)!.moves.length])).toEqual([[true, 0], [true, 0]])
  })
  it('reads the small print of a line', () => {
    const o = (t: string) => readMoves(t)[0]!.opts[0]
    expect(o('Max Devil Press ( 25/17,5 ) *')).toEqual({ name: 'Devil Press', max: true, w: [25, 17.5] })
    expect(o('35/30 ERG cals')).toEqual({ name: 'ERG', n: [35, 30], unit: 'cal' })
    expect(o('30/25-24 Echo cals')).toEqual({ name: 'Echo', n: [30, 25], unit: 'cal' })
    expect(o('20 Wall Balls 1:1 9/6')).toEqual({ name: 'Wall Balls', n: [20, 20], unit: 'reps', w: [9, 6] })
    expect(o('7,5m +7,5m Bearhug carry')).toMatchObject({ n: [15, 15], unit: 'm' })
    expect(readMoves('5 + 5 db hang clean + strict press').map(m => m.opts[0]!.n)).toEqual([[10, 10], [10, 10]])
  })
  it('reads common boards it has not seen', () => {
    const one = (t: string) => readBoxText(t).parts[0]!
    expect(one('21-15-9\nThrusters 42.5/30 kg\nPull ups').clock).toEqual({ mode: 'fortime', rounds: 3, cap: 0, scheme: [21, 15, 9] })
    expect(one('AMRAP 20\n5 pull ups\n10 push ups\n15 air squats').clock).toEqual({ mode: 'amrap', cap: 1200, sets: 1, rest: 0 })
    expect(one('E2MOM 10 min\n3 Power Clean @70').clock).toMatchObject({ mode: 'every', every: 120, rounds: 5 })
    expect(one('5 RFT\n400 m run\n15 OHS (43/30)').clock).toEqual({ mode: 'fortime', rounds: 5, cap: 0 })
    expect(one('EMOM 12\n1. 10 burpees\n2. 12 cal row\n3. Rest').clock).toMatchObject({ mode: 'every', every: 60 })
    expect(readBoxText('').parts).toEqual([])
    expect(readBoxText('Hoy cerramos a las 20:00').parts).toEqual([])
  })
  it('reads doses, weights, options and complexes', () => {
    expect(readMoves('700/600m Bikeerg')[0]!.opts[0]).toEqual({ name: 'Bikeerg', n: [700, 600], unit: 'm' })
    expect(readMoves('20 Hang DB Snatch ( 25/17,5 )')[0]!.opts[0]).toEqual({ name: 'Hang DB Snatch', n: [20, 20], unit: 'reps', w: [25, 17.5] })
    expect(readMoves('8-12 T2B / Low Bar T2B')[0]!.opts.map(o => o.range)).toEqual([[8, 12], [8, 12]])
    expect(readMoves('2 Deadlift + 2 Hang Power Clean + 1 Jerk').map(m => [m.opts[0]!.name, !!m.plus])).toEqual([['Deadlift', false], ['Hang Power Clean', true], ['Jerk', true]])
    expect(secondsOf('1:30')).toBe(90)
  })
  it('never answers with an exercise the catalogue does not have, nor guesses one', () => {
    for (const text of Object.values(SAMPLES)) for (const p of readBoxText(text).parts) for (const m of p.blocks.flatMap(b => b.moves)) for (const o of m.opts) {
      const hit = matchName(o.name)
      if (hit.id) expect(EXIDX).toHaveProperty(hit.id)
    }
    expect(matchName('Medball Ground To Overhead').id).toBeNull()
    expect(matchName('Burpee to target')).toMatchObject({ near: true })
    expect(matchName('Zorbing').id).toBeNull()
  })
})

describe('saving', () => {
  it('counts the 364 reps of the twelve days, and the point it was cut at', () => {
    const { p, day } = wod(DAYS12)
    expect(nameOf(day)).toBe('12 Days of Christmas MY BOX')
    expect(reps(buildBoxWorkout(S(), draft(DAYS12, { res: { [p]: { sec: 1900 } } }), save).workout)).toBe(364)
    // Two days whole (1, then 2-1) and four reps of the third (3 ring, 1 snatch)
    const cut = buildBoxWorkout(S(), draft(DAYS12, { res: { [p]: { done: false, scores: [{ rounds: 2, extra: 4 }] } } }), save).workout
    expect(reps(cut)).toBe(1 + 3 + 4)
    expect(reps(cut, '1530')).toBe(3)
  })
  it('logs a WOD for time as finished, as the screen has it, and nothing of one that was cut off with no score', () => {
    expect(buildBoxWorkout(S(), draft(DAYS12), save).workout.entries.length).toBeGreaterThan(8)
    const w = buildBoxWorkout(S(), draft(DAYS12, { res: { 1: { done: false } } }), save).workout
    expect(w.entries).toEqual([])
    expect((w as { box?: { text: string } }).box!.text).toBe(DAYS12.trim())
  })
  it('takes rounds and reps for each AMRAP, and typed reps for a max', () => {
    const { p } = wod(COMPLEX)
    const w = buildBoxWorkout(S(), draft(COMPLEX, { res: { [p]: { scores: [{ rounds: 3, extra: 12 }, { rounds: 2 }] } } }), save).workout
    expect(reps(w, '9612')).toBe(40) // 3 x 10, and 10 of the 12
    expect(reps(w, '3887')).toBe(20)
    const k = key(THREE_AMRAPS, /Wall Balls/)
    const v = buildBoxWorkout(S(), draft(THREE_AMRAPS, { edits: { [k]: { reps: '48 44' } } }), save).workout
    expect(v.entries.find(e => e.id === '2458')!.sets.map(s => [s.r, s.w])).toEqual([[48, 9], [44, 9]])
  })
  it('takes the second figure when that is theirs', () => {
    const k = key(THREE_AMRAPS, /Wall Balls/)
    expect(buildBoxWorkout(S(), draft(THREE_AMRAPS, { which: 1, edits: { [k]: { reps: '40' } } }), save).workout.entries.find(e => e.sets[0]!.r === 40)!.sets[0]!.w).toBe(6)
  })
  it('puts a weight a set on strength, and one bar on a complex', () => {
    const w = buildBoxWorkout(S(), draft(ROUNDS, { edits: { [key(ROUNDS, /Front Squat/)]: { kg: '60 65 70' } } }), save).workout
    expect(w.entries[0]!.sets.map(s => s.w)).toEqual([60, 65, 70, 70, 70])
    expect((w.entries[0] as { noProg?: boolean }).noProg).toBeUndefined()
    const c = buildBoxWorkout(S(), draft(COMPLEX, { edits: { [key(COMPLEX, /^2 Deadlift/)]: { kg: '70' } } }), save).workout
    expect(c.entries.map(e => [e.id, e.sets.length, e.sets[0]!.w])).toEqual([['0032', 4, 70], ['5704', 4, 70], ['1200', 4, 70]])
  })
  it('takes the sets of a 3RM from the weights, and fewer sets than the board says', () => {
    const k = key(THREE_RM, /3RM/)
    const w = buildBoxWorkout(S(), draft(THREE_RM, { edits: { [k]: { kg: '80 90 100' } }, res: { 2: { rounds: 0 } } }), save).workout
    expect(w.entries.map(e => [e.id, e.sets.map(s => `${s.w}x${s.r}`).join(' ')])).toEqual([['0043', '80x3 90x3 100x3']])
    const f = buildBoxWorkout(S(), draft(ROUNDS, { edits: { [key(ROUNDS, /Front Squat/)]: { kg: '60' } }, res: { 1: { rounds: 3 } } }), save).workout
    expect(f.entries[0]!.sets.length).toBe(3)
  })
  it('takes the reps of the advanced version when they are typed', () => {
    const k = key(SPRINT, /Ring Dips/)
    const w = buildBoxWorkout(S(), draft(SPRINT, { edits: { [k]: { id: '0558', reps: '15' } }, res: { 2: { sec: 500 } } }), save).workout
    expect(reps(w, '0558')).toBe(15)
  })
  it('leaves warm-ups and what was not done in the text only', () => {
    const { p } = wod(CHIPPER)
    const k = key(CHIPPER, /Hang DB Snatch/)
    const w = buildBoxWorkout(S(), draft(CHIPPER, { res: { [p]: { sec: 450 } }, edits: { [k]: { off: true } } }), save).workout
    expect(reps(w, '1160')).toBe(50) // both burpee lines, one exercise; the warm-up's five are not there
    expect(reps(w, '10044')).toBe(20)
    // 30 shuttle runs of 7,5 m
    expect(w.entries.filter(e => e.id === 'wod-shuttle-run').map(e => e.sets.map(s => s.m))).toEqual([[225]])
  })
  it('remembers the option and the exercise picked, and offers them next time', () => {
    const k = key(DAYS12, /BMU/), g = key(DAYS12, /Ground To Overhead/)
    const s = S()
    appendLoggedWorkout(s, buildBoxWorkout(s, draft(DAYS12, { which: 1, edits: { [k]: { opt: 2 }, [g]: { id: '9610' } } }), save))
    const mem = recall(s)
    expect(mem.which).toBe(1)
    const day = readBoxText(DAYS12)
    expect(linesOf(s, day.parts[1]!, 1, draft(DAYS12)).flat()[2]!).toMatchObject({ at: 2, id: '0677' })
    expect(linesOf(s, day.parts[0]!, 0, draft(DAYS12)).flat()[0]!.id).toBe('9610')
  })
  it('files once, and the text survives an edit and a sync', () => {
    const { p } = wod(ROUNDS)
    const s = S()
    const d = draft(ROUNDS, { res: { [p]: { sec: 700 } } })
    expect(appendLoggedWorkout(s, buildBoxWorkout(s, d, save)).added).toBe(true)
    expect(appendLoggedWorkout(s, buildBoxWorkout(s, d, save)).added).toBe(false)
    editCompletedSession(s, s.workouts![0])
    ;(s as unknown as { active: { entries: { sets: { r: number }[] }[] } }).active.entries[0]!.sets[0]!.r = 4
    saveWorkoutEdit(s)
    expect((s.workouts![0] as unknown as { box: { text: string } }).box.text).toBe(ROUNDS.trim())
    const other = S()
    const merged = (mergeStates as unknown as (a: unknown, b: unknown) => { workouts: { box?: object }[] })(s, other)
    expect(merged.workouts[0]!.box).toBeTruthy()
  })
  it('reads typed figures the way they are typed here', () => {
    expect(figures('62,5')).toEqual([62.5])
    expect(figures('60, 65, 70')).toEqual([60, 65, 70])
    expect(figures('60,65,70')).toEqual([60, 65, 70])
    expect(figures('60-65-70')).toEqual([60, 65, 70])
  })
})

it('a light box WOD does not lower a 1RM the athlete typed in; its strength work does count', () => {
  const today = todayISO()
  const athlete = { level: 'rx', marks: { clean: { w: 100, u: 'kg', d: '2026-01-01' } } }
  const mk = (noProg: boolean) => S({ workouts: [{ id: 'a', d: today, start: 1, entries: [{ id: '0648', target: { id: '0648' }, sets: [{ w: 50, r: 5, done: true }], ...(noProg ? { noProg } : {}) }], box: { text: 'x', parts: [], picks: {} } }] })
  const ref = (s: LogProfile) => refKg(loadCtx(s as never, athlete as never, { items: [], u: 'kg' } as never, 0, today), 'clean')
  expect(ref(mk(true))).toBe(100)
  expect(ref(mk(false))).toBeLessThan(65)
})

describe('the day that came back wrong from the phone', () => {
  const k = (re: RegExp) => key(HIGH_BOX, re)
  const full = () => draft(HIGH_BOX, { edits: { [k(/Touch and Go/)]: { kg: '100' }, [k(/T2B/)]: { reps: '12 10 9 8' }, [k(/HSPU/)]: { reps: '12 4' } } })
  it('takes the figure on a box for its height, and never for kilos', () => {
    const o = (t: string) => readMoves(t)[0]!.opts[0]!
    expect(o('12 High Box Jump Over ( 75/60 )')).toEqual({ name: 'High Box Jump Over', n: [12, 12], unit: 'reps', h: [75, 60] })
    expect(o('10 Burpee box jump over (24/20)').h).toEqual([24, 20])
    expect(o('20 Box step ups (60/50)').h).toEqual([60, 50])
    for (const t of ['10 DB Box Step Over (22,5/15)', '12 Box step ups (20/15)', '5 Box Squat (100/70)', '10 Box step up (40/30 kg)']) expect(o(t).w, t).toBeTruthy()
    const box = buildBoxWorkout(S(), full(), save).workout.entries.find(e => e.id === '3887')!
    expect(box.sets.map(s => [s.w, s.r])).toEqual([[0, 15], [0, 15], [0, 15], [0, 15]])
  })
  it('reads its clock past the full stop, and gives the session no name made of one', () => {
    const day = readBoxText(HIGH_BOX)
    expect(day.parts.map(p => p.clock)).toEqual([{ mode: 'amrap', cap: 300, sets: 1, rest: 0 }, { mode: 'every', every: 60, rounds: 5, cap: 0 }, { mode: 'onoff', on: 90, off: 30, rounds: 4, cap: 0 }])
    expect(lengthOf(day.parts[2]!)).toBe(16 * 60) // four of A and four of B, as the box counts it
    expect(nameOf(day)).toBeNull()
    expect(day.parts.flatMap(p => p.unread)).toEqual([])
    expect(matchName('D.U.').id).toBe('3885')
  })
  it('does not take a movement for another whose name it holds', () => {
    const want: Record<string, string> = {
      'Inverted Row': '0499', 'Calorie Row': '1161', 'Bench Press inclinado': '0047', 'Bench Press': '0025', 'Sumo Deadlift': '0117', 'Sumo Deadlift High Pull': '1199',
      'Stiff leg deadlift': '0032', 'One Leg Romanian Deadlift': '1756', 'Romanian Deadlift': '0085', 'Deadlift Rack Pull': '0074', 'Barbell Lunge': '0054', 'DB Lunges': '4295',
      'Alt. Medball Lunges': '1581', 'Walking Lunges': '1460', 'Jumping Lunges': '3582', 'Chin Ups': '1326', 'Pull-ups': '0652', 'Weighted Pull-ups': '0841', 'Ring Pull-ups': '5522',
      'Single Unders': '2612', 'Double Unders': '3885', 'Tire Flips': '2459', 'Lateral Bounds': '3095', 'GHD Sit-ups': '10639', 'GHD Hip Extensions': '4762', 'Run Backwards': '4258', Run: '0685',
      'Squat Clean': '5287', 'Power Clean': '0648', 'Hang Squat Clean': '1520', 'DB Squat Clean': '0295', 'Alt Kettlebell Pull through': '7229', 'Hand Release Push Up': '3947', 'Push Up': '0662', 'Broad Jump': '1600', 'High Box Jump Over': '3887',
    }
    expect(Object.fromEntries(Object.keys(want).map(n => [n, matchName(n).id]))).toEqual(want)
    expect(matchName('Swim')).toMatchObject({ near: true })
  })
  it('says what is blank before saving, and nothing when it is all there', () => {
    const ask = (d: Draft) => { const { parts } = readBoxText(HIGH_BOX); return missingIn(parts, parts.map((p, i) => linesOf(S(), p, i, d)), d.res) }
    expect(ask(draft(HIGH_BOX))).toEqual({ none: [], reps: ['T2B', 'HSPU'], kg: ['Touch and Go Deadlift'], result: [] })
    expect(ask(full())).toEqual({ none: [], reps: [], kg: [], result: [] })
    const { parts } = readBoxText(DAYS12)
    expect(missingIn(parts, parts.map((p, i) => linesOf(S(), p, i, draft(DAYS12))), {}).result).toEqual([1])
  })
  it('copies as text with the parts apart, and no kilos on a rope', () => {
    const w = buildBoxWorkout(S(), full(), save).workout
    const text = workoutText(w, { unit: 'kg', nameOf: (e: { id: string }) => e.id, heads: boxHeads(w) } as never)
    expect(text).toContain('Strength · Every 1:00 · 5 rounds\n4 Touch and Go Deadlift\n2 Wall Climb\n\n0032')
    expect(text).toContain('WOD · 1:30 work, 0:30 rest · 4 rounds\nA) 40 DU + Max T2B\nB) 15 High Box Jump Over (75 cm) + Max HSPU\n\n3885\n40, 40, 40, 40')
  })
  it('shows strength apart from the WOD, with every exercise once', () => {
    const w = buildBoxWorkout(S(), full(), save).workout
    const ids = (x: typeof w) => shownParts(x)!.map(p => [p.kind, p.items.map(i => x.entries[i]!.id)])
    expect(ids(w)).toEqual([['strength', ['0032', '5234']], ['wod', ['3885', '3891', '3887', '5151']]])
    // One saved by the version before has no lines: its text is read again.
    const old = JSON.parse(JSON.stringify(w)); for (const p of old.box.parts) delete p.lines
    expect(ids(old)).toEqual(ids(w))
    old.entries = old.entries.filter((e: { id: string }) => e.id !== '3891')
    expect(shownParts(old)![1]!.blank).toEqual(['T2B'])
    // An exercise added by hand afterwards stays with the ones before it.
    old.entries.push({ id: '0025', sets: [] })
    expect(shownParts(old)!.flatMap(p => p.items).sort()).toEqual([0, 1, 2, 3, 4, 5])
  })
})

describe('the note kept until it is saved', () => {
  beforeEach(() => localStorage.clear())
  it('comes back, and goes when emptied', () => {
    keepDraft(draft('AMRAP 10', { which: 1 }))
    expect(loadDraft()).toMatchObject({ text: 'AMRAP 10', which: 1 })
    keepDraft(null)
    expect(loadDraft()).toBeNull()
  })
})
