import { describe, it, expect } from 'vitest'
import { generate, deloadWeeks, waveAt, sessionMin, weekTypes, adaptTo, unadapt, rerollWod, swapMove, substitutes, lighten, WEEKS, DAYS, MINUTES, budgetOf, wodMax } from './engine.ts'
import { MOVES, MOVE, LIFTS, LIFT, SKILLS, WARM, COOL, KIT_KEYS, blocked, hasKit, lvl, skillOf, kitFromEquipment } from './moves.ts'
import { EXIDX } from '../exercises.ts'
import { DEFAULT_PREFS } from './cycle.ts'
import type { Athlete, Goal, Kit, KitKey, Session, Setup, Zone } from './types.ts'

const GOALS: Goal[] = ['general', 'strength', 'endurance', 'gymnastics']
const kit = (...items: KitKey[]): Kit => ({ items, u: 'kg' })
const FULL = kit(...KIT_KEYS)
const athlete = (o: Partial<Athlete> = {}): Athlete => ({ level: 'scaled', skills: {}, avoid: [], zones: [], marks: {}, ...o })
const ALL_OK = Object.fromEntries(SKILLS.map(s => [s.sk, 'ok'])) as Athlete['skills']
const setup = (o: Partial<Setup> = {}): Setup => ({ goal: 'general', weeks: 6, days: 4, minutes: 60, seed: 1234, kit: FULL, athlete: athlete(), prefs: DEFAULT_PREFS, ...o })
const flat = (p: Session[][] | null): Session[] => p!.flat()

// Very different people: what holds for all of them holds.
const PEOPLE: Record<string, Partial<Setup>> = {
  'full box, Rx': { athlete: athlete({ level: 'rx', skills: ALL_OK }) },
  'new, no kit at all': { kit: kit(), athlete: athlete({ level: 'beginner' }) },
  'one kettlebell and a rope': { kit: { ...kit('kettlebell', 'jumprope'), kb: [16] } },
  'dumbbells at home, learning': { kit: { ...kit('dumbbell', 'pullup', 'wall'), db: [10, 15] }, athlete: athlete({ skills: { pullup: 'learning', hspu: 'learning' } }) },
  'sore shoulders': { athlete: athlete({ zones: ['shoulder', 'wrist'], skills: ALL_OK }) },
  'sore knees and ankles': { athlete: athlete({ zones: ['knee', 'ankle'] }), kit: kit('dumbbell', 'rower', 'bench') },
}

describe('the movement library', () => {
  it('names real exercises of the catalogue, once per key', () => {
    for (const x of [...MOVES, ...LIFTS, ...WARM, ...COOL]) expect(EXIDX[x.id], x.id + ' ' + x.en).toBeTruthy()
    expect(new Set(MOVES.map(m => m.k)).size).toBe(MOVES.length)
    for (const s of SKILLS) for (const k of [s.k, ...s.build]) expect(MOVE[k], k).toBeTruthy()
  })
  it('asks for the kit each really takes', () => {
    const nothing = kit('barbell', 'dumbbell', 'kettlebell', 'wall', 'run')
    const all = athlete({ skills: ALL_OK })
    expect(blocked(MOVE.boxjump!, all, nothing)).toBe('kit')
    expect(blocked(MOVE.ringdip!, all, { ...nothing, items: [...nothing.items, 'dips', 'pullup'] })).toBe('kit')
    expect(blocked(MOVE.mu!, all, { ...nothing, items: [...nothing.items, 'rings'] })).toBe('kit')
    expect(blocked(MOVE.ropeclimb!, all, { ...nothing, items: [...nothing.items, 'jumprope'] })).toBe('kit')
    expect(blocked(MOVE.pullup!, athlete(), FULL)).toBe('skill')
  })
  it('reads a gym profile of openGym', () => {
    expect(kitFromEquipment(['barbell', 'plyo box', 'jump rope', 'cable'], 'kg').items).toEqual(['barbell', 'box', 'jumprope', 'wall'])
  })
})

describe('the cycle', () => {
  it('is the same for the same setup, and another for another seed', () => {
    expect(generate(setup())).toEqual(generate(setup()))
    expect(generate(setup({ seed: 99 }))).not.toEqual(generate(setup()))
  })
  it('every combination of length, days and minutes fits everyone', () => {
    for (const [who, o] of Object.entries(PEOPLE)) for (const goal of GOALS) for (const weeks of WEEKS) for (const days of DAYS) for (const minutes of MINUTES) {
      const st = setup({ ...o, goal, weeks, days, minutes, seed: weeks * 1000 + days * 10 + minutes })
      const tag = [who, goal, weeks, days, minutes].join(' / ')
      const plan = generate(st)
      expect(plan, tag).toBeTruthy()
      expect(plan!.length, tag).toBe(weeks)
      for (const week of plan!) {
        expect(week.length, tag).toBe(days)
        for (const s of week) {
          expect(sessionMin(s, minutes, lvl(st.athlete.level)), tag + ' ' + JSON.stringify(s)).toBeLessThanOrEqual(minutes)
          expect(wodMax(s.wod)).toBeGreaterThanOrEqual(3)
          if (minutes === 30) expect(s.strength).toBeUndefined()
          // Everything asked for can be done: kit, skill, sore joints.
          const doses = s.wod.moves
          expect(doses.length, tag).toBeGreaterThan(0)
          for (const d of doses) { expect(blocked(MOVE[d.k]!, st.athlete, st.kit), tag + ' ' + d.k).toBe(null); expect(d.n).toBeGreaterThan(0) }
          for (const d of s.skill?.moves || []) expect(blocked(MOVE[d.k]!, st.athlete, st.kit, { skill: false }), tag + ' ' + d.k).toBe(null)
          if (s.strength) expect(blocked(LIFT[s.strength.k]!, st.athlete, st.kit), tag).toBe(null)
          // An exercise is in one block only.
          const ids = [...doses.map(d => MOVE[d.k]!.id), ...(s.skill?.moves || []).map(d => MOVE[d.k]!.id), ...(s.strength ? [LIFT[s.strength.k]!.id] : []), ...s.warm]
          expect(new Set(ids).size, tag + ' ' + ids).toBe(ids.length)
        }
      }
    }
  }, 60000)
  it('does not repeat itself: with a full box no two WODs of a cycle share their movements, its benchmark apart', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const s = flat(generate(setup({ weeks: 12, days: 5, seed, athlete: athlete({ level: 'rx', skills: ALL_OK }) })))
      const combos = s.slice(0, -5).concat(s.slice(-5).filter(x => !x.wod.bench)).map(x => x.wod.moves.map(d => d.k).sort().join('+'))
      expect(new Set(combos).size).toBe(combos.length)
      for (let i = 1; i < s.length; i++) expect(s[i]!.wod.mode).not.toBe(s[i - 1]!.wod.mode)
    }
  })
  it('strength climbs, and the light weeks come before the limit', () => {
    for (const weeks of WEEKS) for (let max = 3; max <= 8; max++) {
      const light = deloadWeeks(weeks, max)
      let run = 0
      for (let w = 0; w < weeks; w++) { run = light.includes(w) ? 0 : run + 1; expect(run, `${weeks} weeks, ${max}`).toBeLessThanOrEqual(max) }
      expect(light).not.toContain(weeks - 1)
      const hard = Array.from({ length: weeks }, (_, w) => w).filter(w => !light.includes(w)).map(w => waveAt(w, weeks, light).pct)
      expect([...hard].sort((a, b) => a - b)).toEqual(hard)
    }
    expect(deloadWeeks(6, 6)).toEqual([])
    expect(deloadWeeks(8, 6)).toHaveLength(1)
  })
  it('trains every quality over a general cycle', () => {
    for (const days of [3, 4, 5, 6]) {
      const types = new Set(Array.from({ length: 4 }, (_, w) => weekTypes('general', days, w)).flat())
      for (const x of ['strength', 'gym', 'oly', 'engine']) expect(types, String(days)).toContain(x)
    }
    const fams = new Set(flat(generate(setup())).filter(s => s.strength).map(s => LIFT[s.strength!.k]!.fam))
    expect(fams.size).toBeGreaterThanOrEqual(3)
  })
  it('keeps a skill nobody has out of the WOD, and builds it in the skill block', () => {
    const s = flat(generate(setup({ goal: 'gymnastics', athlete: athlete({ skills: { pullup: 'learning' } }) })))
    expect(s.some(x => x.wod.moves.some(d => skillOf(athlete({ skills: { pullup: 'learning' } }), MOVE[d.k]!.sk) !== 'ok'))).toBe(false)
    expect(s.some(x => x.skill?.sk === 'pullup')).toBe(true)
  })
  it('never programs an avoided movement, and says so when nothing is left', () => {
    const s = flat(generate(setup({ athlete: athlete({ avoid: ['burpee', 'run'] }) })))
    expect(s.some(x => x.wod.moves.some(d => d.k === 'burpee' || d.k === 'run'))).toBe(false)
    const everything: Zone[] = ['shoulder', 'wrist', 'back', 'hip', 'knee', 'ankle']
    expect(generate(setup({ kit: kit(), athlete: athlete({ zones: everything, avoid: ['bridge', 'superman'] }) }))).toBe(null)
  })
})

describe('changing a session', () => {
  const plan = generate(setup({ athlete: athlete({ skills: ALL_OK }) }))!
  it("today's kit swaps only what it cannot do, inside the same clock", () => {
    const home: Kit = { items: ['kettlebell', 'wall'], u: 'kg', kb: [16] }
    for (const s of plan.flat()) {
      const a = adaptTo(s, home, setup({ athlete: athlete({ skills: ALL_OK }) }))
      for (const d of a.wod.moves) expect(hasKit(home, MOVE[d.k]!.need), d.k).toBe(true)
      for (const [i, d] of s.wod.moves.entries()) if (!blocked(MOVE[d.k]!, athlete({ skills: ALL_OK }), home)) expect(a.wod.moves.map(x => x.k)).toContain(d.k), expect(i).toBeGreaterThanOrEqual(0)
      expect(a.wod.moves.length).toBe(s.wod.moves.length)
      expect({ ...a.wod, moves: 0, bench: 0 }).toEqual({ ...s.wod, moves: 0, bench: 0 })
      if (a.strength && s.strength) expect(LIFT[a.strength.k]!.fam).toBe(LIFT[s.strength.k]!.fam)
      const ids = [...a.wod.moves, ...(a.skill?.moves || [])].map(d => MOVE[d.k]!.id)
      expect(new Set(ids).size).toBe(ids.length)
      // And back, however often it was changed in between.
      expect(unadapt(adaptTo(a, FULL, setup()))).toEqual(s)
    }
  })
  it('nothing at all still trains', () => {
    for (const s of plan.flat()) expect(adaptTo(s, kit(), setup({ athlete: athlete({ skills: ALL_OK }) })).wod.moves.length).toBeGreaterThan(0)
  })
  it('Change WOD: other movements, the same kind of effort, strength untouched', () => {
    let p = plan
    for (let n = 0; n < 6; n++) {
      const next = rerollWod(p, 1, 0, setup({ athlete: athlete({ skills: ALL_OK }) }))!
      expect(next.wod.moves.map(d => d.k).sort()).not.toEqual(p[1]![0]!.wod.moves.map(d => d.k).sort())
      expect(next.wod.dom).toBe(plan[1]![0]!.wod.dom)
      expect(next.strength).toEqual(plan[1]![0]!.strength)
      expect(sessionMin(next, 60, 1)).toBeLessThanOrEqual(60)
      p = p.map((w, i) => (i === 1 ? w.map((x, j) => (j === 0 ? next : x)) : w))
    }
  })
  it('one movement by hand, for about the same work', () => {
    const s = plan.flat().find(x => x.wod.mode === 'amrap')!
    const to = substitutes(s.wod.moves[0]!.k, athlete(), FULL, s.wod.moves.map(d => d.k))[0]!
    const n = swapMove(s, 0, to.k, setup())
    expect(n.wod.moves[0]!.k).toBe(to.k)
    expect(n.wod.moves.slice(1)).toEqual(s.wod.moves.slice(1))
  })
  it('a light week is lighter and still a session', () => {
    for (const s of plan.flat()) {
      const l = lighten(s)
      expect(l.deload).toBe(true)
      expect(wodMax(l.wod)).toBeLessThanOrEqual(wodMax(s.wod))
      if (l.strength) expect(l.strength.pct).toBeLessThanOrEqual(60)
    }
  })
  it('30 minutes leave the strength out', () => { expect(budgetOf(30).a).toBe(0) })
})
