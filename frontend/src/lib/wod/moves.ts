// The movements openGym WOD programs with, each on a real exercise of the catalogue (so its
// animation, history and records are openGym's own), with what the catalogue cannot say: the kit it
// really needs, the skill it takes, how long a rep lasts and which joints it loads.
//
// `need` is every piece of kit, not one of them. A movement whose skill is not "ok" is never put in
// a WOD: "learning" shows up in the skill block, and a skill nobody has rated counts as "no".
import type { Kit, KitKey, Lift, Skill, Zone, Athlete, Level } from './types.ts'

export type Pattern = 'mono' | 'squat' | 'lunge' | 'jump' | 'hinge' | 'press' | 'pull' | 'core' | 'full' | 'carry'
/** How a movement counts: reps, metres, or seconds. */
export type Unit = 'reps' | 'm' | 'sec'
/** What it is loaded with: a share of a lift's 1RM on the bar, or a target in kg for a pair or one bell. */
export type Load = { on: 'bar'; ref: Lift; pct: number } | { on: 'db' | 'kb' | 'wb' | 'sb'; kg: [number, number, number] }
export interface Move {
  k: string; id: string; en: string; es: string
  p: Pattern
  /** M mono, G gymnastics, W weights */
  m: 'M' | 'G' | 'W'
  need: KitKey[]
  u: Unit
  /** Seconds per rep (or per metre), unbroken-ish, transitions apart. */
  s: number
  /** One round's worth: beginner, scaled, Rx. */
  n: [number, number, number]
  /** The most of it in one WOD. */
  max: [number, number, number]
  sk?: Skill
  z: Zone[]
  load?: Load
  /** Works in a 21-15-9. */
  sch?: boolean
}
type Opt = Partial<Pick<Move, 'sk' | 'load' | 'sch' | 'u' | 'max'>>
const mv = (k: string, id: string, en: string, es: string, p: Pattern, m: Move['m'], need: KitKey[], s: number, n: Move['n'], z: Zone[], o: Opt = {}): Move =>
  ({ k, id, en, es, p, m, need, s, n, z, u: 'reps', max: [n[0] * 5, n[1] * 6, n[2] * 7], ...o })
const bar = (ref: Lift, pct: number): Opt => ({ load: { on: 'bar', ref, pct } })
const db = (...kg: [number, number, number]): Opt => ({ load: { on: 'db', kg } })
const kb = (...kg: [number, number, number]): Opt => ({ load: { on: 'kb', kg } })

export const MOVES: Move[] = [
  // Engine
  mv('run', '0685', 'Run', 'Correr', 'mono', 'M', ['run'], 0.32, [200, 200, 400], ['knee', 'ankle'], { u: 'm', max: [1600, 2000, 3200] }),
  mv('row', '1161', 'Row', 'Remo', 'mono', 'M', ['rower'], 0.25, [200, 250, 300], ['back'], { u: 'm', max: [2000, 2500, 4000] }),
  mv('ski', '2142', 'SkiErg', 'SkiErg', 'mono', 'M', ['skierg'], 0.27, [200, 250, 300], ['shoulder', 'back'], { u: 'm', max: [1500, 2000, 3000] }),
  mv('bike', '3893', 'Air bike', 'Bici de aire', 'mono', 'M', ['airbike'], 1, [40, 45, 60], [], { u: 'sec', max: [600, 720, 900] }),
  mv('du', '3885', 'Double-unders', 'Dobles de comba', 'mono', 'M', ['jumprope'], 0.65, [20, 30, 50], ['ankle'], { sk: 'du', sch: true, max: [120, 200, 300] }),
  mv('su', '2612', 'Single-unders', 'Comba simple', 'mono', 'M', ['jumprope'], 0.55, [40, 50, 60], ['ankle'], { max: [300, 400, 500] }),
  mv('jack', '3094', 'Jumping jacks', 'Jumping jacks', 'mono', 'M', [], 0.9, [25, 30, 40], ['ankle', 'shoulder'], { max: [200, 240, 300] }),
  mv('kneerun', '3556', 'High knees', 'Rodillas arriba', 'mono', 'M', [], 1, [30, 30, 40], ['knee', 'ankle'], { u: 'sec', max: [240, 300, 360] }),
  mv('climber', '0630', 'Mountain climbers', 'Escaladores', 'mono', 'M', [], 0.9, [20, 30, 40], ['wrist'], { max: [160, 200, 280] }),
  // Squat
  mv('airsq', '3948', 'Air squats', 'Sentadillas al aire', 'squat', 'G', [], 1.9, [12, 15, 20], ['knee', 'hip'], { sch: true, max: [90, 120, 180] }),
  mv('gobletkb', '0534', 'Kettlebell goblet squats', 'Sentadilla goblet con kettlebell', 'squat', 'W', ['kettlebell'], 2.6, [10, 12, 15], ['knee', 'hip'], { ...kb(8, 16, 24), sch: true }),
  mv('gobletdb', '1760', 'Dumbbell goblet squats', 'Sentadilla goblet con mancuerna', 'squat', 'W', ['dumbbell'], 2.6, [10, 12, 15], ['knee', 'hip'], { ...db(8, 15, 22.5), sch: true }),
  mv('thruster', '3305', 'Barbell thrusters', 'Thrusters con barra', 'squat', 'W', ['barbell'], 3, [8, 9, 12], ['shoulder', 'knee', 'wrist', 'hip'], { ...bar('press', 0.7), sch: true, max: [45, 54, 60] }),
  mv('thrusterdb', '2968', 'Dumbbell thrusters', 'Thrusters con mancuernas', 'squat', 'W', ['dumbbell'], 3, [8, 9, 12], ['shoulder', 'knee', 'hip'], { ...db(6, 12.5, 22.5), sch: true, max: [45, 54, 60] }),
  mv('thrusterkb', '4541', 'Single-arm kettlebell thrusters', 'Thruster a una mano con kettlebell', 'squat', 'W', ['kettlebell'], 3, [8, 10, 12], ['shoulder', 'knee', 'hip'], { ...kb(8, 12, 16), sch: true, max: [45, 54, 60] }),
  mv('wallball', '2458', 'Wall balls', 'Wall balls', 'squat', 'W', ['wallball', 'wall'], 2.6, [10, 15, 20], ['knee', 'shoulder', 'hip'], { load: { on: 'wb', kg: [4, 6, 9] }, sch: true, max: [75, 105, 150] }),
  mv('frontsqwod', '0042', 'Front squats from the floor', 'Sentadilla frontal desde el suelo', 'squat', 'W', ['barbell'], 3.2, [6, 8, 10], ['knee', 'wrist', 'hip'], { ...bar('frontsquat', 0.55), sk: 'clean', max: [30, 40, 50] }),
  mv('ohs', '0069', 'Overhead squats', 'Sentadilla overhead', 'squat', 'W', ['barbell'], 3.2, [6, 8, 10], ['shoulder', 'knee', 'wrist', 'hip'], { ...bar('snatch', 0.6), sk: 'ohs', sch: true, max: [30, 40, 50] }),
  mv('pistol', '1759', 'Pistols', 'Pistols', 'squat', 'G', [], 3.4, [6, 8, 12], ['knee', 'ankle', 'hip'], { sk: 'pistol', max: [30, 40, 60] }),
  mv('dbfsq', '2966', 'Dumbbell front squats', 'Sentadilla frontal con mancuernas', 'squat', 'W', ['dumbbell'], 2.8, [8, 10, 12], ['knee', 'hip'], { ...db(8, 15, 22.5), sch: true }),
  mv('sbsquat', '10384', 'Sandbag squats', 'Sentadilla con saco', 'squat', 'W', ['sandbag'], 3, [8, 10, 12], ['knee', 'back', 'hip'], { load: { on: 'sb', kg: [15, 25, 40] } }),
  // Lunge
  mv('lunge', '1581', 'Alternating lunges', 'Zancadas alternas', 'lunge', 'G', [], 2.3, [12, 16, 20], ['knee', 'hip'], { max: [80, 100, 140] }),
  mv('lungedb', '4295', 'Dumbbell walking lunges', 'Zancadas con mancuernas', 'lunge', 'W', ['dumbbell'], 2.7, [10, 12, 16], ['knee', 'hip'], db(6, 12.5, 22.5)),
  mv('lungekb', '3574', 'Kettlebell lunges', 'Zancadas con kettlebell', 'lunge', 'W', ['kettlebell'], 2.7, [10, 12, 16], ['knee', 'hip'], kb(8, 12, 20)),
  mv('stepup', '4579', 'Box step-ups', 'Subidas al cajón', 'lunge', 'G', ['box'], 2.6, [12, 16, 20], ['knee', 'hip'], { max: [80, 100, 140] }),
  mv('stepupdb', '0431', 'Dumbbell step-ups', 'Subidas al cajón con mancuernas', 'lunge', 'W', ['box', 'dumbbell'], 3, [10, 12, 16], ['knee', 'hip'], db(6, 12.5, 22.5)),
  // Jump
  mv('boxjump', '3650', 'Box jumps', 'Saltos al cajón', 'jump', 'G', ['box'], 2.7, [8, 12, 15], ['knee', 'ankle'], { sk: 'boxjump', sch: true, max: [40, 60, 90] }),
  mv('boxover', '3887', 'Box jump-overs', 'Saltos por encima del cajón', 'jump', 'G', ['box'], 3, [8, 10, 14], ['knee', 'ankle'], { sk: 'boxjump', max: [40, 60, 80] }),
  mv('broad', '1600', 'Broad jumps', 'Saltos de longitud', 'jump', 'G', [], 3, [6, 8, 10], ['knee', 'ankle'], { max: [30, 40, 60] }),
  mv('jumpsq', '0514', 'Jump squats', 'Sentadilla con salto', 'jump', 'G', [], 2.1, [8, 12, 15], ['knee', 'ankle'], { max: [45, 60, 90] }),
  // Hinge
  mv('swing', '0549', 'Kettlebell swings', 'Swings con kettlebell', 'hinge', 'W', ['kettlebell'], 1.9, [12, 15, 21], ['back', 'hip'], { ...kb(12, 16, 24), sch: true, max: [90, 120, 150] }),
  mv('swingdb', '3368', 'Dumbbell swings', 'Swings con mancuerna', 'hinge', 'W', ['dumbbell'], 1.9, [12, 15, 21], ['back', 'hip'], { ...db(10, 15, 22.5), sch: true, max: [90, 120, 150] }),
  mv('deadwod', '0032', 'Deadlifts', 'Peso muerto', 'hinge', 'W', ['barbell'], 2.8, [8, 9, 12], ['back', 'hip'], { ...bar('deadlift', 0.5), sch: true, max: [45, 54, 63] }),
  mv('deaddb', '0300', 'Dumbbell deadlifts', 'Peso muerto con mancuernas', 'hinge', 'W', ['dumbbell'], 2.3, [10, 12, 15], ['back', 'hip'], { ...db(10, 17.5, 22.5), sch: true }),
  mv('deadkb', '3322', 'Kettlebell deadlifts', 'Peso muerto con kettlebell', 'hinge', 'W', ['kettlebell'], 2.2, [12, 15, 18], ['back', 'hip'], { ...kb(12, 20, 32), sch: true }),
  mv('sdhpkb', '4132', 'Kettlebell sumo high pulls', 'Sumo high pull con kettlebell', 'hinge', 'W', ['kettlebell'], 2.3, [10, 12, 15], ['back', 'shoulder', 'hip'], { ...kb(12, 16, 24), sch: true }),
  mv('sdhp', '1199', 'Sumo deadlift high pulls', 'Sumo deadlift high pull', 'hinge', 'W', ['barbell'], 2.6, [8, 10, 12], ['back', 'shoulder', 'hip'], { ...bar('deadlift', 0.25), sch: true, max: [45, 54, 63] }),
  mv('pclean', '0648', 'Power cleans', 'Power cleans', 'hinge', 'W', ['barbell'], 3.6, [5, 7, 9], ['back', 'wrist', 'hip'], { ...bar('clean', 0.6), sk: 'clean', sch: true, max: [27, 36, 45] }),
  mv('psnatch', '1530', 'Power snatches', 'Power snatches', 'hinge', 'W', ['barbell'], 3.6, [5, 7, 9], ['back', 'shoulder', 'wrist', 'hip'], { ...bar('snatch', 0.6), sk: 'snatch', sch: true, max: [27, 36, 45] }),
  mv('cj', '5122', 'Clean and jerks', 'Clean & jerk', 'hinge', 'W', ['barbell'], 5, [4, 5, 7], ['back', 'shoulder', 'wrist', 'hip'], { ...bar('clean', 0.55), sk: 'clean', max: [20, 25, 30] }),
  mv('dbsnatch', '3888', 'Dumbbell snatches', 'Snatch con mancuerna', 'hinge', 'W', ['dumbbell'], 2.6, [8, 10, 12], ['back', 'shoulder', 'hip'], { ...db(8, 15, 22.5), sch: true, max: [50, 60, 75] }),
  mv('dbhpc', '4739', 'Dumbbell hang power cleans', 'Hang power clean con mancuernas', 'hinge', 'W', ['dumbbell'], 2.8, [8, 10, 12], ['back', 'hip'], { ...db(8, 15, 22.5), sch: true }),
  mv('kbclean', '4543', 'Single-arm kettlebell cleans', 'Clean a una mano con kettlebell', 'hinge', 'W', ['kettlebell'], 2.7, [8, 10, 12], ['back', 'wrist', 'hip'], { ...kb(8, 16, 24), sch: true }),
  mv('shoulderbag', '10385', 'Sandbag to shoulder', 'Saco al hombro', 'hinge', 'W', ['sandbag'], 4, [6, 8, 10], ['back', 'hip'], { load: { on: 'sb', kg: [15, 25, 40] } }),
  mv('bridge', '6435', 'Glute bridges', 'Puente de glúteo', 'hinge', 'G', [], 1.9, [15, 20, 25], [], { max: [100, 120, 150] }),
  // Press
  mv('pushup', '0662', 'Push-ups', 'Flexiones', 'press', 'G', [], 2, [6, 10, 15], ['shoulder', 'wrist'], { sch: true, max: [40, 70, 110] }),
  mv('kneepush', '3211', 'Knee push-ups', 'Flexiones de rodillas', 'press', 'G', [], 1.9, [10, 12, 15], ['shoulder', 'wrist'], { sch: true, max: [70, 90, 110] }),
  mv('pike', '2921', 'Pike push-ups', 'Flexiones pica', 'press', 'G', [], 2.5, [5, 8, 10], ['shoulder', 'wrist'], { max: [30, 45, 60] }),
  mv('hspu', '5151', 'Handstand push-ups', 'Flexiones en pino', 'press', 'G', ['wall'], 3, [4, 6, 10], ['shoulder', 'wrist'], { sk: 'hspu', sch: true, max: [20, 35, 45] }),
  mv('ppress', '1200', 'Push press', 'Push press', 'press', 'W', ['barbell'], 2.4, [8, 10, 12], ['shoulder', 'wrist'], { ...bar('press', 0.75), sch: true, max: [45, 54, 63] }),
  mv('ppressdb', '1700', 'Dumbbell push press', 'Push press con mancuernas', 'press', 'W', ['dumbbell'], 2.4, [8, 10, 12], ['shoulder'], { ...db(6, 12.5, 22.5), sch: true, max: [50, 60, 75] }),
  mv('ppresskb', '0540', 'Single-arm kettlebell push press', 'Push press a una mano con kettlebell', 'press', 'W', ['kettlebell'], 2.4, [8, 10, 12], ['shoulder'], { ...kb(8, 12, 16), sch: true, max: [50, 60, 75] }),
  mv('dip', '0251', 'Bar dips', 'Fondos en paralelas', 'press', 'G', ['dips'], 2.2, [5, 8, 12], ['shoulder', 'wrist'], { sk: 'dip', sch: true, max: [30, 45, 70] }),
  mv('ringdip', '0677', 'Ring dips', 'Fondos en anillas', 'press', 'G', ['rings'], 2.6, [4, 6, 9], ['shoulder', 'wrist'], { sk: 'ringdip', sch: true, max: [20, 35, 45] }),
  // Pull
  mv('pullup', '0652', 'Pull-ups', 'Dominadas', 'pull', 'G', ['pullup'], 2.3, [4, 7, 12], ['shoulder'], { sk: 'pullup', sch: true, max: [25, 45, 90] }),
  mv('mu', '0558', 'Bar muscle-ups', 'Muscle-up en barra', 'pull', 'G', ['pullup'], 4.5, [2, 3, 5], ['shoulder', 'wrist'], { sk: 'mu', max: [10, 15, 25] }),
  mv('ropeclimb', '0680', 'Rope climbs', 'Trepa de cuerda', 'pull', 'G', ['climbrope'], 18, [1, 1, 2], ['shoulder'], { sk: 'ropeclimb', max: [4, 5, 8] }),
  mv('ringrow', '4921', 'Ring rows', 'Remo en anillas', 'pull', 'G', ['rings'], 2.2, [8, 10, 12], ['shoulder'], { sch: true, max: [50, 65, 80] }),
  mv('jumppull', '1198', 'Jumping pull-ups', 'Dominadas con salto', 'pull', 'G', ['pullup', 'box'], 2, [8, 10, 15], ['shoulder'], { sch: true, max: [45, 60, 90] }),
  mv('rowdb', '0293', 'Dumbbell bent-over rows', 'Remo con mancuernas', 'pull', 'W', ['dumbbell'], 2.2, [10, 12, 15], ['back'], { ...db(8, 15, 22.5), sch: true }),
  mv('rowkb', '6156', 'Kettlebell bent-over rows', 'Remo con kettlebell', 'pull', 'W', ['kettlebell'], 2.2, [10, 12, 15], ['back'], { ...kb(12, 16, 24), sch: true }),
  mv('rowbar', '0027', 'Barbell bent-over rows', 'Remo con barra', 'pull', 'W', ['barbell'], 2.4, [8, 10, 12], ['back'], { ...bar('deadlift', 0.3), sch: true }),
  mv('rowband', '3899', 'Band rows', 'Remo con goma', 'pull', 'G', ['band'], 1.8, [15, 20, 25], [], { sch: true }),
  // Core
  mv('t2b', '3891', 'Toes-to-bar', 'Toes-to-bar', 'core', 'G', ['pullup'], 2.4, [5, 8, 12], ['shoulder'], { sk: 't2b', sch: true, max: [25, 45, 80] }),
  mv('hangknee', '9819', 'Hanging knee raises', 'Rodillas al pecho colgado', 'core', 'G', ['pullup'], 2.1, [8, 10, 14], ['shoulder'], { sch: true, max: [45, 60, 90] }),
  mv('situp', '6555', 'Sit-ups', 'Abdominales sit-up', 'core', 'G', [], 2.1, [12, 15, 20], ['hip'], { sch: true, max: [80, 100, 150] }),
  mv('vup', '0507', 'V-ups', 'V-ups', 'core', 'G', [], 2.2, [8, 12, 15], ['hip', 'back'], { sch: true, max: [45, 70, 100] }),
  mv('hollow', '5649', 'Hollow rocks', 'Hollow rocks', 'core', 'G', [], 1.7, [10, 15, 20], ['back'], { max: [60, 90, 120] }),
  mv('plank', '0463', 'Plank', 'Plancha', 'core', 'G', [], 1, [30, 30, 45], ['shoulder', 'wrist'], { u: 'sec', max: [180, 240, 300] }),
  mv('superman', '3436', 'Supermans', 'Supermans', 'core', 'G', [], 1.9, [12, 15, 20], [], { max: [70, 90, 120] }),
  mv('legraise', '1163', 'Lying leg raises', 'Elevaciones de piernas', 'core', 'G', [], 2.2, [10, 12, 15], ['back'], { sch: true, max: [60, 75, 100] }),
  // Full body
  mv('burpee', '1160', 'Burpees', 'Burpees', 'full', 'G', [], 3.7, [6, 9, 12], ['shoulder', 'wrist', 'knee'], { sch: true, max: [36, 54, 80] }),
  mv('burpeebox', '8704', 'Burpee box jumps', 'Burpee con salto al cajón', 'full', 'G', ['box'], 5, [5, 7, 10], ['shoulder', 'wrist', 'knee', 'ankle'], { sk: 'boxjump', max: [25, 40, 50] }),
  mv('burpeedb', '10182', 'Burpees over the dumbbell', 'Burpees sobre la mancuerna', 'full', 'G', ['dumbbell'], 4.2, [6, 8, 10], ['shoulder', 'wrist', 'knee', 'ankle'], { max: [36, 48, 65] }),
  mv('devil', '4164', "Devil's press", 'Devil press', 'full', 'W', ['dumbbell'], 5.5, [4, 6, 8], ['shoulder', 'back', 'wrist'], { ...db(6, 12.5, 22.5), max: [20, 30, 40] }),
  mv('wallwalk', '5234', 'Wall walks', 'Wall walks', 'full', 'G', ['wall'], 9, [2, 3, 4], ['shoulder', 'wrist'], { max: [10, 15, 25] }),
  mv('bear', '3360', 'Bear crawl', 'Paso del oso', 'full', 'G', [], 1.4, [10, 15, 20], ['shoulder', 'wrist'], { u: 'm', max: [60, 90, 120] }),
  // Carry
  mv('farmerdb', '2917', 'Dumbbell farmer carry', 'Paseo del granjero con mancuernas', 'carry', 'W', ['dumbbell'], 0.85, [30, 40, 50], [], { ...db(10, 20, 30), u: 'm', max: [160, 240, 300] }),
  mv('farmerkb', '3576', 'Kettlebell carry', 'Paseo con kettlebell', 'carry', 'W', ['kettlebell'], 0.85, [30, 40, 50], [], { ...kb(12, 20, 28), u: 'm', max: [160, 240, 300] }),
  mv('sbcarry', '10387', 'Sandbag carry', 'Paseo con saco', 'carry', 'W', ['sandbag'], 1, [20, 30, 40], ['back'], { load: { on: 'sb', kg: [15, 25, 40] }, u: 'm', max: [120, 180, 240] }),
]
export const MOVE: Record<string, Move> = Object.fromEntries(MOVES.map(x => [x.k, x]))

/** The strength block's lifts. `fam` is what one can stand in for another as; the first that can be
 *  done is the one a family falls back to. `ref` null: no percentage, RPE decides. */
export type Family = 'squat' | 'press' | 'hinge' | 'pull'
export interface LiftDef { k: string; id: string; en: string; es: string; fam: Family; need: KitKey[]; ref: Lift | null; sk?: Skill; z: Zone[]; on: 'bar' | 'db' | 'kb' | 'bw'; kg?: [number, number, number]; side?: boolean }
const lf = (k: string, id: string, en: string, es: string, fam: Family, need: KitKey[], ref: Lift | null, on: LiftDef['on'], z: Zone[], o: Partial<LiftDef> = {}): LiftDef => ({ k, id, en, es, fam, need, ref, on, z, ...o })
export const LIFTS: LiftDef[] = [
  lf('backsquat', '0043', 'Back squat', 'Sentadilla trasera', 'squat', ['barbell', 'rack'], 'backsquat', 'bar', ['knee', 'back', 'hip']),
  lf('frontsquat', '0042', 'Front squat', 'Sentadilla frontal', 'squat', ['barbell', 'rack'], 'frontsquat', 'bar', ['knee', 'wrist', 'hip']),
  lf('dbfsq', '2966', 'Dumbbell front squat', 'Sentadilla frontal con mancuernas', 'squat', ['dumbbell'], null, 'db', ['knee', 'hip'], { kg: [10, 17.5, 25] }),
  lf('gobletkb', '0534', 'Kettlebell goblet squat', 'Sentadilla goblet con kettlebell', 'squat', ['kettlebell'], null, 'kb', ['knee', 'hip'], { kg: [12, 20, 28] }),
  lf('splitsq', '0781', 'Split squat', 'Zancada estática (split squat)', 'squat', [], null, 'bw', ['knee', 'hip']),
  lf('deadlift', '0032', 'Deadlift', 'Peso muerto', 'hinge', ['barbell'], 'deadlift', 'bar', ['back', 'hip']),
  lf('rdldb', '1459', 'Dumbbell Romanian deadlift', 'Peso muerto rumano con mancuernas', 'hinge', ['dumbbell'], null, 'db', ['back', 'hip'], { kg: [12.5, 20, 30] }),
  lf('deadkb', '3322', 'Kettlebell deadlift', 'Peso muerto con kettlebell', 'hinge', ['kettlebell'], null, 'kb', ['back', 'hip'], { kg: [16, 24, 32] }),
  lf('sldl', '3928', 'Single-leg deadlift', 'Peso muerto a una pierna', 'hinge', [], null, 'bw', ['hip']),
  lf('bridge1', '4690', 'Single-leg glute bridge', 'Puente de glúteo a una pierna', 'hinge', [], null, 'bw', []),
  lf('press', '1165', 'Strict press', 'Press estricto', 'press', ['barbell'], 'press', 'bar', ['shoulder', 'wrist']),
  lf('pushpress', '1200', 'Push press', 'Push press', 'press', ['barbell'], 'pushpress', 'bar', ['shoulder', 'wrist']),
  lf('bench', '0025', 'Bench press', 'Press de banca', 'press', ['barbell', 'rack', 'bench'], 'bench', 'bar', ['shoulder', 'wrist']),
  lf('pressdb', '0426', 'Dumbbell press', 'Press con mancuernas', 'press', ['dumbbell'], null, 'db', ['shoulder'], { kg: [7.5, 12.5, 20] }),
  lf('presskb', '3572', 'Kettlebell strict press', 'Press con kettlebell', 'press', ['kettlebell'], null, 'kb', ['shoulder'], { kg: [8, 12, 20] }),
  lf('pike', '2921', 'Pike push-up', 'Flexión pica', 'press', [], null, 'bw', ['shoulder', 'wrist']),
  lf('pullstrict', '0652', 'Strict pull-up', 'Dominada estricta', 'pull', ['pullup'], null, 'bw', ['shoulder'], { sk: 'pullup' }),
  lf('rowbar', '0027', 'Barbell row', 'Remo con barra', 'pull', ['barbell'], null, 'bar', ['back']),
  lf('ringrow', '4921', 'Ring row', 'Remo en anillas', 'pull', ['rings'], null, 'bw', ['shoulder']),
  lf('rowdb', '0293', 'Dumbbell row', 'Remo con mancuernas', 'pull', ['dumbbell'], null, 'db', ['back'], { kg: [10, 17.5, 25] }),
  lf('rowkb', '6156', 'Kettlebell row', 'Remo con kettlebell', 'pull', ['kettlebell'], null, 'kb', ['back'], { kg: [12, 20, 28] }),
  lf('superman', '3436', 'Superman hold', 'Superman', 'pull', [], null, 'bw', []),
]
export const LIFT: Record<string, LiftDef> = Object.fromEntries(LIFTS.map(x => [x.k, x]))

/** The skills an athlete rates, the movement each unlocks, and what builds towards it, easiest last. */
export const SKILLS: { sk: Skill; en: string; es: string; k: string; build: string[] }[] = [
  { sk: 'pullup', en: 'Pull-ups', es: 'Dominadas', k: 'pullup', build: ['jumppull', 'ringrow', 'rowdb', 'rowband'] },
  { sk: 't2b', en: 'Toes-to-bar', es: 'Toes-to-bar', k: 't2b', build: ['hangknee', 'hollow', 'legraise'] },
  { sk: 'du', en: 'Double-unders', es: 'Dobles de comba', k: 'du', build: ['su'] },
  { sk: 'hspu', en: 'Handstand push-ups', es: 'Flexiones en pino', k: 'hspu', build: ['wallwalk', 'pike'] },
  { sk: 'dip', en: 'Bar dips', es: 'Fondos en paralelas', k: 'dip', build: ['pushup', 'kneepush'] },
  { sk: 'ringdip', en: 'Ring dips', es: 'Fondos en anillas', k: 'ringdip', build: ['pushup', 'ringrow'] },
  { sk: 'mu', en: 'Bar muscle-ups', es: 'Muscle-up en barra', k: 'mu', build: ['pullup', 'dip', 'hollow'] },
  { sk: 'ropeclimb', en: 'Rope climbs', es: 'Trepa de cuerda', k: 'ropeclimb', build: ['ringrow', 'hangknee', 'legraise'] },
  { sk: 'pistol', en: 'Pistols (one-leg squats)', es: 'Pistols (sentadilla a una pierna)', k: 'pistol', build: ['stepup', 'lunge'] },
  { sk: 'boxjump', en: 'Box jumps', es: 'Saltos al cajón', k: 'boxjump', build: ['stepup', 'jumpsq'] },
  { sk: 'ohs', en: 'Overhead squats', es: 'Sentadilla overhead', k: 'ohs', build: ['airsq'] },
  { sk: 'clean', en: 'Cleans', es: 'Cargadas (clean)', k: 'pclean', build: ['dbhpc', 'kbclean', 'deadkb'] },
  { sk: 'snatch', en: 'Snatches', es: 'Arrancadas (snatch)', k: 'psnatch', build: ['dbsnatch', 'swing', 'swingdb'] },
]

/** Warm-up drills by what they get ready, and the stretches after. Seconds, never reps. */
export const WARM: { id: string; en: string; es: string; for: Pattern[]; z: Zone[]; need: KitKey[] }[] = [
  { id: '2612', en: 'Easy skipping', es: 'Comba suave', for: ['mono', 'jump'], z: ['ankle'], need: ['jumprope'] },
  { id: '3094', en: 'Jumping jacks', es: 'Jumping jacks', for: ['mono', 'jump', 'full'], z: ['ankle', 'shoulder'], need: [] },
  { id: '10759', en: 'High-knee walk', es: 'Caminar con rodillas arriba', for: ['mono', 'lunge', 'carry'], z: ['knee'], need: [] },
  { id: '1471', en: 'Inchworms', es: 'Inchworms', for: ['press', 'full', 'core', 'hinge'], z: ['shoulder', 'wrist'], need: [] },
  { id: '1604', en: "World's greatest stretch", es: 'Estiramiento del corredor con giro', for: ['lunge', 'squat', 'hinge'], z: ['wrist', 'knee'], need: [] },
  { id: '4580', en: 'Cat-cow', es: 'Gato-vaca', for: ['hinge', 'core', 'pull'], z: ['wrist'], need: [] },
  { id: '3905', en: 'Arm circles', es: 'Círculos de brazos', for: ['press', 'pull', 'full'], z: ['shoulder'], need: [] },
  { id: '3411', en: 'Hip circles', es: 'Círculos de cadera', for: ['squat', 'hinge', 'lunge', 'mono', 'carry'], z: [], need: [] },
  { id: '1503', en: 'Band pull-aparts', es: 'Aperturas con goma', for: ['press', 'pull'], z: ['shoulder'], need: ['band'] },
  { id: '7418', en: 'Glute bridges', es: 'Puente de glúteo', for: ['hinge', 'squat'], z: [], need: [] },
]
export const COOL: { id: string; en: string; es: string; for: Pattern[]; z: Zone[] }[] = [
  { id: '0945', en: "Child's pose", es: 'Postura del niño', for: ['hinge', 'pull', 'press', 'core', 'full'], z: ['knee'] },
  { id: '1511', en: 'Hamstring stretch', es: 'Estiramiento de isquios', for: ['hinge', 'mono', 'carry'], z: [] },
  { id: '1512', en: 'Quad stretch', es: 'Estiramiento de cuádriceps', for: ['squat', 'lunge', 'jump'], z: ['knee'] },
  { id: '1271', en: 'Chest and shoulder stretch', es: 'Estiramiento de pecho y hombro', for: ['press', 'full', 'pull'], z: ['shoulder'] },
  { id: '1943', en: 'Pigeon stretch', es: 'Estiramiento de la paloma', for: ['squat', 'lunge', 'hinge'], z: ['knee', 'hip'] },
  { id: '1377', en: 'Calf stretch', es: 'Estiramiento de gemelo', for: ['mono', 'jump', 'carry'], z: ['ankle'] },
  { id: '1346', en: 'Lat stretch', es: 'Estiramiento de dorsal', for: ['pull', 'core'], z: ['shoulder'] },
]

export const LEVELS: Level[] = ['beginner', 'scaled', 'rx']
export const lvl = (l: Level): 0 | 1 | 2 => (l === 'rx' ? 2 : l === 'scaled' ? 1 : 0)
export const skillOf = (a: Athlete, sk?: Skill): 'ok' | 'learning' | 'no' => (!sk ? 'ok' : a.skills[sk] || 'no')

/** Whether every piece of kit `need` asks for is there. */
export const hasKit = (kit: Kit, need: KitKey[]): boolean => need.every(n => kit.items.includes(n))

/** Why a movement cannot be programmed: 'avoid', 'zone', 'kit', 'skill', or null when it can. */
export function blocked(m: { k: string; need: KitKey[]; z: Zone[]; sk?: Skill }, a: Athlete, kit: Kit, { skill = true } = {}): 'avoid' | 'zone' | 'kit' | 'skill' | null {
  if (a.avoid.includes(m.k)) return 'avoid'
  if (m.z.some(z => a.zones.includes(z))) return 'zone'
  if (!hasKit(kit, m.need)) return 'kit'
  if (skill && skillOf(a, m.sk) !== 'ok') return 'skill'
  return null
}

/* ---------- the gym profiles openGym already has ---------- */
const FROM_EQ: Record<string, KitKey[]> = {
  barbell: ['barbell'], 'olympic barbell': ['barbell'], dumbbell: ['dumbbell'], kettlebell: ['kettlebell'], 'pull-up bar': ['pullup'],
  bench: ['bench'], 'dip bars': ['dips'], 'plyo box': ['box'], 'gymnastic rings': ['rings'], 'suspension trainer': ['rings'],
  'jump rope': ['jumprope'], 'climbing rope': ['climbrope'], 'medicine ball': ['wallball'], 'skierg machine': ['skierg'],
  sandbag: ['sandbag'], band: ['band'], 'resistance band': ['band'],
}
/** An openGym equipment profile as a WOD kit. What it has no tick for (a rower, a rack, room to run) is added by hand. */
export function kitFromEquipment(equipment: string[], u: 'kg' | 'lb'): Kit {
  const items = [...new Set(equipment.flatMap(e => FROM_EQ[e] || []))]
  return { items: [...items, 'wall'], u }
}
export const KIT_KEYS: KitKey[] = ['barbell', 'rack', 'bench', 'dumbbell', 'kettlebell', 'pullup', 'rings', 'dips', 'box', 'jumprope', 'climbrope', 'wallball', 'rower', 'airbike', 'skierg', 'sandbag', 'band', 'wall', 'run']
