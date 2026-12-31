// Every way to a plan, in one list: the same one from Home, the Start picker and Plan.
import { useStore } from '../store/useStore.js'
import { t } from '../lib/i18n.js'
import { uid } from '../lib/format.ts'
import { DEFAULT_GLYPH } from '../lib/glyphs.js'
import { closeThenNav, nav, onSheetEntry } from '../lib/nav.js'
import { menuSheet, starterPlanSheet } from '../sheets.jsx'
import { routineSources } from '../lib/session-routines.js'
import { boxDaysSheet } from './wod/Mixed.jsx'
import { routineFromWorkoutSheet } from './RoutineFromWorkout.jsx'

// The page takes the menu's history entry (lib/nav.js), and its back button returns to where the menu was opened.
const go = to => nav(to, { replace: onSheetEntry(), state: { from: String(globalThis.location?.hash || '').slice(1) || '/home' } })

/** An empty routine, opened in its editor. */
export function newRoutine(open = go) {
  const r = { id: uid(), name: t('New routine'), emoji: DEFAULT_GLYPH, ex: [] }
  useStore.getState().update(s => { s.routines.push(r) })
  open('/plan/r/' + r.id)
}

export const planWays = S => [
  { icon: 'clipboard', label: t('I go to a box'), sub: t('Paste the WOD of each day and, if you like, train on your own on the others.'), onClick: () => boxDaysSheet(close => closeThenNav(close, '/home')) },
  { icon: 'dumbbell', label: t('Gym'), sub: t('8 weeks from a few questions: goal, days, time and what you have.'), onClick: () => go('/plan/gym/new') },
  { icon: 'kettlebell', label: t('WOD'), sub: t('4 to 12 weeks written for your kit, your level and your time.'), onClick: () => go(S.wod?.cycle ? '/plan/wod' : '/plan/wod/new') },
  { icon: 'pencil', label: t('My own plan'), sub: t('Starts an empty routine: you pick the exercises.'), onClick: () => newRoutine() },
  { icon: 'note', label: t('Load starter plan'), onClick: starterPlanSheet },
  { icon: 'calendar', label: t('My plans'), sub: t('The one you follow, the ones on hold and ready-made programmes.'), onClick: () => go('/plan/programmes') },
  routineSources(S.workouts, 1).length > 0 && { icon: 'history', label: t('Routine from a past workout'), onClick: () => routineFromWorkoutSheet(id => go('/plan/r/' + id)) },
].filter(Boolean)

export const createPlanSheet = () => menuSheet({ title: t('How do you want to train?'), items: planWays(useStore.getState().S) })
