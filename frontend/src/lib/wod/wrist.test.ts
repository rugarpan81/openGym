import { expect, it } from 'vitest'
import { wristClock } from './wrist.ts'
import { hasEnd, startBoxRun } from '../boxday/clock.ts'
import type { Run } from '../boxday/clock.ts'
import { readBoxText } from '../boxday/read.ts'
import { boxDone } from '../box.js'
import { pauseRun, resumeRun, skipStep, startRun, stopRun, tickRun } from '../circuit.js'

const start = (text: string) => startBoxRun(readBoxText(text).parts.at(-1)!, 0)
const say = (run: unknown) => wristClock(run as Run, 'X', id => id, !run || hasEnd(run as Run))

it('says every step at once, and the same thing while nobody touches the clock', () => {
  const two = start('WOD : 2 x AMRAP 8´ - Rest 3´ btw amrap\nA) 10 Burpees\nB) 10 Air squat')
  const all = { from: 0, title: 'X', s: [10, 480, 180, 480], k: [0, 1, 2, 1], n: [0, 1, 0, 2], names: ['', 'A', 'B'] }
  expect(say(two)).toEqual(all)
  expect([5, 11, 495, 700].map(sec => say(tickRun(two, sec * 1000).run))).toEqual([all, all, all, all])
  expect(say(tickRun(two, 9e6).run)).toBeNull()
})
it('moves with a pause and with a step left early, and goes away when stopped', () => {
  const run = tickRun(start('WOD: AMRAP 12\n10 Burpees'), 20000).run
  const held = pauseRun(run, 30000)
  expect(say(held)).toMatchObject({ from: 0, paused: 30000 })
  expect(say(resumeRun(held, 35000))).toMatchObject({ from: 5000 })
  expect(say(resumeRun(held, 35000))).not.toHaveProperty('paused')
  expect(say(skipStep(start('WOD: AMRAP 12\n10 Burpees'), 4000).run)).toMatchObject({ from: -6000 })
  expect([say(stopRun(run, 40000).run), say(null)]).toEqual([{ off: true }, { off: true }])
})
it('goes up in a "for time", with its cap or without an end, and says the time', () => {
  expect(say(start('WOD: For time (cap 20´)\n100 Burpees'))).toMatchObject({ s: [10, 1200], up: true })
  const open = start('WOD: For time\n100 Burpees')
  expect(say(open)).toMatchObject({ s: [10, 0], up: true })
  expect(say(boxDone(tickRun(open, 10000).run, 75400).run)).toEqual({ done: 65 })
})
it('tells a turn to rest in from a rest between turns', () => {
  expect(say(start('WOD: EMOM 9´\n1. 10 Burpees\n2. 10 Air squat\n3. Rest'))).toMatchObject({ k: [0, 1, 1, 3, 1, 1, 3, 1, 1, 3], names: ['', 'Burpees', 'Air squat'] })
})
it('a circuit that waits for a tap has no times to send', () => {
  const one = { mode: 'reps', reps: 10, id: 'a' }
  expect(say(startRun({ wid: null, sg: null, unit: [], cfg: { mode: 'amrap', cap: 600 }, stations: [one] } as never, 0))).toBeNull()
  expect(say(startRun({ wid: null, sg: null, unit: [], cfg: { mode: 'amrap', cap: 600 }, stations: [one], box: true } as never, 0))).toMatchObject({ s: [10, 600], names: [''] })
})
