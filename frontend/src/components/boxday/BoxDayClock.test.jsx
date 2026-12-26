// @vitest-environment happy-dom
// The clock of a pasted AMRAP on the page (views/BoxDay.jsx): A, the rest, B, and the rounds in the history.
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useStore } from '../../store/useStore.js'
import { emptyDraft, keepDraft, loadDraft } from '../../lib/boxday/save.ts'
import BoxDay from '../../views/BoxDay.jsx'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const original = useStore.getState().S
const T0 = new Date('2026-12-20T12:00:00').getTime()
const TEXT = 'WOD : 2 x AMRAP 8´ - Rest 3´ btw amrap\nA) 10 Goblet Squat (24/16)\n10 Push-Ups *\nB) 10 Burpees\n1 Rope climb\n*Advanced: HSPU'
let root, el
const screen = () => document.querySelector('[data-box-clock]')
const btn = (text, from = document.body) => [...from.querySelectorAll('button')].find(b => b.textContent.includes(text))
const tap = (text, from) => act(() => { const b = btn(text, from); if (!b) throw new Error('no button ' + text); b.click() })
/** Seconds since the first work began. */
const at = sec => act(() => { vi.setSystemTime(T0 + 10_000 + sec * 1000); vi.advanceTimersByTime(250) })
const mount = () => act(() => { root = createRoot(el); root.render(<MemoryRouter><BoxDay /></MemoryRouter>) })

beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(T0); localStorage.clear()
  useStore.setState({ S: { ...original, sound: false, workouts: [], active: null } })
  keepDraft({ ...emptyDraft(), text: TEXT })
  el = document.createElement('div'); document.body.append(el); mount()
})
afterEach(() => { act(() => root.unmount()); el.remove(); vi.useRealTimers(); useStore.setState({ S: original }) })

it('runs A, the rest and B, and saves the rounds of each', () => {
  tap('Start the clock')
  expect(screen().textContent).toContain('Get ready')
  at(1)
  expect(screen().textContent).toContain('Goblet Squat')
  expect(screen().textContent).not.toContain('Burpees')
  tap('+1 round'); tap('+1 round'); tap('+1 round'); tap('Undo')
  expect(screen().textContent).toContain('2 rounds')
  // Scrolled down in A, the rest starts at its top.
  screen().scrollTop = 300
  at(490)
  expect(screen().scrollTop).toBe(0)
  // In the rest: what comes next, and the score of the one just done.
  expect(screen().querySelector('.cp-word').textContent).toBe('Rest')
  expect(screen().textContent).toContain('Burpees')
  expect(screen().textContent).not.toContain('Goblet Squat')
  expect(screen().querySelectorAll('.bx-ask')).toHaveLength(2)
  at(661)
  expect(screen().querySelector('.cp-word').textContent).toBe('B')
  tap('+1 round')
  at(1141)
  expect(screen().textContent).toContain('Time!')
  expect(screen().querySelectorAll('.bx-ask')).toHaveLength(4)
  tap('Done', screen())
  expect(screen()).toBeNull()
  tap('Save workout')
  const w = useStore.getState().S.workouts.at(-1)
  expect(w.entries.map(e => [e.id, e.sets.length])).toEqual([['1760', 2], ['0662', 2], ['1160', 1], ['0680', 1]])
  expect(JSON.stringify(w)).not.toContain('"run"')
})

it('comes back where it is after a reload, and a pause holds it', () => {
  tap('Start the clock')
  at(60)
  act(() => root.unmount())
  vi.setSystemTime(T0 + 10_000 + 500_000)
  mount()
  at(500)
  expect(screen().querySelector('.cp-word').textContent).toBe('Rest')
  tap('Pause')
  at(5000)
  expect(screen().querySelector('.cp-word').textContent).toBe('Paused')
  tap('Resume')
  at(5001)
  expect(screen().querySelector('.cp-word').textContent).toBe('Rest')
  tap('Go now')
  expect(screen().querySelector('.cp-word').textContent).toBe('B')
})

it('stopped in B asks for both, and before A leaves nothing', () => {
  tap('Start the clock')
  tap('Stop the clock')
  expect(screen()).toBeNull()
  expect(loadDraft().run).toBeUndefined()
  tap('Start the clock')
  at(700)
  tap('Stop the clock')
  expect(screen().textContent).toContain('Clock stopped')
  expect(screen().querySelectorAll('.bx-ask')).toHaveLength(4)
})

it('does not start over a workout in progress', () => {
  act(() => useStore.setState({ S: { ...useStore.getState().S, active: { id: 'w', name: 'x', start: T0, d: '2026-12-20', cur: 0, entries: [] } } }))
  tap('Start the clock')
  expect(screen()).toBeNull()
})
