// @vitest-environment happy-dom
// The box clock on screen (components/wod/BoxClock.jsx): one button while it runs, and the three
// ways it asks for the result.
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useStore } from '../../store/useStore.js'
import { useCircuit } from '../../store/useCircuit.js'
import CircuitPlayer from '../CircuitPlayer.jsx'
import CircuitCard from '../CircuitCard.jsx'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const original = useStore.getState().S
const T0 = 1_000_000
let root, el
const C = () => useCircuit.getState()
const btn = text => [...el.querySelectorAll('button')].find(b => b.textContent.includes(text))
const tap = text => act(() => { const b = btn(text); if (!b) throw new Error('no button ' + text + ' in ' + el.textContent); b.click() })
const at = sec => act(() => { vi.setSystemTime(T0 + 10_000 + sec * 1000); C().tick() })
function open(cfg, sets, prefs) {
  const entry = (id, reps) => ({ id, sg: 'g', target: { mode: 'reps', reps, sg: 'g', sgCircuit: cfg }, sets: Array.from({ length: sets }, () => ({ w: 0, r: reps, done: false })) })
  act(() => {
    useStore.setState({ S: { ...original, sound: false, workouts: [], ...(prefs ? { wod: { prefs } } : {}), active: { id: 'w1', name: 'WOD', start: T0, d: '2026-12-25', cur: 0, entries: [entry('0652', 5), entry('0662', 10)] } } })
    C().openAt(0)
  })
}
const sets = () => useStore.getState().S.active.entries.map(e => e.sets.filter(s => s.done).map(s => s.r))

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(T0); C().reset(); el = document.createElement('div'); document.body.append(el); root = createRoot(el); act(() => root.render(<CircuitPlayer />)) })
afterEach(() => { act(() => { C().reset(); root.unmount() }); el.remove(); vi.useRealTimers(); useStore.setState({ S: original }) })

it('an AMRAP: the whole list, rounds with a thumb, and the score at the end', () => {
  open({ mode: 'amrap', cap: 60 }, 1)
  tap('Start the clock')
  at(1)
  expect(el.querySelectorAll('.bx-list li')).toHaveLength(2)
  expect(btn('Skip')).toBeUndefined()
  tap('+1 round')
  expect(el.textContent).toContain('1 round')
  at(61)
  expect(el.textContent).toContain('Full rounds')
  act(() => el.querySelector('.bx-reach button').click())
  tap('Save')
  expect(sets()).toEqual([[5, 5], [10]])
  expect(el.querySelector('.cp-score').textContent).toBe('1 round + 5 reps')
})

it('a For Time: Finished, its time, and a way back from a slip', () => {
  open({ mode: 'fortime', rounds: 2, cap: 600 }, 2)
  tap('Start the clock')
  at(50); tap('Finished')
  expect(el.querySelector('.cp-ask-n').textContent).toBe('0:50')
  tap('Not finished yet')
  at(95); tap('Finished'); tap('Save')
  expect(sets()).toEqual([[5, 5], [10, 10]])
  expect(el.querySelector('.cp-score').textContent).toContain('1:35')
})

it('an EMOM: which intervals were missed', () => {
  open({ mode: 'emom', every: 10, count: 4 }, 2)
  tap('Start the clock')
  at(41)
  tap('No, I missed some')
  expect(el.querySelectorAll('.bx-miss button')).toHaveLength(4)
  act(() => el.querySelectorAll('.bx-miss button')[3].click())
  tap('Save')
  expect(sets()).toEqual([[5, 5], [10]])
})

it('exercise by exercise is one switch away, and stays that way', () => {
  open({ mode: 'amrap', cap: 60 }, 1)
  act(() => el.querySelector('[role=switch]').click())
  expect(useStore.getState().S.wod.prefs.clock).toBe('station')
  tap('Start the clock')
  at(1)
  expect(btn('Skip')).toBeTruthy()
  expect(el.querySelector('.bx-list')).toBe(null)
})

it('the card of the clock goes from the warm-up to an exercise without one, and back', () => {
  open({ mode: 'circuit', rounds: 3 }, 3)
  act(() => useStore.setState(({ S }) => ({ S: { ...S, active: { ...S.active, entries: [...S.active.entries, { id: '0043', target: { mode: 'reps', reps: 5 }, sets: [{ w: 60, r: 5, done: false }] }] } } })))
  const show = unit => act(() => root.render(<CircuitCard unit={unit} />))
  show([0, 1])
  expect(el.querySelector('[data-circuit-card]')).not.toBeNull()
  show([2])
  expect(el.querySelector('[data-circuit-card]')).toBeNull()
  show([0, 1])
  expect(el.querySelector('[data-circuit-card]')).not.toBeNull()
})

it('every running clock is the same screen, the one that turns into a wall clock on its side', () => {
  for (const [cfg, prefs] of [[{ mode: 'circuit', rounds: 3 }], [{ mode: 'amrap', cap: 60 }], [{ mode: 'amrap', cap: 60 }, { clock: 'station' }]]) {
    act(() => C().reset())
    open(cfg, 3, prefs)
    tap('Start the clock'); at(1)
    expect(el.querySelector('.cp-run.bx > .cp-clock .cp-time').textContent).toMatch(/^\d+:\d\d$/)
    expect(el.querySelector('.cp-run.bx > .bx-side').children.length).toBeGreaterThan(0)
  }
})
