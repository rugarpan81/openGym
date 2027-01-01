import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { EXDB, EXIDX, CATALOGUE, isOneLimb, searchExercises, imgSrc, gifSrc, isVideoSrc, isBuiltinEx } from '../exercises.ts'
import { muscleWeightsOf } from '../muscles.ts'
import { matchName } from '../boxday/names.ts'
import es from '../../locales-wod/exercises-es.js'
import { OWN_EXERCISES, ownClip } from './own.ts'

const FILES = new URL('../../../public/', import.meta.url)

describe('our own exercises and animations', () => {
  it('stand beside the catalogue, with ids of their own', () => {
    const theirs = new Set(EXDB.map(e => e.id))
    for (const e of OWN_EXERCISES) {
      expect(theirs.has(e.id), e.id).toBe(false)
      expect(isBuiltinEx(EXIDX[e.id]), e.id).toBe(true)
      expect(Object.keys(muscleWeightsOf(EXIDX[e.id])).length, e.id).toBeGreaterThan(2)
      for (const [field, known] of [['bp', e.bp], ['eq', e.eq], ['tg', e.tg], ['cat', e.cat]]) expect(EXDB.some(x => x[field] === known), `${e.id} ${field}`).toBe(true)
    }
    expect(CATALOGUE.length).toBe(EXDB.length + OWN_EXERCISES.length)
  })
  it('say in Spanish what they are and how they are done', () => {
    for (const e of OWN_EXERCISES) {
      expect(es[e.id]?.n && es[e.id]?.d, e.id).toBeTruthy()
      expect(es[e.id]?.s?.length, e.id).toBe(e.st.length)
    }
  })
  it('have a still and an animated WebP of 180 px, and no file is left over', () => {
    const want = new Set()
    for (const id of [...OWN_EXERCISES.map(e => e.id), '5287', '1520']) {
      for (const src of [imgSrc(EXIDX[id], 'male'), gifSrc(EXIDX[id], 'male')]) {
        expect(src, id).toMatch(/^exercise-media\/own\//)
        want.add(src.split('/').pop())
        expect(existsSync(new URL(src, FILES)), src).toBe(true)
      }
      const clip = readFileSync(new URL(ownClip(id), FILES))
      expect(clip.toString('latin1', 12, 16), id).toBe('VP8X')
      expect([clip.readUIntLE(24, 3) + 1, clip.readUIntLE(27, 3) + 1], id).toEqual([180, 180])
      expect(isVideoSrc(ownClip(id)), id).toBe(false) // shown as a picture, which loops by itself
    }
    expect(readdirSync(new URL('exercise-media/own/', FILES)).filter(f => f.endsWith('.webp')).sort()).toEqual([...want].sort())
  })
  it('leave every other exercise with the catalogue\'s', () => {
    expect(imgSrc(EXIDX['0025'])).toBe('exercise-media/still/0025.webp')
    expect(gifSrc(EXIDX['0648'])).toMatch(/^exercise-media\/clip\/0648\./)
  })
  it('are what a box means by those names', () => {
    const is = (id, ...names) => { for (const n of names) expect(matchName(n), n).toEqual({ id }) }
    is('wod-chest-to-bar', 'C2B', 'Chest to Bar', 'CTB', 'Chest To Bar Pull Ups')
    is('wod-burpee-over-bar', 'Burpees Over the Bar', 'Burpee over bar', 'Bar Facing Burpees', 'Burpee Bar Facing')
    is('wod-plate-g2oh', 'Plate Ground To Overhead', 'Plate G2OH', 'G2OH plate')
    is('wod-one-db-hang-cj', 'One Dumbbell Hang Clean and Jerk', '1 DB Hang Clean & Jerk', 'Single Arm DB Hang Clean and Jerk', 'Alt. DB Hang C&J', 'One Dumbbell Hang Power Clean and Jerk')
    is('4377', 'DB Hang Clean and Jerk', '2 DB Hang Clean and Jerk', 'Alternating Double DB Hang Clean and Jerk')
    is('4740', 'Dumbbell Hang Power Clean and Jerk')
    is('5287', 'Squat Clean')
    is('1520', 'Hang Clean', 'Hang Squat Clean')
    expect(matchName('Medball Ground to Overhead').id).toBeNull()
    expect(matchName('Burpee over line')).toEqual({ id: '1160', near: true })
    expect(matchName('Burpee over DB').id).toBe('10182')
    expect(matchName('Hang Power Clean').id).toBe('5704')
  })
  it('one dumbbell from the hang is logged by sides and found by what a box calls it', () => {
    expect(isOneLimb('wod-one-db-hang-cj')).toBe(true)
    for (const q of ['one dumbbell hang clean and jerk', 'single arm db hang clean & jerk', '1 db hang clean and jerk']) expect(searchExercises(CATALOGUE, q).map(e => e.id), q).toContain('wod-one-db-hang-cj')
    expect(searchExercises(CATALOGUE, 'hang clean & jerk').map(e => e.id)).toContain('4377')
  })
})
