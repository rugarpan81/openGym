// A WOD for two: the machine to choose, a weight for each tool, and what was theirs of the work.
import { expect, it } from 'vitest'
import { matchName } from './names.ts'
import { readBoxText } from './read.ts'
import { buildBoxWorkout, emptyDraft, linesOf } from './save.ts'
import { setLabel } from '../history.ts'
import type { Draft } from './save.ts'
import type { LogProfile } from '../log-workout.ts'

const S = (): LogProfile => ({ unit: 'kg', workouts: [], routines: [], customEx: [] } as unknown as LogProfile)
const TEXT = `WOD:  For Time  ( T.C. 25´ )

Cash In : 1000/800 m Row - Ski   ( X2 Bikeerg )

Then 3 Rounds ;

21 Synchro Wall Ball   (1:1)
10 Synchro Clean and Jerk - Barra/DB
( 50/35 )  (22,5/15 )
12 Synchro Burpees

Cash Out : 1000/800 m row - ski  ( X2 Bikeerg )`
const lines = (d: Partial<Draft> = {}) => linesOf(S(), readBoxText(TEXT).parts[0]!, 0, { ...emptyDraft(), text: TEXT, ...d })[0]!
const file = (text: string, d: Partial<Draft>) => Object.fromEntries(buildBoxWorkout(S(), { ...emptyDraft(), text, ...d }, { name: 'WOD', d: '2026-12-20', min: 30 }).workout.entries.map(e => [e.id, e.sets.map(s => setLabel(e.id, s, e.target as never)).join(' ')]))
const DONE = { 0: { done: true, sec: 1400 } }

it('offers each machine, with the metres of the bike, and a weight for each tool', () => {
  const [inn, , clean] = lines().filter(l => !l.split).map(l => l.move.opts.map(o => [matchName(o.name, o.w?.[0]).id, o.n, o.w]))
  expect(inn).toEqual([['1161', [1000, 800], undefined], ['2142', [1000, 800], undefined], ['2138', [2000, 1600], undefined]])
  expect(clean).toEqual([['5122', [10, 10], [50, 35]], ['4439', [10, 10], [22.5, 15]]])
  const same = readBoxText('WOD: 3 rounds for time\n10 DB/KB Snatch (22,5/15) (24/16)').parts[0]!.blocks[0]!.moves[0]!
  expect(same.opts.map(o => o.w)).toEqual([[22.5, 15], [24, 16]])
})
it('files half of what two share, and all of what is done at once', () => {
  expect(file(TEXT, { res: DONE })).toEqual({ 1161: '500 m 500 m', 2458: '0×11 0×11 0×11', 5122: '50×5 50×5 50×5', 4439: '22.5×5 22.5×5 22.5×5', 1160: '12 12 12' })
  const l = lines()
  expect(file(TEXT, { res: DONE, edits: { [l[0]!.key]: { opt: 2 }, [l[1]!.key]: { reps: '9' }, [l[5]!.key]: { reps: '700' } } })).toMatchObject({ 2138: '1 km', 1161: '700 m', 2458: '0×9 0×9 0×9' })
})
it('leaves the cash-out out when the time ran out before it', () => {
  const cut = (rounds: number, extra = 0, edits = {}) => file(TEXT, { edits, res: { 0: { done: false, scores: [{ rounds, extra }] } } })
  expect(cut(2)).toMatchObject({ 1161: '500 m', 1160: '12 12' })
  // 21 of the two, and 4 more
  expect(cut(1, 25)).toMatchObject({ 1161: '500 m', 2458: '0×11 0×11', 5122: '50×5 50×4', 1160: '12' })
  expect(cut(3)[1161]).toBe('500 m')
  const out = lines()[5]!.key
  expect(cut(3, 0, { [out]: { reps: '300' } })[1161]).toBe('500 m 300 m')
  expect(cut(2, 0, { [out]: { reps: '300' } })[1161]).toBe('500 m')
})
it('halves nothing in a session done alone', () => {
  const alone = 'WOD: 2 rounds for time\nCash in: 400 m Run\n500 m Row (1:1)\n10 Burpees\nCash out: 400 m Run'
  expect(readBoxText(alone).parts[0]!.blocks[0]!.moves.some(m => m.half)).toBe(false)
  expect(file(alone, { res: DONE })).toEqual({ '0685': '400 m 400 m', 1161: '500 m 500 m', 1160: '10 10' })
})
it('does half with the bar and half with the dumbbells, or all with one, and remembers which', () => {
  const at = (d: Partial<Draft>, s = S()) => linesOf(s, readBoxText(TEXT).parts[0]!, 0, { ...emptyDraft(), text: TEXT, ...d })[0]!.filter(l => l.move.split).map(l => [l.id, l.opt.n?.[0], l.kg[0]])
  expect(at({})).toEqual([['5122', 5, 50], ['4439', 5, 22.5]])
  const key = lines().find(l => l.move.split)!.key
  const one = { [key]: { opt: 1, split: false } }
  expect(at({ edits: one })).toEqual([['4439', 10, 22.5]])
  expect(file(TEXT, { res: DONE, edits: { [key + '~']: { off: true } } })[4439]).toBeUndefined()
  const after = (...all: Draft['edits'][]) => ({ ...S(), workouts: all.map(edits => buildBoxWorkout(S(), { ...emptyDraft(), text: TEXT, res: DONE, edits }, { name: 'WOD', d: '2026-12-20', min: 30 }).workout) }) as LogProfile
  expect(at({}, after(one))).toEqual([['4439', 10, 22.5]])
  expect(at({}, after(one, { [key]: { split: true } }))).toHaveLength(2)
  expect(readBoxText('WOD: 3 rounds for time\n10 DB/KB Snatch (22,5/15) (24/16)').parts[0]!.blocks[0]!.moves[0]!.split).toBeUndefined()
})
