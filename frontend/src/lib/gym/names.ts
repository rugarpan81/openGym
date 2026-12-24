// What the gym wizard calls things, and why a plan is the way it is, in the app's language.
import { t } from '../i18n-core.ts'
import { zoneName, kitName } from '../wod/names.ts'
import type { Focus, GymDraft, GymGoal, GymLevel, Item, Place, SessionKey, Words } from './plan.ts'
import type { GymKit } from './pool.ts'
import { GYM } from './pool.ts'

export const goalName = (g: GymGoal): string => ({ muscle: t('Build muscle'), strength: t('Get stronger'), fatloss: t('Lose fat'), general: t('General fitness') }[g])
export const goalHint = (g: GymGoal): string => ({
  muscle: t('6 to 15 reps, close to your limit, and more weight as you grow.'),
  strength: t('Few reps with a lot of weight and long rests.'),
  fatloss: t('Weights to keep your muscle, with short rests. Losing fat depends above all on what you eat.'),
  general: t('A bit of everything at a steady pace, for feeling well.'),
}[g])
export const levelName = (l: GymLevel): string => ({ new: t('I am starting'), returning: t('Back after a break'), regular: t('I train regularly') }[l])
export const placeName = (p: Place): string => ({ gym: t('Full gym'), dumbbells: t('Dumbbells at home'), none: t('Nothing, just me'), own: t('I will pick it') }[p])
export const focusName = (f: Focus): string => ({ chest: t('Chest'), back: t('Back muscles'), shoulders: t('Shoulders'), arms: t('Arms'), glutes: t('Glutes'), legs: t('Legs') }[f])
export const gymKitName = (k: GymKit): string => (k === 'incline' ? t('Adjustable bench') : k === 'cable' ? t('Cables') : k === 'machine' ? t('Machines') : kitName(k))

export function sessionName(k: SessionKey, i: number): string {
  if (k.startsWith('full')) return t('Whole body {0}', 'ABCDEF'[i])
  const n = k.slice(-1)
  return ({ upper: t('Upper body {0}', n), lower: t('Lower body {0}', n), push: t('Push {0}', n), pull: t('Pull {0}', n), legs: t('Legs {0}', n) } as Record<string, string>)[k.slice(0, -1)]!
}
const PLAN: Record<GymGoal, () => string> = {
  muscle: () => t('Gym: build muscle'), strength: () => t('Gym: get stronger'), fatloss: () => t('Gym: lose fat'), general: () => t('Gym: general fitness'),
}
/** The names a plan is saved with. `when`: its date, so the folders of two plans are told apart. */
export const planWords = (d: GymDraft, when: string): Words => ({
  name: PLAN[d.ask.goal](), folder: `${PLAN[d.ask.goal]()} · ${when}`.slice(0, 40), session: sessionName,
  note: t('Pick a weight that leaves you about 3 more reps the first time. When every set reaches the top of its range, the app raises it.'),
})

/** "3 × 8–12", "3 × 8–12 per side", "3 × 30 s" */
export function itemText(x: Item): string {
  const k = GYM[x.id]?.side ? 2 : 1
  const what = x.sec ? `${x.sets} × ${x.sec} s` : `${x.sets} × ${x.repsMin! / k}–${x.reps! / k}`
  return k === 2 ? t('{0} per side', what) : what
}
export const restText = (sec: number): string => t('{0} s rest', sec)

/** Why this plan and not another, a line each. */
export function whyPlan(d: GymDraft): string[] {
  const a = d.ask
  const kind = d.sessions[0]!.key.slice(0, -1)
  const same = d.sessions.every(s => s.key.startsWith('full'))
  return [
    same ? t('The whole body in every session, so each muscle works several times a week.')
      : kind === 'push' ? t('Push, pull and legs, twice each: a lot of days with a rest for every muscle.')
      : a.days.length === 5 ? t('Upper body, lower body, push, pull and legs: every muscle works twice.')
      : t('Upper body and lower body in turns: each one works twice a week.'),
    goalHint(a.goal),
    a.level === 'new' ? t('Fewer sets and exercises that are easy to learn. You have time to do more.')
      : a.level === 'returning' ? t('The first weeks are easy on purpose: your body needs them after the break.') : '',
    t('8 weeks. Each one asks a little more of you, and weeks 4 and 8 are lighter.'),
    a.zones.length ? t('Without the exercises that load: {0}. This is not medical advice: if something hurts, stop and have it looked at.', a.zones.map(z => zoneName(z)).join(', ').toLowerCase()) : '',
  ].filter(Boolean)
}
