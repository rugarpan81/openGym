// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { useStore, DEF } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import GymNew from './Gym.jsx'
import StartAsk from './StartAsk.jsx'
import GymCard from '../components/gym/GymCard.jsx'
import { askStart, gymNow } from '../lib/gym/plan.ts'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
let host, root, where
const Where = () => { where = useLocation().pathname; return null }
const S = () => useStore.getState().S
const button = text => [...host.querySelectorAll('button')].find(b => b.textContent.trim().startsWith(text) || b.getAttribute('aria-label') === text)
const click = text => act(() => { const b = button(text); if (!b) throw new Error('no button ' + text); b.click() })
const mount = (el, at = '/x') => act(() => { root.render(<MemoryRouter initialEntries={[at]}><Where /><Routes><Route path="/x" element={el} /><Route path="*" element={null} /></Routes></MemoryRouter>) })

beforeEach(() => {
  useStore.setState({ S: JSON.parse(JSON.stringify(DEF)) })
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(() => { act(() => root.unmount()); host.remove(); vi.restoreAllMocks() })

describe('the gym wizard', () => {
  it('writes a plan from the answers and starts it', () => {
    mount(<GymNew />)
    click('4')
    click('Knees')
    click('Write my plan')
    expect(host.querySelectorAll('.gym-line').length).toBeGreaterThan(12)
    expect(S().routines).toEqual([])
    click('Start this plan')
    expect(where).toBe('/home')
    expect(S().routines).toHaveLength(4)
    expect(gymNow(S())).toMatchObject({ week: 1, weeks: 8 })
    expect(S().gym.last).toMatchObject({ days: [1, 2, 4, 5], zones: ['knee'] })
  })
  it('asks before taking the place of the plan you have', () => {
    const ask = vi.spyOn(useUI.getState(), 'openSheet')
    useStore.setState({ S: { ...S(), routines: [{ id: 'mine', name: 'Mine', ex: [] }], week: { 2: ['mine'] } } })
    mount(<GymNew />)
    click('Write my plan')
    click('Start this plan')
    expect(S().week).toEqual({ 2: ['mine'] })
    expect(S().routines).toHaveLength(1)
    expect(ask).toHaveBeenCalled()
  })
  it('does not start in the middle of a workout', () => {
    mount(<GymNew />)
    click('Write my plan')
    act(() => { useStore.setState({ S: { ...S(), active: { id: 'a', entries: [] } } }) })
    click('Start this plan')
    expect(S().routines).toEqual([])
  })
})

it('the first question leads to each way of training, and is not asked again', () => {
  for (const [text, to] of [['Gym', '/plan/gym/new'], ['WOD', '/plan/wod/new'], ['My own plan', '/plan'], ['Not now', '/home']]) {
    useStore.setState({ S: JSON.parse(JSON.stringify(DEF)) })
    act(() => root.unmount())
    root = createRoot(host)
    mount(<StartAsk />)
    click(text)
    expect(where).toBe(to)
    expect(askStart(S())).toBe(false)
  }
})

it('who goes to a box ticks the days, and only saving them answers the question', () => {
  mount(<StartAsk />)
  click('I go to a box')
  expect(askStart(S())).toBe(true)
  const sheet = useUI.getState().sheets.at(-1)
  act(() => root.unmount()); root = createRoot(host)
  mount(sheet.render(() => useUI.getState().closeSheet(sheet.id)))
  expect(host.textContent).toContain('Tick the days you go')
  click('Mo'); click('We'); click('Save')
  expect(S().wod.mix.box).toEqual([1, 3])
  expect(askStart(S())).toBe(false)
  expect(useUI.getState().sheets.some(x => x.id === sheet.id)).toBe(false)
})

it('Home offers what comes next only once the eight weeks are over', () => {
  mount(<GymNew />)
  click('Write my plan')
  click('Start this plan')
  act(() => root.unmount())
  root = createRoot(host)
  mount(<GymCard />)
  expect(host.querySelector('[data-gym-card]')).toBeNull()
  act(() => { useStore.setState({ S: { ...S(), programme: { ...S().programme, startedOn: '2020-01-06' } } }) })
  expect(host.querySelector('[data-gym-card]')).toBeTruthy()
  click('Run it again')
  expect(gymNow(S())).toMatchObject({ week: 1, done: false })
  expect(host.querySelector('[data-gym-card]')).toBeNull()
})
