// The ways a board is written that two years of one box's sessions turned up. Each line here is a
// made-up one with the same shape.
import { describe, it, expect } from 'vitest'
import { lengthOf, readBoxText, readMoves } from './read.ts'
import type { Opt } from './read.ts'
import { matchName } from './names.ts'
import { buildBoxWorkout, emptyDraft } from './save.ts'
import type { LogProfile } from '../log-workout.ts'

const S = { unit: 'kg', workouts: [], routines: [], customEx: [], exWeights: {} } as unknown as LogProfile
const last = (text: string) => readBoxText(text).parts.at(-1)!
const names = (text: string): string[] => last(text).blocks.flatMap(b => b.moves.map(m => m.opts[0]!.name))
const opt = (line: string): Opt => readMoves(line)[0]!.opts[0]!
const setsOf = (text: string, id: string): (number | null | undefined)[] => buildBoxWorkout(S, { ...emptyDraft(), text, res: { 0: { done: true } } }, { name: 'x', d: '2026-01-10', min: 60 }).workout.entries.filter(e => e.id === id).flatMap(e => e.sets.map(s => s.r))

describe('figures', () => {
  it('reads a rope written with dots as a rope, not as seconds', () => {
    const [m] = last('WOD: 3 rounds\n60 D.U. / 120 S.U.').blocks[0]!.moves
    expect(m!.opts.map(o => [o.name, o.n, o.unit])).toEqual([['DU', [60, 60], 'reps'], ['SU', [120, 120], 'reps']])
    expect(m!.opts.map(o => matchName(o.name).id)).toEqual(['3885', '2612'])
  })
  it('reads the weight of each of two, never a piece of it', () => {
    expect(opt('10 Dual DB push press 2x22,5/15kg')).toMatchObject({ name: 'Dual DB push press', w: [22.5, 15] })
    expect(opt('10 Dual KB deadlift 2x24kg').w).toEqual([24, 24])
    expect(opt('1 Front squat @95-105')).toMatchObject({ name: 'Front squat', w: [95, 95] })
    expect(last('WOD: 3 rounds for time\n10 Hang DB clean\n22,5/15kg').blocks[0]!.moves[0]!.opts[0]!.w).toEqual([22.5, 15])
    expect(opt('20 Step up 60/50cm')).toMatchObject({ name: 'Step up', h: [60, 50] })
  })
  it('keeps percentages, "AHAP" and what is for the advanced as remarks', () => {
    expect(readMoves('4 Front Squat @83%')[0]).toMatchObject({ opts: [{ name: 'Front Squat' }], notes: ['83%'] })
    expect(readMoves('8 DB row AHAP')[0]).toMatchObject({ opts: [{ name: 'DB row' }], notes: ['AHAP'] })
    expect(readMoves('10 Ring row *advanced: 5 BMU')[0]).toMatchObject({ opts: [{ name: 'Ring row' }], notes: ['advanced: 5 BMU'] })
  })
  it('takes one machine or the other, in calories', () => {
    const [m] = last('WOD: AMRAP 10\n18/15 Cal erg - 15/12 cal echo').blocks[0]!.moves
    expect(m!.opts.map(o => [o.name, o.unit, o.n])).toEqual([['erg', 'cal', [18, 15]], ['echo', 'cal', [15, 12]]])
    expect(opt('20/15 Bikerg').unit).toBe('cal')
    // A dash at the start of the next line is a bullet
    expect(names('WOD: 1´ ON / 1´ OFF\n-50/40 cal erg\n-50 burpees')).toEqual(['erg', 'burpees'])
  })
  it('makes "DB/KB carry" one movement with two ways of doing it', () => {
    expect(readMoves('10 m. DB/KB Farmer carry')[0]!.opts.map(o => [o.name, o.n![0], o.unit])).toEqual([['DB Farmer carry', 10, 'm'], ['KB Farmer carry', 10, 'm']])
  })
})

describe('clocks and parts', () => {
  it('knows the words beside a clock from a movement', () => {
    expect(last('Metcon\n2x AMRAP 7´ / Rest 3´ BTA\nA)\n3 Wall Climbs\nB)\n20 Box jump').clock).toEqual({ mode: 'amrap', cap: 420, sets: 1, rest: 180 })
    expect(last('CONDITIONING - FOR TIME CAP 14MIN\n10 Burpees').clock).toMatchObject({ mode: 'fortime', cap: 840 })
    expect(last('Strenght : EMOM 9´\n1´) 5 Deadlift\n2´) 10 Ring Rows\n3´) Rest')).toMatchObject({ kind: 'strength', clock: { every: 60, rounds: 3 } })
    expect(last('WOD: AMARP 7´\n10 Burpees').clock.mode).toBe('amrap')
  })
  it('gives a turn that lasts several minutes all of them', () => {
    const p = last('WOD: EMOM 10´\n1´) 10 Burpees\n2´) 10 Box jump\n3´ - 4´ - 5´) 600 m Run')
    expect(p.clock).toMatchObject({ every: 60, rounds: 2 })
    expect(lengthOf(p)).toBe(600)
  })
  it('splits a running clock at each stretch, and a second clock into its own part', () => {
    const p = last('Partner WOD:\n0 - 8´ Max cal Row\n( 8´ - 10´ Rest )\n10´ - 20´ AMRAP :\n10 DB snatch (22,5/15)\n10 Pull up')
    expect(p.clock).toMatchObject({ mode: 'fortime', cap: 1200 })
    expect(p.blocks.map(b => b.moves.length)).toEqual([1, 2])
    expect(readBoxText('WOD\nEVERY 3´ x 4 ROUNDS\n5 Back squat\nAMRAP 12´\n10 Burpees').parts.map(x => x.clock.mode)).toEqual(['every', 'amrap'])
  })
  it('names the movement by the title when only figures follow', () => {
    const p = last('STRENGTH: BACK SQUAT - EVERY 1:30\n5-5-3-3-1-1 (RIR1-2)')
    expect(p.blocks[0]!.moves[0]!.opts[0]).toMatchObject({ seq: [5, 5, 3, 3, 1, 1] })
    expect(lengthOf(p)).toBe(9 * 60)
    expect(setsOf('STRENGTH: BACK SQUAT - EVERY 1:30\n5-5-3-3-1-1 (RIR1-2)', '0043')).toEqual([5, 5, 3, 3, 1, 1])
  })
  it('keeps a cash-in on its line when the rounds are already said', () => {
    const once = (text: string) => readBoxText(text).parts[0]!.blocks[0]!.moves.map(m => !!m.once)
    expect(once('WOD: 3 rounds for time\nCash in: 400 m Run\n10 Burpees\n12 Pull ups')).toEqual([true, false, false])
    expect(once('WOD: 3 rounds for time\nCash in: 400 m Run\n10 Burpees\nThen:\n12 Pull ups')).toEqual([true, true, false])
  })
  it('counts a buy-in once, not in every round', () => {
    const text = 'WOD: 4 rounds for time\nBuy in: 50 Burpees\nThen:\n10 Pull ups'
    expect(setsOf(text, '1160')).toEqual([50])
    expect(setsOf(text, '0652')).toEqual([10, 10, 10, 10])
  })
  it('gives the other side its own line', () => {
    expect(names('WARM UP: 30" ON / 10" OFF x 2 rounds\nHalf kneeling stretch right\nLeft')).toEqual(['Half kneeling stretch right', 'Half kneeling stretch left'])
  })
})

describe('names', () => {
  it('leaves without an exercise what only sounds like one', () => {
    for (const n of ['Kip swings', 'Seated banded vertical row', 'Shoulder extension in squat', 'Wrist mobility in palmar flexion', 'T scapular activation', 'advanced', 'kipping']) expect(matchName(n).id, n).toBeNull()
  })
  it('asks which machine it was', () => {
    for (const n of ['Machine', 'Cal Erg', 'cal machine', 'Erg Machine']) expect(matchName(n), n).toEqual({ id: null, others: ['1161', '2142', '2138', '3893'] })
  })
  it('knows what a box calls them', () => {
    for (const [n, id] of [['SHTOH', '1200'], ['OH squat', '0069'], ['Dual DB renegade row', '2980'], ['KB Turkish Get Up', '0551'], ['Knees to chest', '9819'], ['Banded pull apart', '4568'], ['Dual KB overhead walking lunges', '5071'], ['Down & up', '1160'], ['Deadlift high pull', '1199']] as const) expect(matchName(n).id, n).toBe(id)
  })
})
