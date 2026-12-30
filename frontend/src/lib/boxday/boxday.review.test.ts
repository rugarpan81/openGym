// Wrong figures found going over v1.4.7009, each with what must stay as it was. The sessions are invented.
import { describe, it, expect } from 'vitest'
import { missingIn } from './detail.ts'
import { matchName } from './names.ts'
import { readBoxText } from './read.ts'
import { buildBoxWorkout, emptyDraft, linesOf } from './save.ts'
import type { Draft, Result } from './save.ts'
import type { LogProfile } from '../log-workout.ts'

const S = { unit: 'kg', workouts: [], routines: [], customEx: [], exWeights: {} } as unknown as LogProfile
const draft = (text: string, res: Record<number, Result> = {}): Draft => ({ ...emptyDraft(), text, res })
const DONE = { 0: { done: true, sec: 300 } }
const part = (text: string) => readBoxText(text).parts[0]!
/** What the history gets: { id: ["43x21", ...] }. */
const sets = (text: string, res?: Record<number, Result>) => Object.fromEntries(buildBoxWorkout(S, draft(text, res), { name: 'Box', d: '2026-01-10', min: 60 }).workout.entries.map(e => [e.id, e.sets.map(s => (s.m ? `${s.m} m` : `${s.w}x${s.r}`))]))
const missing = (text: string, res: Record<number, Result> = {}) => { const { parts } = readBoxText(text); return missingIn(parts, parts.map((p, i) => linesOf(S, p, i, draft(text, res))), res) }

describe('a figure on a line of its own', () => {
  it('is how high the box is, under a box jump', () => {
    const t = 'WOD: 3 rounds for time\n10 Box Jump Over\n(75/60)\n10 Burpees'
    expect(part(t).blocks[0]!.moves[0]!.opts[0]).toEqual({ name: 'Box Jump Over', n: [10, 10], unit: 'reps', h: [75, 60] })
    expect(sets(t, DONE)['3887']).toEqual(['0x10', '0x10', '0x10'])
  })
  it('is still kilos under a barbell, and when it says so', () => {
    expect(sets('WOD: 3 rounds for time\n10 Thrusters\n(75/60)', DONE)['3305']).toEqual(['75x10', '75x10', '75x10'])
    expect(part('WOD: 3 rounds for time\n10 DB Box Step Over\n(22,5/15)').blocks[0]!.moves[0]!.opts[0]!.w).toEqual([22.5, 15])
    expect(part('WOD: 3 rounds for time\n10 Box Step Up\n(40/30 kg)').blocks[0]!.moves[0]!.opts[0]!.w).toEqual([40, 30])
  })
})

describe('reps round by round on every line', () => {
  it('are the rounds, when the text gives no other', () => {
    const t = 'WOD: For time\n21-15-9 Thrusters (43/30)\n21-15-9 Pull ups'
    expect(part(t).clock).toEqual({ mode: 'fortime', rounds: 3, cap: 0 })
    expect(part(t).mixed).toBeUndefined()
    expect(sets(t, DONE)).toEqual({ 3305: ['43x21', '43x15', '43x9'], '0652': ['0x21', '0x15', '0x9'] })
    // Cut off a round and five reps in.
    expect(sets(t, { 0: { done: false, scores: [{ rounds: 1, extra: 5 }] } })).toEqual({ 3305: ['43x21', '43x5'], '0652': ['0x21'] })
    // What is done once is not a round.
    expect(part('WOD: For time\nBuy in: 400 m run\nThen\n21-15-9 Thrusters').mixed).toBeUndefined()
  })
  it('stay as they were in strength', () => {
    const five = ['0x5', '0x5', '0x5']
    expect(part('Strength:\n5-5-5 Back Squat').clock).toEqual({ mode: 'list' })
    expect(sets('Strength:\n5-5-5 Back Squat')).toEqual({ '0043': five })
    expect(part('Strength: every 2´\n5-5-5 Back Squat').clock).toEqual({ mode: 'every', every: 120, rounds: 3, cap: 0 })
    expect(part('Strength:\n5-5-5 Back Squat\n10 Push ups').mixed).toBeUndefined()
  })
  it('make up no rounds for the lines that do not say, and ask for a look', () => {
    const t = 'WOD: For time\n21-15-9 Thrusters (43/30)\n10 Pull ups\n400 m run'
    expect(part(t)).toMatchObject({ mixed: true, clock: { mode: 'fortime', rounds: 1, cap: 0 } })
    // Every figure that is written, once.
    expect(sets(t, DONE)).toEqual({ 3305: ['43x21', '43x15', '43x9'], '0652': ['0x10'], '0685': ['400 m'] })
    expect(part('WOD: For time\n21-15-9 Thrusters\n400 m run').mixed).toBe(true)
    expect(part('WOD:\n21-15-9 Thrusters\n400 m run').mixed).toBe(true)
    expect(part('WOD: For time\n21-15-9 Thrusters\n10-8-6-4 Pull ups').mixed).toBe(true)
  })
  it('need no look once the rounds are written', () => {
    const t = 'WOD: 3 rounds for time\n21-15-9 Thrusters (43/30)\n10 Pull ups\n400 m run'
    expect(part(t).mixed).toBeUndefined()
    expect(sets(t, DONE)).toEqual({ 3305: ['43x21', '43x15', '43x9'], '0652': ['0x10', '0x10', '0x10'], '0685': ['400 m', '400 m', '400 m'] })
  })
})

describe('AMRAPs with a letter', () => {
  const T = 'WOD:\nAMRAP A 5´\n10 Burpees\n5 Pull ups\nAMRAP B 5´\n10 Air squat\n5 Push ups'
  it('are AMRAPs, each with its score', () => {
    expect(part(T)).toMatchObject({ clock: { mode: 'amrap', cap: 300, sets: 1, rest: 0 }, unread: [] })
    expect(part(T).blocks.map(b => b.label)).toEqual(['A', 'B'])
    expect(sets(T, { 0: { scores: [{ rounds: 3 }] } })).toEqual({ 1160: ['0x10', '0x10', '0x10'], '0652': ['0x5', '0x5', '0x5'] })
    expect(part(T.replace('WOD:\n', '')).blocks.map(b => b.label)).toEqual(['A', 'B'])
    expect(part(T.replace('A 5´', 'A (5´)')).clock).toMatchObject({ mode: 'amrap', cap: 300 })
  })
  it('without a time are not a ladder either', () => {
    expect(part(T.replace(/ 5´/g, '')).clock).toEqual({ mode: 'amrap', cap: 0, sets: 1, rest: 0 })
  })
  it('keep the clock of the part, and a movement in seconds is still one', () => {
    expect(part('WOD: 2 rounds (4´ ON x 2´ OFF)\nAMRAP A\n10 Burpees\nAMRAP B\n10 Air squat').clock).toEqual({ mode: 'amrap', cap: 240, sets: 2, rest: 120 })
    expect(part('WOD: 4 x AMRAP 5´\nAMRAP A\n10 Burpees\nAMRAP B\n10 Air squat').clock).toMatchObject({ mode: 'amrap', cap: 300, sets: 2 })
    expect(part('WOD: AMRAP 8´\nAMRAP A 30″ plank\n10 Burpees').blocks[0]!.moves).toHaveLength(2)
  })
  it('leave the real ladders as they were', () => {
    for (const head of ['WOD: 12 days of Christmas', 'WOD: Ladder', 'WOD: Escalera T.C. 20´']) {
      const t = head + '\n1. Wall Climb\n2. Thrusters\n3. Burpees'
      expect(part(t).clock, head).toMatchObject({ mode: 'fortime', rounds: 1, ladder: 3 })
      expect(sets(t, DONE)['1160'], head).toEqual(['0x3'])
      expect(sets(t, DONE)['3305'], head).toEqual(['0x2', '0x2'])
    }
  })
})

describe('what is blank before saving', () => {
  const T = 'WOD: AMRAP 5´\nA) 10 Burpees\n5 Pull ups\nB) 10 Air squat\n5 Push ups'
  it('says so when only one of the AMRAPs has its score', () => {
    expect(missing(T, { 0: { scores: [{ rounds: 3 }] } }).result).toEqual([0])
    expect(missing(T, { 0: { scores: [{}, { rounds: 3 }] } }).result).toEqual([0])
    expect(missing(T).result).toEqual([0])
    // Twice through one AMRAP: each time has its own.
    expect(missing('WOD: 2 x AMRAP 5´\n10 Burpees', { 0: { scores: [{ rounds: 3 }] } }).result).toEqual([0])
  })
  it('says nothing when all have it, none done at all included', () => {
    expect(missing(T, { 0: { scores: [{ rounds: 3 }, { rounds: 2, extra: 4 }] } }).result).toEqual([])
    expect(missing(T, { 0: { scores: [{ rounds: 3 }, { rounds: 0 }] } }).result).toEqual([])
    // Scored by its "max", which is asked as reps.
    expect(missing('WOD: AMRAP 5´\nA) 10 Burpees\nB) 10 Air squat\nMax Push ups', { 0: { scores: [{ rounds: 3 }] } })).toMatchObject({ reps: ['Push ups'], result: [] })
  })
  it('asks for the kilos of a plate, and not of a burpee', () => {
    expect(missing('WOD: 3 rounds for time\n15 Plate Ground To Overhead\n10 Burpees', DONE).kg).toEqual(['Plate Ground To Overhead'])
    expect(missing('WOD: 3 rounds for time\n15 Plate Ground To Overhead (15/10)\n10 Burpees', DONE).kg).toEqual([])
  })
})

it('a jumping chest to bar is not a chest to bar', () => {
  for (const n of ['Jumping C2B', 'Jumping Chest to Bar', 'Jump C2B', 'C2B jumping']) expect(matchName(n), n).toEqual({ id: '1198', near: true })
  for (const n of ['C2B', 'Chest to Bar Pull ups', 'Strict C2B']) expect(matchName(n), n).toEqual({ id: 'wod-chest-to-bar' })
  expect(matchName('Jumping pull ups')).toEqual({ id: '1198' })
})

describe('"*Advanced: …" under the list', () => {
  const T = 'WOD: 2 x AMRAP 8´ - Rest 3´ btw amrap\nA) 10 Goblet Squat (24/16)\n10 Push-Ups *\nB) 10 Burpees\n5 Pull ups\n\n*Advanced: HSPU'
  const line = (text: string, name: RegExp) => part(text).blocks.flatMap(b => b.moves).find(m => name.test(m.raw))!
  it('is another way to do the line with the asterisk', () => {
    const m = line(T, /push/i)
    expect(m.opts).toEqual([{ name: 'Push-Ups', n: [10, 10], unit: 'reps' }, { name: 'HSPU', n: [10, 10], unit: 'reps' }])
    expect(m.notes).toEqual(['Advanced: HSPU'])
    expect(part(T).notes).toEqual([])
    expect(part(T).blocks.flatMap(b => b.moves).filter(x => x.opts.length > 1)).toEqual([m])
    expect(part(T).clock).toEqual({ mode: 'amrap', cap: 480, sets: 1, rest: 180 })
  })
  it('goes to the history as what was chosen', () => {
    const d = draft(T, { 0: { scores: [{ rounds: 2 }, { rounds: 1 }] } })
    const l = linesOf(S, part(T), 0, d).flat().find(x => /push/i.test(x.move.raw))!
    d.edits[l.key] = { opt: 1 }
    const ids = buildBoxWorkout(S, d, { name: 'Box', d: '2026-01-10', min: 60 }).workout.entries.map(e => e.id)
    expect(ids).toContain(matchName('HSPU').id)
    expect(ids).not.toContain('0662')
  })
  it('keeps the figure it brings, and tells one asterisk from two', () => {
    const t = 'WOD: 3 rounds for time\n2 Rope climb *\n4 Pull ups**\n*Advanced: 1 legless\n** Avanzado: 3 RMU / BMU'
    expect(line(t, /rope/i).opts.map(o => [o.name, o.n?.[0]])).toEqual([['Rope climb', 2], ['legless', 1]])
    expect(line(t, /pull/i).opts.map(o => [o.name, o.n?.[0]])).toEqual([['Pull ups', 4], ['RMU', 3], ['BMU', 3]])
  })
  it('stays a note when it is not clear', () => {
    const note = (t: string) => { const p = part('WOD: 3 rounds for time\n' + t); return [p.notes.length, Math.max(...p.blocks.flatMap(b => b.moves).map(m => m.opts.length))] }
    // Another weight, two lines it could be, none, no movement, and one of a complex.
    for (const t of ['10 Front squat (60/40)*\n*Advanced: 80/55 kg', '10 Push ups *\n5 Pull ups *\n*Advanced: HSPU', '10 Push ups\n*Advanced: HSPU', '10 Push ups *\n*Advanced: complex if possible', '5 T2B + 3 Pull ups *\n*Advanced: BMU', '10 Push ups *\n*Between sets: 5 burpees']) expect(note(t), t).toEqual([1, 1])
  })
})
