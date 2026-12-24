// What the cycle that ended says about the next one: fewer days when a good part of the sessions was
// lost, another day when it was all easy, a shorter cycle when it was left halfway. Read off the
// line the cycle left (S.wod.past) and its workouts, never stored, and only ever proposed.
import type { ISODate, Workout } from '../../types/model.ts'
import { DAYS, MINUTES, WEEKS } from './engine.ts'
import { EASY, HARD, feelOf } from './adapt.ts'
import type { PastCycle, WodDoc, WodState } from './types.ts'

/** Below this share of the sessions, the plan did not fit the week. */
const FEW = 0.6
const MOST = 0.9
/** Sessions planned, or rated, before they say anything. */
const ENOUGH = 4
/** A cycle that ended longer ago says little about now. */
const OLD_DAYS = 90
/** Under this a session has no strength block: never proposed. */
const MIN_MINUTES = 45
const MAX_DAYS = 5

export type Why =
  | { k: 'days'; because: 'missed' | 'hard' | 'easy'; to: number; n: number; of: number; perWeek: number }
  | { k: 'minutes'; because: 'missed' | 'hard'; to: number; n: number; of: number }
  | { k: 'weeks'; to: number; ran: number; of: number }
  | { k: 'same'; n: number; of: number }
export interface NextCycle { change: { days?: number; minutes?: number; weeks?: number }; why: Why[] }

const ridsOf = (w: Workout): string[] => (Array.isArray(w.routineIds) ? w.routineIds : w.routineId ? [w.routineId] : []).map(String)
const daysAgo = (d: ISODate, today: ISODate): number => (new Date(today + 'T12:00:00').getTime() - new Date(d + 'T12:00:00').getTime()) / 86400000

/** The sessions that were due and the weeks that were run. Null for an old line that cannot tell. */
function ranOf(p: PastCycle): { due: number; ran: number } | null {
  if (p.due != null && p.ran != null) return { due: p.due, ran: p.ran }
  return p.done === p.total ? { due: p.total, ran: p.weeks } : null
}

/** What to change in the next cycle and why, or null when the last one says nothing. */
export function nextCycle(S: WodDoc, w: WodState, today: ISODate): NextCycle | null {
  const p = w.past[0]
  if (!p || w.cycle || daysAgo(p.endedOn, today) > OLD_DAYS) return null
  const run = ranOf(p)
  if (!run || run.due < ENOUGH || !run.ran) return null
  const { due, ran } = run
  const minutes = p.minutes ?? w.last?.minutes
  const rate = p.done / due
  const felt = (S.workouts || []).filter(x => ridsOf(x).some(id => id.startsWith(`wod-${p.id}-`))).map(x => feelOf(x, w.feels)).filter((f): f is number => f != null)
  const hard = felt.filter(f => f >= HARD).length
  const easy = felt.filter(f => f === EASY).length
  const most = (n: number): boolean => felt.length >= ENOUGH && n * 2 > felt.length
  const perWeek = Math.round(p.done / ran * 10) / 10
  const shorter = minutes == null ? undefined : [...MINUTES].reverse().find(m => m < minutes && m >= MIN_MINUTES)

  const why: Why[] = []
  // One change of load at a time, the plainest reason first.
  if (rate < FEW) {
    if (p.days > DAYS[0]!) why.push({ k: 'days', because: 'missed', to: Math.max(DAYS[0]!, Math.min(p.days - 1, Math.ceil(p.done / ran))), n: p.done, of: due, perWeek })
    else if (shorter) why.push({ k: 'minutes', because: 'missed', to: shorter, n: p.done, of: due })
  } else if (most(hard)) {
    if (p.days > 3) why.push({ k: 'days', because: 'hard', to: p.days - 1, n: hard, of: felt.length, perWeek })
    else if (shorter) why.push({ k: 'minutes', because: 'hard', to: shorter, n: hard, of: felt.length })
  } else if (rate >= MOST && most(easy) && p.days < MAX_DAYS) why.push({ k: 'days', because: 'easy', to: p.days + 1, n: p.done, of: due, perWeek })

  // Left at half of it or before: one that ends about where this one did.
  const weeks = ran * 2 <= p.weeks ? WEEKS.find(x => x >= ran && x < p.weeks) : undefined
  if (weeks) why.push({ k: 'weeks', to: weeks, ran, of: p.weeks })

  if (!why.length) return rate >= FEW && !most(hard) ? { change: {}, why: [{ k: 'same', n: p.done, of: due }] } : null
  return { change: Object.fromEntries(why.flatMap(x => (x.k === 'same' ? [] : [[x.k, x.to]]))), why }
}
