// What openGym WOD adds to the exercise library: the movements of a box the catalogue does not have,
// and its own animations (public/exercise-media/own, see the NOTICE there). They live beside the
// catalogue, never in it: catalogue/ is generated upstream and its media are licensed and stay as
// they are. An id is for good: workouts store it.
import type { CatalogueExercise } from '../../types/library.ts'

const OWN_BASE = 'exercise-media/own/'

export const OWN_EXERCISES: CatalogueExercise[] = [
  {
    id: 'wod-chest-to-bar', n: 'chest to bar pull-up', bp: 'back', eq: 'body weight', tg: 'lats', mg: 'biceps',
    sm: ['biceps', 'upper back', 'forearms', 'core'], cat: 'calisthenics', aliases: ['c2b', 'ctb'],
    desc: 'A pull-up that goes on until the chest touches the bar. Here with a kip, the swing that carries you up.',
    st: ['Hang from the bar with straight arms, hands a little wider than your shoulders.', 'Swing from an arched body to a hollow one, with your legs together.', 'Push down on the bar and drive your hips up.', 'Pull your elbows down and back until your chest touches the bar.', 'Push away from the bar and come down into the next swing.'],
  },
  {
    id: 'wod-burpee-over-bar', n: 'burpee over the bar', bp: 'full body', eq: 'body weight', tg: 'cardiovascular system', mg: 'quadriceps',
    sm: ['quadriceps', 'chest', 'triceps', 'front delts', 'core'], cat: 'cardio', aliases: ['bar facing burpee'],
    desc: 'A burpee beside a loaded bar with a jump over it to finish. It raises the heart rate with the whole body.',
    st: ['Stand beside the bar.', 'Put your hands on the floor and take your feet back.', 'Lower yourself until your chest and thighs touch the floor.', 'Push up and bring your feet under you.', 'Jump over the bar with both feet and start again on the other side.'],
  },
  {
    id: 'wod-plate-g2oh', n: 'weight plate ground to overhead', bp: 'full body', eq: 'weight plate', tg: 'glutes', mg: 'quadriceps',
    sm: ['quadriceps', 'hamstrings', 'front delts', 'triceps', 'core'], cat: 'strength', aliases: ['plate g2oh', 'plate gto'],
    desc: 'You take a plate from the floor to overhead in one go. It works the legs, hips and shoulders and raises the heart rate.',
    st: ['Stand with the plate on its edge between your feet and hold it by the sides.', 'Bend your hips and knees with a flat back.', 'Stand up strongly and keep the plate close to your body.', 'Turn it over in front of your chest.', 'Press it overhead until your arms are straight, then bring it back down the same way.'],
  },
  {
    id: 'wod-shuttle-run', n: 'shuttle run', bp: 'cardio', eq: 'body weight', tg: 'cardiovascular system', mg: 'quadriceps',
    sm: ['quadriceps', 'hamstrings', 'calves', 'glutes'], cat: 'cardio', aliases: ['shuttle sprint'],
    desc: 'Short runs back and forth between two lines. You touch the floor with your hand at every turn.',
    st: ['Mark two lines at the distance the session asks for, 7.5 or 10 m, and run from one to the other.', 'Some three steps before the line, start to turn sideways and slow down.', 'Take both feet over the line, already facing back the way you came.', 'Bend your hips and knees and touch the floor with the hand on the side of your front leg.', 'Push off hard, come up little by little and run back. Count every length you run.'],
  },
  {
    id: 'wod-one-db-hang-cj', n: 'one arm dumbbell hang clean and jerk', bp: 'full body', eq: 'dumbbell', tg: 'glutes', mg: 'quadriceps',
    sm: ['quadriceps', 'hamstrings', 'front delts', 'triceps', 'upper back', 'core'], cat: 'olympic', aliases: ['one dumbbell hang clean and jerk', '1 db hang clean and jerk', 'alternating db hang clean and jerk', 'hang c&j'],
    desc: 'You take one dumbbell from the hang to your shoulder and then overhead, with one arm. It works the legs, hips and shoulders.',
    st: ['Stand with the dumbbell hanging from one hand beside your thigh.', 'Push your hips back with a flat back until the dumbbell is at mid-thigh or a little lower.', 'Stand up hard with a straight arm, shrug, and keep the dumbbell close to your body.', 'Get under it and catch it on your shoulder with your knees bent, then stand up.', 'Bend your knees a little, drive up and get under the dumbbell with your arm locked overhead.', 'Stand up with your arm straight. Lower it to your shoulder, then to the hang, and change hands when your set asks for it.'],
  },
].map(e => ({ ...e, img: e.id + '.webp', gif: e.id + '.webp' }))

/** What a box calls some of the catalogue's exercises, so that the search finds them by it. */
export const BOX_NAMES: Record<string, string[]> = {
  '0558': ['bar muscle up', 'BMU'], '3891': ['T2B', 'TTB'], '5151': ['HSPU'], '4376': ['HSW'], '3885': ['DU'], '2612': ['SU'], '3947': ['HRPU'],
}

// The catalogue's exercises that show our animation in place of theirs.
const REDRAWN = ['5287', '1520']
const OURS = new Set([...OWN_EXERCISES.map(e => e.id), ...REDRAWN])

/** The file of our own drawing for this exercise, or null where the catalogue's shows. */
export const ownStill = (id: string): string | null => (OURS.has(id) ? OWN_BASE + id + '-still.webp' : null)
export const ownClip = (id: string): string | null => (OURS.has(id) ? OWN_BASE + id + '.webp' : null)
