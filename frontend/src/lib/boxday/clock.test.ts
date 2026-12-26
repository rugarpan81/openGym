import { describe, it, expect } from 'vitest'
import { clockFits, hasEnd, resultOf, startBoxRun, turnAt, turnsReached } from './clock.ts'
import { lengthOf, readBoxText } from './read.ts'
import { boxDone, boxReopen } from '../box.js'
import { elapsedOf, leftOf, lockCues, pauseRun, resumeRun, runStep, skipStep, stepAt, stepCount, stopRun, tickRun } from '../circuit.js'

const wod = (text: string) => readBoxText(text).parts.at(-1)!
const TWO = wod('WOD : 2 x AMRAP 8´ - Rest 3´ btw amrap\nA) 10 Goblet Squat (24/16)\n10 Push-Ups *\nB) 10 Burpees\n1 Rope climb\n*Advanced: HSPU')
/** What the clock shows `sec` after the start: the step, the turn it scores and the time left. */
const at = (part: typeof TWO, sec: number) => { const { run } = tickRun(startBoxRun(part, 0), sec * 1000); return run.ended ? 'end' : [runStep(run)!.k, turnAt(part, run), leftOf(run, sec * 1000)] }

describe('the clock of a pasted AMRAP', () => {
  it('goes ready, A, rest, B, and stops', () => {
    expect(at(TWO, 0)).toEqual(['prep', 0, 10])
    expect(at(TWO, 10)).toEqual(['work', 0, 480])
    expect(at(TWO, 10 + 479)).toEqual(['work', 0, 1])
    // The rest is for what was just done, and says what is next.
    expect(at(TWO, 10 + 480)).toEqual(['rest', 0, 180])
    expect(at(TWO, 10 + 480 + 180)).toEqual(['work', 1, 480])
    expect(at(TWO, 10 + 19 * 60 - 1)).toEqual(['work', 1, 1])
    expect(at(TWO, 10 + 19 * 60)).toBe('end')
  })
  it('goes through the blocks again when the text says so, and scores each time apart', () => {
    const p = wod('WOD: 2 rounds (4´ ON x 2´ OFF)\nAMRAP A\n10 Burpees\nAMRAP B\n10 Air squat')
    expect([10, 370, 730, 1090].map(s => at(p, s)[1])).toEqual([0, 1, 2, 3])
    expect(at(p, 10 + 4 * 240 + 3 * 120)).toBe('end')
  })
  it('does one AMRAP on its own, and goes straight on without a rest', () => {
    const one = wod('WOD: AMRAP 12\n10 Burpees')
    expect([at(one, 729), at(one, 730)]).toEqual([['work', 0, 1], 'end'])
    expect(at(wod('WOD: AMRAP 5´\nA) 10 Burpees\nB) 10 Air squat'), 310)).toEqual(['work', 1, 300])
  })
  it('gives each its own length and its own rest', () => {
    const steps = (text: string) => { const p = wod(text), run = startBoxRun(p); expect(clockFits(p), text).toBe(true); return Array.from({ length: stepCount(run.cfg, run.stations.length, run.stations) - 1 }, (_, i) => stepAt(run.cfg, run.stations, i + 1)!.sec! / 60) }
    expect(steps('WOD:\nAMRAP A 5´\n10 Burpees\nAMRAP B 8´\n10 Air squat')).toEqual([5, 8])
    expect(steps('WOD:\nA) AMRAP 5´\n10 Burpees\nRest 2´\nB) AMRAP 8´\n10 Air squat\nRest 3´\nC) AMRAP 5´\n10 Pull ups')).toEqual([5, 2, 8, 3, 5])
    expect(steps('WOD:\nAMRAP 5´\n10 Burpees\nRest 2´\nAMRAP 8´\n10 Air squat\nRest 3´\nAMRAP 3´\n10 Pull ups')).toEqual([5, 2, 8, 3, 3])
    expect(steps('WOD: AMRAP 5´-4´-3´, rest 1´\nA) 10 Burpees\nB) 10 Air squat\nC) 10 Pull ups')).toEqual([5, 1, 4, 1, 3])
    expect(steps('WOD: AMRAP 3-6-9\n10 Burpees\nRest 1´')).toEqual([3, 1, 6, 1, 9])
    expect(steps('WOD: 2 rounds, rest 2´\nAMRAP A 5´\n10 Burpees\nAMRAP B 3´\n10 Air squat')).toEqual([5, 2, 3, 2, 5, 2, 3])
  })
  it('does not guess: lengths that are not one for each, or two AMRAPs with no rest said', () => {
    expect(clockFits(wod('WOD: AMRAP 5´-4´-3´\nA) 10 Burpees\nB) 10 Air squat'))).toBe(false)
    expect(readBoxText('WOD: AMRAP 5\n10 Burpees\nAMRAP 8\n10 Air squat').parts).toHaveLength(2)
    expect(wod('WOD: AMRAP 8 - 10 Burpees').clock).toMatchObject({ cap: 480, sets: 1 })
  })
  it('stands still when paused, and a rest can be cut short', () => {
    let run = pauseRun(tickRun(startBoxRun(TWO, 0), 100e3).run, 100e3)
    run = resumeRun(run, 160e3)
    expect(leftOf(run, 160e3)).toBe(390)
    run = skipStep(tickRun(run, 600e3).run, 600e3).run
    expect([runStep(run)!.k, turnAt(TWO, run), leftOf(run, 600e3)]).toEqual(['work', 1, 480])
  })
  it('knows how many were started when it is stopped', () => {
    const stop = (sec: number) => turnsReached(stopRun(startBoxRun(TWO, 0), sec * 1000).run)
    expect([stop(5), stop(100), stop(500), stop(700), turnsReached(tickRun(startBoxRun(TWO, 0), 9e6).run)]).toEqual([0, 1, 1, 2, 2])
  })
  it('gives a sleeping phone every change to ring', () => {
    const plan = lockCues(startBoxRun(TWO, 0), { work: (n: string) => 'go ' + n, rest: (n: string) => 'rest ' + n, end: () => 'end' }, (id: string) => id)!
    expect([plan.at, plan.title, plan.cues]).toEqual([10e3, 'go A', [{ dt: 480e3, title: 'rest B' }, { dt: 660e3, title: 'go B' }, { dt: 1140e3, title: 'end' }]])
  })
  it('is only for what it can keep right', () => {
    expect(clockFits(TWO)).toBe(true)
    expect(clockFits(wod('Warm up: AMRAP 6´\n10 air squat'))).toBe(true)
    for (const t of ['WOD: For time\n10 Burpees', 'WOD: EMOM 10´\n10 Burpees', 'WOD: every 3´ x 5 rounds, cap 2:15\n10 Burpees']) expect(clockFits(wod(t)), t).toBe(true)
    for (const t of ['WOD: EMOM 120´\n10 Burpees', 'WOD: every 2´ x 5 rounds, cap 6´\n10 Burpees', 'Strength: 5 sets\n5 Back Squat', 'WOD:\nAMRAP A\n10 Burpees', 'WOD: AMRAP 90´\n10 Burpees']) expect(clockFits(wod(t)), t).toBe(false)
  })
})

describe('the clock of a pasted EMOM', () => {
  const emom = (part: typeof TWO, sec: number) => { const { run } = tickRun(startBoxRun(part, 0), sec * 1000); const s = runStep(run); return run.ended ? 'end' : [s!.k, run.stations[s!.m]!.b, leftOf(run, sec * 1000)] }
  const stopped = (part: typeof TWO, sec: number) => resultOf(part, stopRun(startBoxRun(part, 0), sec * 1000).run)

  it('gives each minute its block, the rest too', () => {
    const p = wod('WOD: EMOM 12\n1. 10 burpees\n2. 12 cal row\n3. Rest')
    expect([5, 10, 70, 130, 190].map(s => emom(p, s))).toEqual([['prep', 0, 5], ['work', 0, 60], ['work', 1, 60], ['work', 2, 60], ['work', 0, 60]])
    expect(startBoxRun(p).stations.map(s => !!s.rest)).toEqual([false, false, true])
    expect([emom(p, 729), emom(p, 730)]).toEqual([['work', 2, 1], 'end'])
  })
  it('lasts what the text says when the blocks do not fit in it', () => {
    const p = wod('WOD: EMOM 10´\n1. 10 burpees\n2. 12 cal row\n3. 10 air squat')
    expect([emom(p, 609), emom(p, 610)]).toEqual([['work', 0, 1], 'end'])
  })
  it('says how many rounds were done', () => {
    const p = wod('WOD: EMOM 10´\n10 Burpees')
    expect([stopped(p, 10 + 250), resultOf(p, tickRun(startBoxRun(p, 0), 9e6).run)]).toEqual([{ rounds: 4 }, { rounds: 10 }])
  })
  it('rings to the end of a long one with the phone asleep', () => {
    const plan = lockCues(startBoxRun(wod('WOD: EMOM 30´\n10 Burpees'), 0), { work: () => 'go', rest: () => 'rest', end: () => 'end' }, (id: string) => id)!
    expect([plan.cues.length, plan.cues.at(-1)]).toEqual([30, { dt: 1800e3, title: 'end' }])
  })
})

describe('the clock of work and rest', () => {
  const go = (text: string) => { const p = wod(text), run = startBoxRun(p, 0); return { p, run, at: (sec: number) => { const r = tickRun(run, sec * 1000).run, s = runStep(r); return r.ended ? 'end' : [s!.k, r.stations[s!.m]!.b, leftOf(r, sec * 1000)] } } }

  it('gives each movement its turn, and ends without the last rest', () => {
    const { p, at, run } = go('WOD: 3 rounds (30″ ON x 10″ OFF)\nBurpees\nAir squat\nPlank')
    expect(clockFits(p)).toBe(true)
    expect([5, 10, 40, 50, 90, 130].map(at)).toEqual([['prep', 0, 5], ['work', 0, 30], ['rest', 1, 10], ['work', 1, 30], ['work', 2, 30], ['work', 0, 30]])
    expect([at(10 + 9 * 40 - 11), at(10 + 9 * 40 - 10)]).toEqual([['work', 2, 1], 'end'])
    expect(resultOf(p, tickRun(run, 9e6).run)).toEqual({ rounds: 3 })
    // Four turns done: one round of three.
    expect(resultOf(p, stopRun(run, 175e3).run)).toEqual({ rounds: 1 })
  })
  it('does the whole list in a turn when it has figures, and A and B by turns', () => {
    expect(go('WOD: 4 rounds 90″ on / 30″ off\n10 burpees\n10 air squat').run.stations.map(s => s.b)).toEqual([0, 0, 0, 0])
    expect(go('WOD: 2 rounds (1´ ON x 30″ OFF)\nA) 5 Power Clean\nB) 8 T2B').run.stations.map(s => s.id)).toEqual(['A', 'B', 'A', 'B'])
  })
  it('takes the rest between rounds, and the rounds that fit in the time', () => {
    const { p, at } = go('WOD: 2 rounds, 40″ work / 20″ rest\nBurpees\nAir squat\nRest 1´ between rounds')
    expect(p.clock).toMatchObject({ mode: 'onoff', on: 40, off: 20, rounds: 2, rest: 60 })
    expect([at(110), at(170)]).toEqual([['rest', 0, 60], ['work', 0, 40]])
    expect(lengthOf(p)).toBe(280)
    expect(go('WOD: 30″ ON / 30″ OFF for 10´\nBurpees\nAir squat').run.stations).toHaveLength(10)
    expect(go('WOD: 30″ ON / 30″ OFF, cap 10´\nBurpees\nAir squat\nPlank').run.stations).toHaveLength(10)
  })
  it('does not guess', () => {
    for (const t of ['WOD: 1´ ON / 1´ OFF\n50 cal erg\n50 burpees', 'WOD: Tabata\nBurpees\nAir squat', 'WOD: 5 rounds 1´ ON / 1´ OFF, cap 6´\n10 burpees', 'WOD: 5 rounds 1´ ON / 30″ OFF\n10 burpees\nRest 2´']) expect(clockFits(wod(t)), t).toBe(false)
    expect(clockFits(wod('WOD: Tabata\nBurpees'))).toBe(true)
  })
  it('rings to the end of a long one with the phone asleep', () => {
    const plan = lockCues(go('WOD: 20 rounds (30″ ON x 10″ OFF)\nBurpees\nAir squat\nPlank').run, { work: () => 'go', rest: () => 'rest', end: () => 'end' }, (id: string) => id)!
    expect([plan.cues.length, plan.cues.at(-1)!.title]).toEqual([119, 'end'])
  })
})

describe('the clock of a pasted "for time"', () => {
  const p = wod('WOD: For time, cap 75´\n50 Burpees')
  it('counts up, and keeps the time without the pause', () => {
    let run = resumeRun(pauseRun(tickRun(startBoxRun(p, 0), 60e3).run, 60e3), 90e3)
    expect([elapsedOf(run, 90e3), leftOf(run, 90e3)]).toEqual([50, 75 * 60 - 50])
    run = boxDone(run, 100.9e3).run
    expect(resultOf(p, run)).toEqual({ done: true, sec: 60 })
    expect(elapsedOf(boxReopen(run), 110e3)).toBe(70)
  })
  it('ends at the cap, or never without one', () => {
    expect(resultOf(p, tickRun(startBoxRun(p, 0), 9e6).run)).toEqual({ done: false })
    const free = startBoxRun(wod('WOD: For time\n50 Burpees'), 0)
    expect([hasEnd(free), tickRun(free, 5400e3).run.ended]).toEqual([false, null])
  })
  it('says nothing of a warm-up', () => expect(resultOf({ ...p, kind: 'warm' }, boxDone(tickRun(startBoxRun(p, 0), 60e3).run, 60e3).run)).toBeNull())
})
