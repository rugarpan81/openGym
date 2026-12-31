// The days noted as away from the box (away.ts). On its own, with nothing imported, because the
// day plan (lib/history/day-plan.ts) reads it for every date and every screen.
type Trip = { from?: unknown; back?: unknown } | null | undefined
const holds = (x: Trip, iso: string): boolean => !!x && typeof x.from === 'string' && iso >= x.from && (typeof x.back !== 'string' || iso < x.back)

/** Whether `iso` is away: in the trip noted now, or in the last one. */
export function awayOn(S: unknown, iso: string): boolean {
  const w = (S as { wod?: { away?: Trip; back?: Trip } | null } | null | undefined)?.wod
  return holds(w?.away, iso) || (!!w?.back?.back && holds(w.back, iso))
}
