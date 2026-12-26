// @vitest-environment happy-dom
// The clock of a pasted part on the page (views/BoxDay.jsx), and what it leaves in the history.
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
const word = () => screen().querySelector('.cp-word').textContent
const board = text => { act(() => root.unmount()); keepDraft({ ...emptyDraft(), text }); mount() }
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

it('an EMOM goes minute by minute and says what is next', () => {
  board('WOD: EMOM 6\nA) 10 Burpees\nB) 10 Goblet Squat (24/16)\nC) Rest')
  tap('Start the clock')
  at(1)
  expect([word(), screen().textContent.includes('Interval 1 of 6'), btn('+1 round', screen())]).toEqual(['A', true, undefined])
  expect([...screen().querySelectorAll('.bx-list')].map(x => x.textContent.includes('Burpees'))).toEqual([true, false])
  at(61)
  expect(word()).toBe('B')
  expect(screen().textContent).toContain('Up next · Rest')
  at(121)
  expect([word(), screen().querySelectorAll('.bx-list').length, btn('Go now', screen())]).toEqual(['Rest', 1, undefined])
  at(200)
  tap('Stop the clock')
  tap('Done', screen())
  expect(loadDraft().res[0].rounds).toBe(1)
  tap('Save workout')
  expect(useStore.getState().S.workouts.at(-1).entries.map(e => e.sets.length)).toEqual([1, 1])
})

it('a "for time" counts up, and its time is the result', () => {
  board('WOD: 3 rounds for time, cap 12´\n10 Burpees\n10 Goblet Squat (24/16)')
  tap('Start the clock')
  at(65)
  expect(screen().querySelector('.cp-time').textContent).toBe('1:05')
  expect(screen().textContent).toContain('10:55 left on the clock')
  tap('Finished', screen())
  expect(loadDraft().res[0]).toMatchObject({ done: true, sec: 65 })
  // Tapped by mistake: it never stopped.
  tap('Not finished yet')
  expect(loadDraft().res[0].done).toBeUndefined()
  at(100)
  tap('Finished', screen())
  tap('Done', screen())
  tap('Save workout')
  const w = useStore.getState().S.workouts.at(-1)
  expect([w.box.parts[0].res, w.entries.map(e => e.sets.length)]).toEqual([{ done: true, sec: 100 }, [3, 3]])
})

it('work and rest goes movement by movement', () => {
  board('WOD: 2 rounds (30″ ON x 10″ OFF)\nBurpees\nGoblet Squat')
  tap('Start the clock')
  at(1)
  expect([word(), screen().textContent.includes('Interval 1 of 4'), screen().textContent.includes('Up next')]).toEqual(['Work', true, true])
  at(31)
  expect([word(), screen().textContent.includes('Interval 1 of 4'), screen().textContent.includes('Burpees'), screen().textContent.includes('Goblet Squat')]).toEqual(['Rest', true, false, true])
  at(151)
  expect(loadDraft().res[0].rounds).toBe(2)
})

it('a "for time" cut by its cap asks how far it got', () => {
  board('WOD: 3 rounds for time, cap 12´\n10 Burpees\n10 Goblet Squat (24/16)')
  tap('Start the clock')
  at(721)
  expect(screen().textContent).toContain('How far did you get?')
  expect(screen().querySelectorAll('.bx-ask')).toHaveLength(2)
  expect(loadDraft().res[0].done).toBe(false)
})

it('AMRAPs of different lengths, with a rest between, are one clock and a score each', () => {
  board('WOD:\nAMRAP 5´\n10 Burpees\nRest 2´\nAMRAP 8´\n10 Goblet Squat (24/16)')
  tap('Start the clock')
  at(1)
  expect([word(), screen().textContent.includes('AMRAP 5:00 / 8:00')]).toEqual(['AMRAP 1', true])
  tap('+1 round')
  at(301)
  expect([word(), screen().textContent.includes('Up next · AMRAP 2 · 8:00')]).toEqual(['Rest', true])
  at(421)
  expect([word(), screen().querySelector('.cp-time').textContent]).toEqual(['AMRAP 2', '7:59'])
  tap('+1 round')
  at(901)
  tap('Done', screen())
  tap('Save workout')
  const w = useStore.getState().S.workouts.at(-1)
  expect([w.box.parts[0].res.scores.map(s => s.rounds), w.entries.map(e => e.sets.length)]).toEqual([[1, 1], [1, 1]])
})
