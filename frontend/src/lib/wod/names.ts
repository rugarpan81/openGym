// What openGym WOD calls things, in the app's language: Spanish has its own names, every other
// language shows the English ones a box writes on its whiteboard anyway.
import { getLang, t } from '../i18n-core.ts'
import { MOVE, LIFT, SKILLS, WARM, COOL } from './moves.ts'
import { BENCH, asNamed } from './bench.ts'
import type { Dose, Goal, KitKey, Level, Session, SessionType, Skill, Wod, Zone, Lift } from './types.ts'

const es = (): boolean => getLang() === 'es' || getLang().startsWith('es-')
export const pick = (x: { en: string; es: string } | undefined, k = ''): string => (!x ? k : es() ? x.es : x.en)
export const moveName = (k: string): string => pick(MOVE[k], k)
export const liftName = (k: string): string => pick(LIFT[k], k)
/** Whatever a swap names: a lift of the strength block or a movement. */
export const anyName = (k: string): string => pick(MOVE[k] || LIFT[k], k)
export const skillName = (sk: Skill): string => pick(SKILLS.find(x => x.sk === sk), sk)
export const drillName = (id: string): string => pick(WARM.find(x => x.id === id) || COOL.find(x => x.id === id), id)

export const goalName = (g: Goal): string => ({ general: t('General fitness'), strength: t('Strength'), endurance: t('Endurance'), gymnastics: t('Gymnastics') }[g])
export const levelName = (l: Level): string => ({ beginner: t('Beginner'), scaled: t('Scaled'), rx: 'Rx' }[l])
export const typeName = (x: SessionType): string => ({ strength: t('Strength'), gym: t('Skills'), oly: t('Olympic lifts'), engine: t('Endurance'), mixed: t('Mixed') }[x])
export const zoneName = (z: Zone): string => ({ shoulder: t('Shoulders'), wrist: t('Wrists'), back: t('Lower back'), hip: t('Hips'), knee: t('Knees'), ankle: t('Ankles') }[z])
export const kitName = (k: KitKey): string => ({
  barbell: t('Barbell and plates'), rack: t('Squat rack'), bench: t('Flat bench'), dumbbell: t('Dumbbells'), kettlebell: t('Kettlebells'), pullup: t('Pull-up bar'), rings: t('Rings'), dips: t('Dip bars'), box: t('Box'),
  jumprope: t('Skipping rope'), climbrope: t('Climbing rope'), wallball: t('Wall ball'), rower: t('Rower'), airbike: t('Air bike'), skierg: 'SkiErg', sandbag: t('Sandbag'), band: t('Bands'), wall: t('Free wall'), run: t('Room to run'),
}[k])
export const markName = (l: Lift): string => ({ backsquat: t('Back squat'), frontsquat: t('Front squat'), deadlift: t('Deadlift'), press: t('Strict press'), pushpress: t('Push press'), bench: t('Bench press'), clean: t('Clean'), snatch: t('Snatch') }[l])

/** "12", "400 m", "40 s" */
export const doseText = (d: Dose): string => { const u = MOVE[d.k]?.u; return u === 'm' ? `${d.n} m` : u === 'sec' ? `${d.n} s` : String(d.n) }
/** "Cindy", or "Cindy, adapted" when it was made to fit. */
export const benchName = (w: Wod): string => { const n = pick(BENCH[w.bench || ''], w.bench); return asNamed(w) || w.bench === 'base' || w.bench === 'bells' || w.bench === 'row' ? n : t('{0}, adapted', n) }
/** "AMRAP 12 min", "21-15-9 for time, 9 min cap", with a benchmark's name before it. */
export const wodTitle = (w: Wod): string => (w.bench ? `${benchName(w)} · ${clockTitle(w)}` : clockTitle(w))
export function clockTitle(w: Wod): string {
  if (w.mode === 'amrap') return t('AMRAP {0} min', Math.round(w.cap! / 60))
  if (w.mode === 'emom') return t('EMOM {0} min', w.count)
  if (w.mode === 'intervals') return w.work === 20 && w.rest === 10 ? t('Tabata, {0} min', w.min) : t('Intervals {0}/{1}, {2} min', w.work, w.rest, w.min)
  if (!w.scheme && w.rounds === 1) return t('For Time')
  return w.scheme ? t('For time: {0}', w.scheme.join('-')) : t('For time: {0} rounds', w.rounds)
}
/** The one line a session is called by. */
export function sessionTitle(s: Session): string {
  const head = s.strength ? liftName(s.strength.k) : s.skill?.sk ? skillName(s.skill.sk) : ''
  return [head, wodTitle(s.wod)].filter(Boolean).join(' + ')
}
