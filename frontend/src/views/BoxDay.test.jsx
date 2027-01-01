// @vitest-environment happy-dom
// The note of a box's session: a line an exercise, and what there is to put right inside it.
import { afterEach, beforeEach, expect, it } from 'vitest'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { useStore, DEF } from '../store/useStore.js'
import BoxResults from '../components/boxday/BoxResults.jsx'
import { buildBoxWorkout, emptyDraft, keepDraft } from '../lib/boxday/save.ts'
import BoxDay from './BoxDay.jsx'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
let host, root
const open = text => { keepDraft({ ...emptyDraft(), text }); act(() => root.render(<MemoryRouter><BoxDay /></MemoryRouter>)) }
const lines = () => [...host.querySelectorAll('.bday-line')]
const say = () => lines().map(l => [l.querySelector('.bday-n')?.textContent, l.querySelector('.bday-t').firstChild.textContent].join(' '))
const fields = () => lines().map(l => l.querySelectorAll('input').length)
const tap = i => act(() => lines()[i].querySelector('.bday-main').click())
const chip = name => act(() => [...host.querySelectorAll('.bday-opts button')].find(b => b.textContent === name).click())

beforeEach(() => {
  useStore.setState({ S: JSON.parse(JSON.stringify(DEF)) })
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(() => { act(() => root.unmount()); host.remove(); localStorage.clear() })

it('says in a line what will be filed, and opens the choices on a tap', () => {
  open('WOD: 3 rounds for time\nCash in: 1000 m Row - Ski (X2 Bikeerg)\nThen\n21 Synchro Wall Ball (1:1)\n10 Synchro Clean and Jerk - Barra/DB\n(50/35) (22,5/15)\n12 Synchro Burpees')
  expect(say()).toEqual(['500 m Row', '11 Synchro Wall Ball', '5 Synchro Clean and Jerk Barra', '5 Synchro Clean and Jerk DB', '12 Synchro Burpees'])
  expect(fields()).toEqual([0, 0, 0, 0, 0])
  expect(host.querySelector('.bday-opts')).toBe(null)
  tap(0)
  expect(lines()[0].querySelector('.bday-main').getAttribute('aria-expanded')).toBe('true')
  chip('Bikeerg')
  expect(say()[0]).toBe('1,000 m Bikeerg')
  expect(fields()).toEqual([1, 0, 0, 0, 0])
  tap(0)
  tap(2)
  expect(host.querySelector('.bday-opts')).toBe(null)
})
it('shows what goes before the rounds, what is in them and what comes after', () => {
  const text = 'WOD: 3 rounds for time\nCash in: 1000 m Row\nThen\n10 Burpees\n12 Pull ups\nCash out: 400 m Run'
  const heads = el => [...el.querySelectorAll('.bday-turn')].map(x => [x.textContent, x.parentElement.querySelectorAll('.bday-line').length])
  open(text)
  expect(heads(host)).toEqual([['Cash in', 1], ['3 rounds', 2], ['Cash out', 1]])
  const w = buildBoxWorkout(useStore.getState().S, { ...emptyDraft(), text, res: { 0: { done: true, sec: 600 } } }, { name: 'WOD', d: '2026-12-20', min: 30 }).workout
  act(() => root.render(<BoxResults w={w} rows={() => null} all={null} />))
  expect([...host.querySelectorAll('.bday-res-b')].map(x => x.textContent)).toEqual(['Cash in1,000 m Row', '3 rounds10 Burpees + 12 Pull ups', 'Cash out400 m Run'])
  open('WOD: 3 rounds for time\n10 Burpees')
  expect(heads(host)).toEqual([])
})
it('keeps in sight the field of what only they know', () => {
  open('Strength: 5 sets\n5 Front squat\n\nWOD: AMRAP 10\n10 Burpees\nMax Pull ups')
  expect(fields()).toEqual([1, 0, 1])
})
