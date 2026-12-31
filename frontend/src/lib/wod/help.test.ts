// @vitest-environment happy-dom
import { describe, it, expect } from 'vitest'
import ours from '../../locales-wod/exercises-es.js'
import steps from '../../instr/es.js'
import { MOVES, LIFTS, WARM, COOL } from './moves.ts'
import { GYM } from '../gym/pool.ts'
import { EXIDX } from '../exercises.ts'
import { setLang, instrFor, instrTranslated, descFor } from '../i18n.js'
import { sourceUrl } from './source.ts'
import { OWN_EXERCISES, ownClip } from './own.ts'

const all = [...MOVES, ...LIFTS, ...WARM, ...COOL]
const mine = ours as Record<string, { d?: string; s?: string[] }>
const theirs = steps as Record<string, string[]>

describe('the page of an exercise, in Spanish', () => {
  // A movement added to moves.ts brings its Spanish with it.
  it('every exercise of a session has a description and steps', () => {
    expect(all.filter(m => !mine[m.id]?.d).map(m => m.id + ' ' + m.en)).toEqual([])
    expect(all.filter(m => !(theirs[m.id] || mine[m.id]?.s)?.length).map(m => m.id + ' ' + m.en)).toEqual([])
  })
  it('and nothing here is of an exercise that is not one', () => {
    expect(Object.keys(mine).filter(id => !all.some(m => m.id === id) && !GYM[id] && !ownClip(id) && !OWN_EXERCISES.some(e => e.id === id))).toEqual([])
  })
  it('shows ours where openGym has none, and openGym’s where it has', async () => {
    await setLang('es')
    descFor(EXIDX['3891']!) // the details load the first time they are asked for
    await new Promise(r => setTimeout(r, 0))
    await expect.poll(() => descFor(EXIDX['3891']!)).toBe(mine['3891']!.d)
    expect(instrFor(EXIDX['3891']!)).toEqual(mine['3891']!.s)
    expect(instrTranslated(EXIDX['3891']!)).toBe(true)
    expect(instrFor(EXIDX['0652']!)).toEqual(theirs['0652'])
    await setLang('en')
    await expect.poll(() => descFor(EXIDX['3891']!)).toMatch(/^A tough hanging/)
    expect(instrFor(EXIDX['3891']!)[0]).toMatch(/^Hang from a bar/)
  })
})

it('the source link goes to the code of the build', () => {
  expect(sourceUrl('1.4.7005', 'someone/openGym')).toBe('https://github.com/someone/openGym/tree/v1.4.7005')
  expect(sourceUrl('1.4.7', '')).toBe('https://github.com/rugarpan81/openGym/tree/wod')
})
