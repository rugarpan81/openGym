// @vitest-environment happy-dom
import { it, expect } from 'vitest'
import { useStore, DEF } from '../../store/useStore.js'
import { readBackupFile } from '../backup-media.js'
import { draftCycle, startCycle, saveWod, wodOf, needsSync } from './cycle.ts'
import { queueOf } from '../queue.ts'
import type { WodDoc } from './types.ts'

// A new phone, or an app installed again: the JSON backup carries the running cycle.
it('a backup brings a running cycle back, with its week and your own plan put aside', async () => {
  const S = JSON.parse(JSON.stringify(DEF)) as WodDoc
  S.routines = [{ id: 'mine', name: 'Mine', ex: [{ id: '0025', sets: 3, reps: 8 }] }] as never
  S.week = { 1: ['mine'] }
  saveWod(S, { kit: { items: ['kettlebell', 'pullup'], u: 'kg', kb: [16] } })
  startCycle(S, draftCycle(wodOf(S), { goal: 'general', weeks: 4, days: 3, minutes: 45, seed: 5 })!)
  const text = JSON.stringify(S)
  const read = await readBackupFile(new File([text], 'opengym-backup.json', { type: 'application/json' })) as unknown as { state: WodDoc }
  ;(useStore.getState() as unknown as { importBackup: (s: unknown, o?: object) => void }).importBackup(read.state, {})
  const back = useStore.getState().S as unknown as WodDoc
  expect(wodOf(back)).toEqual(wodOf(S))
  expect(queueOf(back)!.ids).toEqual(queueOf(S)!.ids)
  expect(back.routines.map(r => r.id)).toEqual(S.routines.map(r => r.id))
  expect(needsSync(back)).toBe(false)
})
