// @vitest-environment happy-dom
// The clocks on their own: set, started, and nothing left in the history.
import { makeAwaySession, setAway } from '../lib/wod/away.ts'
import { setMixed } from '../lib/wod/mixed.ts'
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { emptyDraft, keepDraft } from '../lib/boxday/save.ts'
import Clocks from './Clocks.jsx'
import Plan from './Plan.jsx'
import Home from './Home.jsx'
import { draftCycle, startCycle, wodOf } from '../lib/wod/cycle.ts'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const original = useStore.getState().S
const T0 = new Date('2026-12-21T12:00:00').getTime()
let root, el
const screen = () => document.querySelector('[data-box-clock]')
const btn = text => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === text || b.getAttribute('aria-label') === text)
const tap = text => act(() => { const b = btn(text); if (!b) throw new Error('no button ' + text); b.click() })
const at = sec => act(() => { vi.setSystemTime(T0 + 10_000 + sec * 1000); vi.advanceTimersByTime(250) })
const mount = (View = Clocks) => act(() => { root = createRoot(el); root.render(<MemoryRouter><View /></MemoryRouter>) })

beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(T0); localStorage.clear()
  useStore.setState({ S: { ...structuredClone(original), sound: false, workouts: [], active: null } })
  el = document.createElement('div'); document.body.append(el)
})
afterEach(() => { act(() => root.unmount()); el.remove(); vi.useRealTimers(); useStore.setState({ S: original }) })

it('runs an AMRAP of several blocks, counts its rounds and saves no workout', () => {
  mount()
  tap('Increase Blocks')
  tap('Start the clock')
  at(1)
  expect(screen().querySelector('.cp-word').textContent).toBe('A')
  tap('+1 round'); tap('+1 round')
  at(12 * 60 + 5)
  expect(screen().querySelector('.cp-word').textContent).toBe('Rest')
  at(26 * 60 + 1)
  expect(screen().textContent).toContain('A · 2 rounds')
  expect(screen().querySelector('.bx-ask')).toBeNull()
  tap('Done')
  expect(screen()).toBeNull()
  expect(useStore.getState().S.workouts).toEqual([])
  expect(btn('Start the clock')).toBeTruthy()
})

it('counts down by its name, and comes back after a reload', () => {
  mount()
  tap('Countdown'); tap('Start the clock')
  at(60)
  act(() => root.unmount()); mount()
  at(61)
  // Its name is at the top, once.
  expect(screen().querySelector('.cp-top-t').textContent).toBe('Countdown')
  expect(screen().querySelector('.cp-word').textContent).toBe('')
  expect(screen().querySelector('.cp-time').textContent).toBe('3:59')
  tap('Close'); tap('Stop the clock')
  expect(btn('Tabata')).toBeTruthy()
})

it('does not start over the clock of the box’s WOD', () => {
  keepDraft({ ...emptyDraft(), text: 'WOD: AMRAP 8', run: { p: 0, run: {} } })
  mount(); tap('Start the clock')
  expect(screen()).toBeNull()
  expect(useUI.getState().toastMsg).toContain('Finish it first')
})

const withCycle = () => useStore.getState().update(s => { startCycle(s, draftCycle(wodOf(s), { goal: 'general', weeks: 4, days: 3, minutes: 60, seed: 1 })) }, false)
it('Home asks what to do today in a mixed week, and says box on a box day', () => {
  withCycle(); useStore.getState().update(s => { setMixed(s, []) }, false); mount(Home)
  const card = () => document.querySelector('[data-mixed-card]').textContent
  expect(card()).toContain('What are you doing today?')
  expect(document.querySelector('[data-wod-card]')).toBeNull()
  act(() => useStore.getState().update(s => { setMixed(s, [0, 1, 2, 3, 4, 5, 6]) }, false))
  expect(card()).toContain('Box day')
  tap('I am not going today')
  expect(card()).toContain('What are you doing today?')
})
it('Home says the cycle’s session of today once', () => {
  withCycle(); mount(Home)
  expect(document.querySelectorAll('[data-wod-card] .btn')).toHaveLength(1)
  expect(document.querySelector('[data-tour="today"]')).toBeNull()
  // its week is on the cycle's page: here, the calendar's
  expect(document.querySelectorAll('.week .wday')).toHaveLength(7)
  expect(btn('Choose a different workout')).toBeTruthy()
  expect(document.querySelector('[data-box-link]').textContent).toContain('Create plan')
})
it('Plan never offers to take the week from the cycle', () => {
  withCycle(); mount(Plan)
  expect(el.textContent).toContain('WOD cycle')
  expect(el.textContent).not.toContain('Externally managed')
  expect(btn('Use this rotation')).toBeUndefined()
  expect(btn('Open the cycle')).toBeTruthy()
})
it('Home offers a session away from the box, and the plan back on the return', () => {
  withCycle(); useStore.getState().update(s => { setAway(s, { from: '2026-12-21', back: null, why: null }) }, false); mount(Home)
  expect(document.querySelector('[data-away-card]').textContent).toContain('No day back yet')
  expect(document.querySelector('[data-wod-card]')).toBeNull()
  act(() => useStore.getState().update(s => { makeAwaySession(s, { minutes: 30, kit: { items: ['wall'], u: 'kg' } }) }, false))
  tap('I am back')
  expect(document.querySelector('[data-away-card]')).toBeNull()
  expect(document.querySelector('[data-wod-card]')).not.toBeNull()
})
it('Home gives the advice of the return until it is read', () => {
  useStore.getState().update(s => {
    s.workouts = [{ id: 'w', d: '2026-12-05', start: 1, end: 2, name: 'x', entries: [] }]
    s.wod = { ...s.wod, back: { from: '2026-12-06', back: '2026-12-21', why: null } }
  }, false)
  mount(Home)
  const card = () => document.querySelector('[data-back-card]')
  expect(card().textContent).toContain('15 days away · no training')
  expect(card().textContent).toContain('take 20% off')
  tap('Got it')
  expect(card()).toBeNull()
})
