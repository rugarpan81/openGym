// How soft a return is, by the days in a row without training. One rule for the running cycle
// (cycle.ts) and for the advice after days away (away.ts).
//
//   more than `backDays` (10)   a week with `backEase` % (20) off
//   more than 21                a week with 30 % off, then one with 15 % off
import type { ISODate } from '../../types/model.ts'
import type { Prefs, WodDoc } from './types.ts'

export const LONG_BREAK = 21
export const LONG_EASE = 30
export const LONG_NEXT = 15
export const easeFor = (p: Prefs, gap: number): number => (gap > LONG_BREAK ? LONG_EASE : gap > p.backDays ? p.backEase : 0)

const dayNo = (iso: ISODate): number => Math.round(new Date(iso + 'T12:00:00').getTime() / 86400000)
/** The break that still counts today, open or trained after in the last two weeks: its days, and the % it takes off now. */
export function lastBreak(S: WodDoc, p: Prefs, today: ISODate): { gap: number; ease: number } | null {
  const now = dayNo(today)
  const days = [...new Set(S.workouts.filter(w => w.d && w.d <= today).map(w => dayNo(w.d!)))].sort((a, b) => a - b)
  if (!days.length) return null
  let best: { gap: number; ease: number } | null = null
  ;[...days.slice(1), now].forEach((end, i) => {
    const gap = end - days[i]!, since = now - end
    const ease = since < 7 ? easeFor(p, gap) : since < 14 && gap > LONG_BREAK ? LONG_NEXT : 0
    if (ease && (!best || ease > best.ease)) best = { gap, ease }
  })
  return best
}
