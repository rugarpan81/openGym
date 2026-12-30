// Runs, rows and carries of a board, in metres: read however they are written, and filed as metres.
import { expect, it } from 'vitest'
import { matchName } from './names.ts'
import { readBoxText, readMoves } from './read.ts'
import { buildBoxWorkout, emptyDraft, linesOf } from './save.ts'
import { setLabel } from '../history.ts'
import type { Draft } from './save.ts'
import type { LogProfile } from '../log-workout.ts'

const S = (): LogProfile => ({ unit: 'kg', workouts: [], routines: [], customEx: [] } as unknown as LogProfile)
const one = (text: string) => { const o = readMoves(text)[0]?.opts[0]; return o ? [matchName(o.name).id, o.n?.[0], o.unit] : null }
const file = (text: string, d: Partial<Draft>) => buildBoxWorkout(S(), { ...emptyDraft(), text, ...d }, { name: 'WOD', d: '2026-12-20', min: 30 }).workout
const got = (w: ReturnType<typeof file>) => w.entries.map(e => [e.id, e.sets.map(s => setLabel(e.id, s, e.target as never)).join(' ')])

it('reads a run however a board writes it', () => {
  for (const x of ['400 m run', '400m Run', 'Run 400 m', 'Run 400m', 'Run: 400 m', '400 metros carrera', '400 metres run', '400 mts. run', 'Carrera 400 m', 'Correr 400 metros', '400 m trote', '400 m jog', '400 m', '400m', '400/300 m run', 'Run 400/300 m']) expect(one(x), x).toEqual(['0685', 400, 'm'])
  for (const [x, m] of [['1 km run', 1000], ['Run 1,5 km', 1500], ['1 mile run', 1609], ['1 milla', 1609], ['5k run', 5000], ['5 km', 5000], ['4x400m', 1600], ['Shuttle run 10 x 10 m', 100]] as const) expect(one(x), x).toEqual(['0685', m, 'm'])
  expect(readMoves('400 m + 10 Burpees').map(m => m.opts[0]!.name)).toEqual(['Run', 'Burpees'])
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
  expect(got(file(text, {}))).toEqual([])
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
