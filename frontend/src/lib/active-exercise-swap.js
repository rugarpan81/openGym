import { supersetUnits, unitOf } from './history.ts'
import { hasCompletedWork, modeForEntry } from './workout-model.ts'

function hasLoggedSet(entry) {
  return Array.isArray(entry?.sets) && entry.sets.some(hasCompletedWork)
}

/**
 * In a saved workout being edited, another exercise is a correction: the sets were done, under the
 * wrong name. They stay, and what belonged to the old exercise goes. False when that is not the case.
 */
export const relabelsSaved = (active, index) => active?.editingWorkoutId != null && hasLoggedSet(active.entries?.[index])
export function relabelSavedExercise(active, index, id) {
  const { target, plan, planned, carried, n, brand, muscleSnapshot, muscleWeights, mv, ...kept } = active.entries[index]
  const { id: _id, bodyweight, assisted, subs, subCfg, ...asked } = target || {}
  const mode = modeForEntry(active.entries[index])
  active.entries[index] = {
    ...kept, id,
    // The rows are what they were (metres, seconds), whatever the new exercise usually counts.
    target: { ...asked, ...(mode ? { mode } : {}) },
    swapFrom: [...(Array.isArray(kept.swapFrom) ? kept.swapFrom : []), active.entries[index].id],
  }
  active.cur = index
}

/**
 * Swap one exact active-workout occurrence.
 *
 * Unlogged occurrences are replaced in place. Logged results are never relabelled: after explicit
 * confirmation, the replacement is inserted beside the original. A logged group member also
 * requires an explicit choice to keep the replacement in the group or detach it after the group.
 */
export function swapActiveExercise(active, index, replacement, {
  loggedConfirmed = false,
  groupDisposition
} = {}) {
  if (!active || !Array.isArray(active.entries) || !replacement || index < 0 || index >= active.entries.length) return null

  const current = active.entries[index]
  if (!hasLoggedSet(current)) {
    const metadata = Object.fromEntries(Object.entries(current).filter(([key]) => (
      !['id', 'target', 'plan', 'planned', 'carried', 'sets', 'sg'].includes(key)
    )))
    active.entries[index] = {
      ...metadata, ...replacement, ...(current.sg ? { sg: current.sg } : {}),
      // What the slot was before, kept to the end of the session and into the saved workout: the
      // replacement did the slot's job, so lib/leftovers.js must not offer the original next time.
      swapFrom: [...(Array.isArray(current.swapFrom) ? current.swapFrom : []), current.id],
    }
    active.cur = index
    return { inserted: false, index }
  }

  if (!loggedConfirmed) return { needsConfirmation: true, grouped: !!current.sg, index }
  if (current.sg && !['keep', 'detach'].includes(groupDisposition)) {
    return { needsConfirmation: true, grouped: true, index }
  }

  const unit = unitOf(supersetUnits(active.entries), index)
  const keepGroup = current.sg && groupDisposition === 'keep'
  const insertAt = keepGroup ? index + 1 : (unit.length > 1 ? unit.at(-1) + 1 : index + 1)
  active.entries.splice(insertAt, 0, {
    ...replacement,
    // A swap does not change which routine the slot belongs to — carry its `rid` the same
    // way `sg` is carried, so a combined session's WorkoutDetail groups stay contiguous.
    ...(current.rid ? { rid: current.rid } : {}),
    ...(keepGroup ? { sg: current.sg } : {})
  })
  active.cur = insertAt
  return { inserted: true, index: insertAt }
}
