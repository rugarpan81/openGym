import { describe, it, expect } from 'vitest'
import { POOL, GYM, GYM_KIT, INSTEAD } from './pool.ts'
import type { GymKit, Slot } from './pool.ts'
import { EXIDX } from '../exercises.ts'
import { eqAvailable } from '../equipment.js'
import steps from '../../instr/es.js'
import descEn from '../../exercise-desc/en.js'
import descEs from '../../exercise-desc/es.js'
import ours from '../../locales-wod/exercises-es.js'

const AS: Record<GymKit, string[]> = {
  barbell: ['barbell'], rack: [], bench: ['bench'], incline: ['bench', 'adjustable bench'], dumbbell: ['dumbbell'], kettlebell: ['kettlebell'], cable: ['cable'],
  machine: ['leverage machine', 'sled machine'], pullup: ['pull-up bar'], dips: ['dip bars'], band: ['band'],
}
const TARGET: Record<Slot, RegExp> = {
  quad: /quads/, lunge: /quads|glutes/, hinge: /hamstrings|glutes/, glute: /glutes|abductors/, ham: /hamstrings/, ext: /quads/, calf: /calves/, push: /pectorals/, incline: /pectorals/, fly: /pectorals/,
  press: /delts/, row: /back/, pull: /lats/, side: /side delts/, rear: /rear delts|upper back/, bi: /biceps/, tri: /triceps|pectorals/, core: /abs|obliques|spine/,
}

describe('the exercises of the gym wizard', () => {
  it('are the catalogue rows they say they are, each once, for the muscle of their job', () => {
    for (const e of POOL) {
      const row = EXIDX[e.id] as unknown as { n: string; tg: string } | undefined
      expect(row?.n, e.id).toBe(e.en)
      expect(row!.tg, e.en).toMatch(TARGET[e.slot])
    }
    expect(Object.keys(GYM)).toHaveLength(POOL.length)
  })
  it('name all the kit openGym knows they need', () => {
    expect(POOL.filter(e => !eqAvailable(e.need.flatMap(k => AS[k]), EXIDX[e.id], [])).map(e => e.en)).toEqual([])
  })
  it('have their steps and what they are in Spanish', () => {
    const has = (id: string) => (steps as Record<string, string[]>)[id]?.length || (ours as Record<string, { s?: string[] }>)[id]?.s?.length
    expect(POOL.filter(e => !has(e.id)).map(e => e.id + ' ' + e.en)).toEqual([])
    const mine = ours as Record<string, { d?: string }>
    const [en, es] = [descEn, descEs] as unknown as Record<string, string>[]
    expect(POOL.filter(e => en![e.id] && !es![e.id] && !mine[e.id]?.d).map(e => e.id + ' ' + e.en)).toEqual([])
  })
  it('cover every job with a full gym, for anyone', () => {
    for (const slot of Object.keys(INSTEAD) as Slot[]) expect(POOL.some(e => e.slot === slot && e.lv === 0 && e.need.every(k => GYM_KIT.includes(k))), slot).toBe(true)
  })
})
