import { expect, it } from 'vitest'
import { FIELDS, KINDS, partOf, settingsOf } from './clocks.ts'
import type { Kind, Settings } from './clocks.ts'
import { clockFits, startBoxRun } from './boxday/clock.ts'
import { lengthOf } from './boxday/read.ts'

const at = (kind: Kind, pick: 'min' | 'max' | 'def'): Settings => ({ [kind]: Object.fromEntries(FIELDS[kind].map(f => [f.id, f[pick]])) })

it('every clock can be started at its lowest, its highest and its default', () => {
  for (const kind of KINDS) for (const pick of ['min', 'max', 'def'] as const) {
    const p = partOf(kind, at(kind, pick))
    expect(clockFits(p), `${kind} ${pick}`).toBe(true)
    expect(startBoxRun(p, 0).ended).toBeNull()
  }
})

it('gives each clock the times it was set to', () => {
  expect(lengthOf(partOf('amrap', { amrap: { min: 4, sets: 3, rest: 120 } }))).toBe(16 * 60)
  expect(startBoxRun(partOf('amrap', { amrap: { min: 4, sets: 3, rest: 120 } }), 0).stations.map(s => s.id)).toEqual(['A', 'B', 'C'])
  expect(lengthOf(partOf('emom', { emom: { every: 90, turns: 8 } }))).toBe(720)
  expect(lengthOf(partOf('tabata', {}))).toBe(240)
  expect(lengthOf(partOf('countdown', { countdown: { sec: 30 } }))).toBe(30)
})

it('puts right what was kept wrong', () => {
  expect(settingsOf('emom', { emom: { every: 5, turns: NaN } })).toEqual({ every: 10, turns: 10 })
})
