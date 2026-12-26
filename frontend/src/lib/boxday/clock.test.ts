import { describe, it, expect } from 'vitest'
import { clockFits, startBoxRun, turnAt, turnsReached } from './clock.ts'
import { readBoxText } from './read.ts'
import { leftOf, lockCues, pauseRun, resumeRun, runStep, skipStep, stopRun, tickRun } from '../circuit.js'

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
  it('is only for AMRAPs it can keep right', () => {
    expect(clockFits(TWO)).toBe(true)
    expect(clockFits(wod('Warm up: AMRAP 6´\n10 air squat'))).toBe(true)
    for (const t of ['WOD: For time\n10 Burpees', 'WOD: EMOM 10´\n10 Burpees', 'WOD:\nAMRAP A\n10 Burpees', 'WOD: AMRAP 90´\n10 Burpees', 'WOD:\nAMRAP A 5´\n10 Burpees\nAMRAP B 8´\n10 Air squat']) expect(clockFits(wod(t)), t).toBe(false)
  })
})
