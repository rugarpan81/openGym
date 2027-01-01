// Runs, rows and carries of a board, in metres: read however they are written, and filed as metres.
import { expect, it } from 'vitest'
import { matchName } from './names.ts'
import { readBoxText, readMoves } from './read.ts'
import { buildBoxWorkout, emptyDraft, linesOf } from './save.ts'
import { setLabel } from '../history.ts'
import { exerciseHistory } from '../exercise-history.js'
import { CATALOGUE, searchScore } from '../exercises.ts'
import type { Draft } from './save.ts'
import type { LogProfile } from '../log-workout.ts'

const S = (): LogProfile => ({ unit: 'kg', workouts: [], routines: [], customEx: [] } as unknown as LogProfile)
const one = (text: string) => { const o = readMoves(text)[0]?.opts[0]; return o ? [matchName(o.name).id, o.n?.[0], o.unit] : null }
const file = (text: string, d: Partial<Draft>) => buildBoxWorkout(S(), { ...emptyDraft(), text, ...d }, { name: 'WOD', d: '2026-12-20', min: 30 }).workout
const EXDB_BY_SCORE = (q: string) => [...CATALOGUE].sort((a, b) => searchScore(b, q) - searchScore(a, q))[0]!.id
const got = (w: ReturnType<typeof file>) => w.entries.map(e => [e.id, e.sets.map(s => setLabel(e.id, s, e.target as never)).join(' ')])

it('reads a run however a board writes it', () => {
  for (const x of ['400 m run', '400m Run', 'Run 400 m', 'Run 400m', 'Run: 400 m', '400 metros carrera', '400 metres run', '400 mts. run', 'Carrera 400 m', 'Correr 400 metros', '400 m trote', '400 m jog', '400 m', '400m', '400/300 m run', 'Run 400/300 m']) expect(one(x), x).toEqual(['0685', 400, 'm'])
  for (const [x, m] of [['1 km run', 1000], ['Run 1,5 km', 1500], ['1 mile run', 1609], ['1 milla', 1609], ['5k run', 5000], ['5 km', 5000], ['4x400m', 1600]] as const) expect(one(x), x).toEqual(['0685', m, 'm'])
  expect(readMoves('400 m + 10 Burpees').map(m => m.opts[0]!.name)).toEqual(['Run', 'Burpees'])
})
it('knows a shuttle run from a run, and a bar muscle-up however it is written', () => {
  for (const [x, m] of [['Shuttle run 10 x 10 m', 100], ['30 Shuttle Run 7,5m', 225], ['16 X 7,5 M Shuttle Run', 120]] as const) expect(one(x), x).toEqual(['wod-shuttle-run', m, 'm'])
  for (const x of ['5 BMU', '5 bmus', '5 B.M.U.', '5 Bar Muscle Up', '5 Bar Muscle-Ups', '5 Bar MU', '5 Burpee BMU']) expect(one(x), x).toEqual(['0558', 5, 'reps'])
  for (const x of ['5 RMU', '5 Ring MU', '5 Ring Muscle Ups']) expect(one(x), x).toEqual(['0631', 5, 'reps'])
  for (const q of ['BMU', 'bar muscle up']) expect(EXDB_BY_SCORE(q), q).toBe('0558')
})
it('files one dumbbell half with each hand, and keeps the reps of the board', () => {
  const [e] = file('WOD For Time\n2 rounds:\n11 One Dumbbell Hang Clean and Jerk (25/15)', {}).entries
  expect(e).toMatchObject({ id: 'wod-one-db-hang-cj', target: { side: true } })
  expect(e!.sets.map(s => [s.w, s.r, s.done, (s.sides as never as Record<string, { r: number }>).L!.r, (s.sides as never as Record<string, { r: number }>).R!.r])).toEqual([[25, 11, true, 6, 5], [25, 11, true, 5, 6]])
  expect(file('WOD For Time\n2 rounds:\n10 DB Hang Clean and Jerk (25/15)', {}).entries[0]!.sets[0]!.sides).toBeUndefined()
})
it('files calories, seconds, and the work of a clock that says no figure', () => {
  expect(got(file('WOD: AMRAP 12\n15/12 Cal Row\n10 Burpees\n20 cal Ski', { res: { 0: { scores: [{ rounds: 2, extra: 5 }] } } }))).toEqual([['1161', '15 cal 15 cal 5 cal'], ['1160', '10 10'], ['2142', '20 cal 20 cal']])
  expect(exerciseHistory({ ...S(), workouts: [file('WOD: 2 rounds for time\n15 Cal Row', {})] } as never, '1161')).toMatchObject({ metric: 'cal', best: 30 })
  expect(got(file('Skill: 3 rounds 40″ on 20″ off\nA) Hollow rocks\nB) 8 Pull ups', {}))).toEqual([['5649', '0:40 0:40 0:40'], ['0652', '8 8 8']])
  expect(got(file('WOD: 2 rounds for time\n30″ Hollow rocks', {}))).toEqual([['5649', '0:30 0:30']])
  expect(got(file('WOD: EMOM 4´\nOdd: 10 Push ups\nEven: 12/10 cal row', {}))).toEqual([['0662', '10 10'], ['1161', '12 cal 12 cal']])
})
it('leaves what is not a run as it was', () => {
  expect(readMoves('7,5m + 7,5m Bearhug carry')[0]!.opts[0]).toMatchObject({ n: [15, 15], unit: 'm' })
  expect(one('500 m Row')).toEqual(['1161', 500, 'm'])
  expect(one('10 KB Swings (24k)')![1]).toBe(10)
  expect(one('Max m row')).toEqual(['1161', undefined, 'm'])
})
it('files the metres of every round, with no time made up', () => {
  const text = 'WOD: 3 rounds for time\nRun 400 m\n10 Burpees\n20 m Farmer carry (24/16)'
  const p = readBoxText(text).parts.length - 1
  const w = file(text, { res: { [p]: { sec: 700 } } })
  expect(got(w)).toEqual([['0685', '400 m 400 m 400 m'], ['1160', '10 10 10'], [matchName('Farmer carry', 24).id, '20 m · 24 20 m · 24 20 m · 24']])
  expect(w.entries[0]!.sets[0]).toEqual({ m: 400, w: 0, done: true })
  expect(got(file(text, { res: { [p]: { done: false } } }))).toEqual([])
  expect(got(file('WOD: For time\n4 x 400 m run', { res: { 0: { done: true } } }))).toEqual([['0685', '400 m 400 m 400 m 400 m']])
})
it('counts the run before the reps of the round left halfway, and not the one after', () => {
  const run = (extra: number) => got(file('WOD: AMRAP 12\n200 m run\n10 Burpees\n500 m row\n5 Pull ups', { res: { 0: { scores: [{ rounds: 1, extra }] } } })).map(x => x.join(' '))
  expect(run(0)).toEqual(['0685 200 m', '1160 10', '1161 500 m', '0652 5'])
  expect(run(4)).toEqual(['0685 200 m 200 m', '1160 10 4', '1161 500 m', '0652 5'])
  expect(run(12)).toEqual(['0685 200 m 200 m', '1160 10 10', '1161 500 m 500 m', '0652 5 2'])
})
it('takes the metres that were typed', () => {
  const text = 'WOD: For time\nMax m row', part = readBoxText(text).parts[0]!
  const key = linesOf(S(), part, 0, { ...emptyDraft(), text })[0]![0]!.key
  expect(got(file(text, { edits: { [key]: { reps: '2500' } }, res: { 0: { done: true } } }))).toEqual([['1161', '2.5 km']])
})
