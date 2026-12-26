// The clocks on their own (/clocks), outside any WOD. Each is a made-up part of a box's session with
// no movements, so times, pauses, a reload and a locked phone work as in lib/boxday/clock.ts.
// Nothing here goes to the history: only the last settings and the clock that is on are kept.
import type { Clock, Part } from './boxday/read.ts'
import type { Result } from './boxday/save.ts'
import type { Run } from './boxday/clock.ts'

export const KINDS = ['amrap', 'fortime', 'emom', 'onoff', 'tabata', 'countdown'] as const
export type Kind = typeof KINDS[number]
/** `clock`: shown as minutes and seconds, and kept in seconds. */
export interface Field { id: string; label: string; min: number; max: number; def: number; step: number; clock?: true; unit?: string; needs?: string }
export const FIELDS: Record<Kind, Field[]> = {
  amrap: [
    { id: 'min', label: 'Minutes', min: 1, max: 60, def: 12, step: 1 },
    { id: 'sets', label: 'Blocks', min: 1, max: 10, def: 1, step: 1 },
    { id: 'rest', label: 'Rest between blocks', min: 10, max: 600, def: 120, step: 10, clock: true, needs: 'sets' },
  ],
  fortime: [{ id: 'cap', label: 'Limit in minutes', min: 0, max: 120, def: 0, step: 1 }],
  emom: [
    { id: 'every', label: 'Each turn', min: 10, max: 600, def: 60, step: 5, clock: true },
    { id: 'turns', label: 'Turns', min: 1, max: 99, def: 10, step: 1 },
  ],
  onoff: [
    { id: 'on', label: 'Work', min: 5, max: 3600, def: 30, step: 5, clock: true },
    { id: 'off', label: 'Rest', min: 5, max: 600, def: 30, step: 5, clock: true },
    { id: 'rounds', label: 'Rounds', min: 2, max: 99, def: 10, step: 1 },
  ],
  tabata: [],
  countdown: [{ id: 'sec', label: 'Time', min: 10, max: 3600, def: 300, step: 10, clock: true }],
}
export type Settings = Partial<Record<Kind, Record<string, number>>>

/** What a kind is set to: each figure within its limits, or its default. */
export const settingsOf = (kind: Kind, cfg: Settings): Record<string, number> => Object.fromEntries(FIELDS[kind].map(f => {
  const n = cfg?.[kind]?.[f.id]
  return [f.id, typeof n === 'number' && Number.isFinite(n) ? Math.min(f.max, Math.max(f.min, Math.round(n))) : f.def]
}))

export function partOf(kind: Kind, cfg: Settings): Part {
  const v = settingsOf(kind, cfg) as Record<string, number>, n = kind === 'amrap' ? v.sets! : 1
  const clock: Clock = {
    amrap: (): Clock => ({ mode: 'amrap', cap: v.min! * 60, sets: 1, rest: n > 1 ? v.rest! : 0 }),
    fortime: (): Clock => ({ mode: 'fortime', rounds: 1, cap: v.cap! * 60 }),
    emom: (): Clock => ({ mode: 'every', every: v.every!, rounds: v.turns!, cap: 0 }),
    onoff: (): Clock => ({ mode: 'onoff', on: v.on!, off: v.off!, rounds: v.rounds!, cap: 0 }),
    tabata: (): Clock => ({ mode: 'onoff', on: 20, off: 10, rounds: 8, cap: 0 }),
    countdown: (): Clock => ({ mode: 'amrap', cap: v.sec!, sets: 1, rest: 0 }),
  }[kind]()
  // Several AMRAPs go by letter, as a box writes them.
  return { kind: 'wod', title: '', clock, blocks: Array.from({ length: n }, (_, i) => ({ label: n > 1 ? String.fromCharCode(65 + i) : '', moves: [], notes: [] })), notes: [], unread: [] }
}

/** The page's own state. `run.p`: the place in KINDS of the clock that is on. */
export interface Clocks { kind: Kind; cfg: Settings; run?: { p: number; run: Run }; res: Record<number, Result> }
const KEY = 'gym_clocks'
export function loadClocks(): Clocks {
  try {
    const x = JSON.parse(localStorage.getItem(KEY) || 'null')
    if (x && KINDS.includes(x.kind)) return { kind: x.kind, cfg: x.cfg || {}, res: x.res || {}, ...(KINDS[x.run?.p] && x.run.run ? { run: x.run } : {}) }
  } catch { /* as if there were none */ }
  return { kind: 'amrap', cfg: {}, res: {} }
}
export function keepClocks(c: Clocks): void { try { localStorage.setItem(KEY, JSON.stringify(c)) } catch { /* the page still has it */ } }
/** One clock at a time: they share the phone's alarm. */
export const dropClock = (): void => { const { run, ...c } = loadClocks(); if (run) keepClocks(c) }
