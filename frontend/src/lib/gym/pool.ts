// The exercises the gym wizard writes plans with (lib/gym/plan.ts), each a real one of openGym's
// catalogue, with what the catalogue cannot say: the job it does in a session, all the kit it needs,
// how much experience it asks for and which joints it loads. ADD EXERCISES HERE.
//
// Hand-picked on purpose: the catalogue has over 5,000 rows, and most are variations nobody would
// put in a first plan. Each needs its steps in Spanish (locales-wod/exercises-es.js, checked by
// pool.test.ts).
import type { Zone } from '../wod/types.ts'

export type GymKit = 'barbell' | 'rack' | 'bench' | 'incline' | 'dumbbell' | 'kettlebell' | 'cable' | 'machine' | 'pullup' | 'dips' | 'band'
export const GYM_KIT: GymKit[] = ['barbell', 'rack', 'bench', 'incline', 'dumbbell', 'kettlebell', 'cable', 'machine', 'pullup', 'dips', 'band']

/** The job of an exercise in a session. */
export type Slot = 'quad' | 'lunge' | 'hinge' | 'glute' | 'ham' | 'ext' | 'calf' | 'push' | 'incline' | 'fly' | 'press' | 'row' | 'pull' | 'side' | 'rear' | 'bi' | 'tri' | 'core'

export interface GymEx {
  id: string
  /** The catalogue's English name, only so this file can be read. */
  en: string
  slot: Slot
  need: GymKit[]
  /** Least experience: 0 anyone, 1 some, 2 trains regularly (a pull-up is not a matter of trying harder). */
  lv: 0 | 1 | 2
  z: Zone[]
  /** First choice in its slot (3) to last resort (1). */
  w: 1 | 2 | 3
  /** Several joints at once: longer rests, fewer reps. */
  big?: boolean
  /** Done one side at a time: its reps are counted for both. */
  side?: boolean
  /** Held for seconds instead of counted. */
  hold?: boolean
  /** Nothing but your body to load it with. */
  bw?: boolean
}
type Opt = Partial<Pick<GymEx, 'big' | 'side' | 'hold' | 'bw'>>
const x = (id: string, en: string, slot: Slot, need: GymKit[], lv: GymEx['lv'], z: Zone[], w: GymEx['w'], o: Opt = {}): GymEx => ({ id, en, slot, need, lv, z, w, ...o })
const big: Opt = { big: true }
const body: Opt = { bw: true }

export const POOL: GymEx[] = [
  // Squats and presses with the legs
  x('0043', 'barbell full squat', 'quad', ['barbell', 'rack'], 1, ['back', 'hip', 'knee', 'ankle'], 3, big),
  x('0042', 'barbell front squat', 'quad', ['barbell', 'rack'], 2, ['back', 'wrist', 'knee', 'ankle'], 1, big),
  x('0739', 'sled 45° leg press', 'quad', ['machine'], 0, ['hip', 'knee'], 3, big),
  x('0743', 'sled hack squat', 'quad', ['machine'], 1, ['knee', 'ankle'], 2, big),
  x('1760', 'dumbbell goblet squat', 'quad', ['dumbbell'], 0, ['hip', 'knee', 'ankle'], 2, big),
  x('0413', 'dumbbell squat', 'quad', ['dumbbell'], 0, ['hip', 'knee', 'ankle'], 1, big),
  x('0534', 'kettlebell goblet squat', 'quad', ['kettlebell'], 0, ['hip', 'knee', 'ankle'], 2, big),
  x('1004', 'band squat', 'quad', ['band'], 0, ['hip', 'knee', 'ankle'], 1, big),
  x('1197', 'squat', 'quad', [], 0, ['hip', 'knee', 'ankle'], 1, { ...big, bw: true }),
  // One leg at a time
  x('2960', 'dumbbell split squat', 'lunge', ['dumbbell'], 0, ['knee', 'ankle'], 3, { ...big, side: true }),
  x('0381', 'dumbbell rear lunge', 'lunge', ['dumbbell'], 0, ['knee', 'ankle'], 3, { ...big, side: true }),
  x('2290', 'dumbbell bulgarian split squat', 'lunge', ['dumbbell', 'bench'], 1, ['knee', 'ankle'], 2, { ...big, side: true }),
  x('0431', 'dumbbell step-up', 'lunge', ['dumbbell', 'bench'], 0, ['knee'], 1, { ...big, side: true }),
  x('0078', 'barbell rear lunge', 'lunge', ['barbell', 'rack'], 2, ['back', 'knee', 'ankle'], 1, { ...big, side: true }),
  x('0909', 'band lunges', 'lunge', ['band'], 0, ['knee', 'ankle'], 1, { ...big, side: true }),
  x('0781', 'split squat', 'lunge', [], 0, ['knee', 'ankle'], 1, { ...big, side: true, bw: true }),
  x('1581', 'bodyweight rear lunge', 'lunge', [], 0, ['knee', 'ankle'], 1, { ...big, side: true, bw: true }),
  // From the hips
  x('0085', 'barbell romanian deadlift', 'hinge', ['barbell'], 1, ['back', 'hip'], 3, big),
  x('0032', 'barbell deadlift', 'hinge', ['barbell'], 1, ['back', 'hip', 'knee'], 2, big),
  x('1459', 'dumbbell romanian deadlift', 'hinge', ['dumbbell'], 0, ['back', 'hip'], 2, big),
  x('4861', 'kettlebell romanian deadlift', 'hinge', ['kettlebell'], 0, ['back', 'hip'], 2, big),
  x('4618', 'band deadlift', 'hinge', ['band'], 0, ['back', 'hip'], 1, big),
  x('3928', 'bodyweight single leg deadlift', 'hinge', [], 0, ['back', 'hip', 'ankle'], 1, { ...big, side: true, bw: true }),
  // Glutes
  x('1060', 'barbell hip thrust', 'glute', ['barbell', 'bench'], 1, ['hip'], 3, big),
  x('2146', 'lever hip thrust', 'glute', ['machine'], 0, ['hip'], 2, big),
  x('4742', 'dumbbell hip thrust', 'glute', ['dumbbell', 'bench'], 0, ['hip'], 2, big),
  x('0196', 'cable pull through (with rope)', 'glute', ['cable'], 0, ['back', 'hip'], 1, big),
  x('0597', 'lever seated hip abduction', 'glute', ['machine'], 0, ['hip'], 1),
  x('3335', 'dumbbell glute bridge', 'glute', ['dumbbell'], 0, [], 2, big),
  x('0726', 'single leg bridge', 'glute', [], 0, [], 1, { ...big, side: true, bw: true }),
  x('2471', 'glute bridge two legs on floor', 'glute', [], 0, [], 1, { ...big, bw: true }),
  // Leg curls and extensions
  x('0586', 'lever lying leg curl', 'ham', ['machine'], 0, ['knee'], 3),
  x('0599', 'lever seated leg curl', 'ham', ['machine'], 0, ['knee'], 3),
  x('0911', 'band lying leg curl', 'ham', ['band'], 0, ['knee'], 1),
  x('3395', 'sliding leg curl on floor with towel', 'ham', [], 1, ['knee'], 1, body),
  x('0585', 'lever leg extension', 'ext', ['machine'], 0, ['knee'], 3),
  x('3518', 'band seated leg extension', 'ext', ['band'], 0, ['knee'], 1, { side: true }),
  // Calves
  x('0605', 'lever standing calf raise', 'calf', ['machine'], 0, ['ankle'], 3),
  x('0594', 'lever seated calf raise', 'calf', ['machine'], 0, ['ankle'], 2),
  x('0417', 'dumbbell standing calf raise', 'calf', ['dumbbell'], 0, ['ankle'], 2),
  x('1373', 'bodyweight standing calf raise', 'calf', [], 0, ['ankle'], 1, body),
  // Chest
  x('0025', 'barbell bench press', 'push', ['barbell', 'rack', 'bench'], 1, ['shoulder', 'wrist'], 3, big),
  x('0289', 'dumbbell bench press', 'push', ['dumbbell', 'bench'], 0, ['shoulder', 'wrist'], 2, big),
  x('0577', 'lever chest press', 'push', ['machine'], 0, [], 3, big),
  x('3668', 'dumbbell lying on floor chest press', 'push', ['dumbbell'], 0, ['wrist'], 1, big),
  x('3780', 'band standing chest press', 'push', ['band'], 0, [], 1, big),
  x('0662', 'push-up', 'push', [], 1, ['shoulder', 'wrist'], 1, { ...big, bw: true }),
  x('0493', 'incline push-up', 'push', [], 0, ['wrist'], 1, { ...big, bw: true }),
  x('0047', 'barbell incline bench press', 'incline', ['barbell', 'rack', 'incline'], 1, ['shoulder', 'wrist'], 2, big),
  x('0314', 'dumbbell incline bench press', 'incline', ['dumbbell', 'incline'], 0, ['shoulder', 'wrist'], 3, big),
  x('1299', 'lever incline chest press', 'incline', ['machine'], 0, ['shoulder'], 2, big),
  x('0279', 'decline push-up', 'incline', [], 2, ['shoulder', 'wrist'], 1, { ...big, bw: true }),
  x('0596', 'lever seated fly', 'fly', ['machine'], 0, ['shoulder'], 3),
  x('0227', 'cable standing fly', 'fly', ['cable'], 0, ['shoulder'], 3),
  x('0308', 'dumbbell fly', 'fly', ['dumbbell', 'bench'], 1, ['shoulder'], 2),
  x('0913', 'band middle fly', 'fly', ['band'], 0, ['shoulder'], 1),
  // Overhead
  x('1165', 'barbell standing military press (without rack)', 'press', ['barbell'], 1, ['shoulder', 'wrist', 'back'], 2, big),
  x('0405', 'dumbbell seated shoulder press', 'press', ['dumbbell', 'bench'], 0, ['shoulder', 'wrist'], 3, big),
  x('0426', 'dumbbell standing overhead press', 'press', ['dumbbell'], 0, ['shoulder', 'wrist', 'back'], 2, big),
  x('0603', 'lever shoulder press', 'press', ['machine'], 0, ['shoulder'], 3, big),
  x('0553', 'kettlebell two arm military press', 'press', ['kettlebell'], 1, ['shoulder', 'wrist', 'back'], 2, big),
  x('0997', 'band shoulder press', 'press', ['band'], 0, ['shoulder'], 1, big),
  x('2921', 'pike push up', 'press', [], 1, ['shoulder', 'wrist'], 1, { ...big, bw: true }),
  // Rows
  x('0027', 'barbell bent over row', 'row', ['barbell'], 1, ['back'], 3, big),
  x('0861', 'cable seated row', 'row', ['cable'], 0, [], 3, big),
  x('1350', 'lever seated row', 'row', ['machine'], 0, [], 2, big),
  x('9698', 'dumbbell chest supported row', 'row', ['dumbbell', 'incline'], 0, [], 2, big),
  x('0292', 'dumbbell one arm bent-over row', 'row', ['dumbbell'], 0, [], 2, { ...big, side: true }),
  x('0541', 'kettlebell one arm row', 'row', ['kettlebell'], 0, [], 2, { ...big, side: true }),
  x('3896', 'band seated row', 'row', ['band'], 0, [], 1, big),
  x('0499', 'inverted row', 'row', ['pullup'], 1, [], 1, { ...big, bw: true }),
  x('3381', 'inverted row under table', 'row', [], 0, [], 1, { ...big, bw: true }),
  // Pull-downs and pull-ups
  x('2330', 'cable lat pulldown full range of motion', 'pull', ['cable'], 0, ['shoulder'], 3, big),
  x('0652', 'pull-up', 'pull', ['pullup'], 2, ['shoulder'], 2, { ...big, bw: true }),
  x('1326', 'chin-up', 'pull', ['pullup'], 2, ['shoulder', 'wrist'], 2, { ...big, bw: true }),
  x('0905', 'band kneeling pulldown', 'pull', ['band'], 0, ['shoulder'], 1, big),
  // Shoulders, one part at a time
  x('0334', 'dumbbell lateral raise', 'side', ['dumbbell'], 0, ['shoulder'], 3),
  x('0178', 'cable lateral raise', 'side', ['cable'], 0, ['shoulder'], 2),
  x('0584', 'lever lateral raise', 'side', ['machine'], 0, ['shoulder'], 1),
  x('0907', 'band lateral raise', 'side', ['band'], 0, ['shoulder'], 1),
  x('5656', 'cable standing face pull (with rope)', 'rear', ['cable'], 0, [], 3),
  x('0602', 'lever seated reverse fly', 'rear', ['machine'], 0, [], 2),
  x('0380', 'dumbbell rear lateral raise', 'rear', ['dumbbell'], 0, ['back'], 2),
  x('1503', 'band pull apart', 'rear', ['band'], 0, [], 1),
  x('5800', 'bodyweight lying prone ys', 'rear', [], 0, [], 1, body),
  // Arms
  x('0294', 'dumbbell biceps curl', 'bi', ['dumbbell'], 0, ['wrist'], 3),
  x('0313', 'dumbbell hammer curl', 'bi', ['dumbbell'], 0, [], 3),
  x('0031', 'barbell curl', 'bi', ['barbell'], 0, ['wrist'], 2),
  x('0868', 'cable curl', 'bi', ['cable'], 0, ['wrist'], 2),
  x('4063', 'band biceps curl', 'bi', ['band'], 0, [], 1),
  x('0200', 'cable pushdown (with rope attachment)', 'tri', ['cable'], 0, [], 3),
  x('2188', 'dumbbell seated triceps extension', 'tri', ['dumbbell'], 0, ['shoulder', 'wrist'], 2),
  x('4151', 'dumbbell lying floor skullcrusher', 'tri', ['dumbbell'], 0, ['wrist'], 2),
  x('0251', 'chest dip', 'tri', ['dips'], 2, ['shoulder', 'wrist'], 1, { ...big, bw: true }),
  x('1502', 'band pushdown', 'tri', ['band'], 0, [], 1),
  x('0259', 'close-grip push-up', 'tri', [], 1, ['shoulder', 'wrist'], 1, { ...big, bw: true }),
  // Middle
  x('0463', 'front plank', 'core', [], 0, [], 3, { hold: true, bw: true }),
  x('0715', 'side plank', 'core', [], 0, ['shoulder'], 2, { hold: true, side: true, bw: true }),
  x('0276', 'dead bug', 'core', [], 0, [], 2, { side: true, bw: true }),
  x('1241', 'bird dog', 'core', [], 0, ['wrist'], 1, { side: true, bw: true }),
  x('0175', 'cable kneeling crunch', 'core', ['cable'], 0, ['back'], 2),
  x('0472', 'hanging leg raise', 'core', ['pullup'], 2, ['shoulder', 'back'], 1, body),
]
export const GYM: Record<string, GymEx> = Object.fromEntries(POOL.map(e => [e.id, e]))

/** What takes a slot's place when nothing in it can be done, nearest job first. */
export const INSTEAD: Record<Slot, Slot[]> = {
  quad: ['lunge', 'glute', 'hinge'], lunge: ['quad', 'glute', 'hinge'], hinge: ['glute', 'ham'], glute: ['hinge', 'ham', 'lunge'], ham: ['glute', 'hinge'], ext: ['lunge', 'quad', 'glute'], calf: [],
  push: ['incline', 'fly', 'press'], incline: ['push', 'fly', 'press'], fly: ['push', 'incline'], press: ['side', 'incline', 'push', 'rear'],
  row: ['pull', 'rear'], pull: ['row', 'rear'], side: ['rear', 'press'], rear: ['row', 'side'], bi: ['row', 'pull'], tri: ['push', 'incline'], core: [],
}
