// The movements as a box writes them on its board ("Alt. Medball Lunges", "2 DB Snatch", "T2B"),
// matched to the catalogue. The first line that fits wins, so the narrow ones come first. `near`
// says the catalogue has no such movement and this is the closest one: the screen says so, and the
// athlete can pick another. What is not here is looked up by its own name, and what is not found
// stays without an exercise. Never guessed.
import { EXIDX, canonicalExId } from '../exercises.ts'
import { exerciseCandidates } from '../import-csv.js'

export type Bell = 'bar' | 'db' | 'kb'
export interface Match { id: string | null; near?: boolean; /** What to offer when nothing was found. */ others?: string[] }

/** Lower case, no accents, no punctuation, and without the words that only say how it is done. */
export function plainName(raw: string): string {
  return String(raw || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9ñ]+/g, ' ')
    .replace(/\b(alt|alternating|alternate|alternas?|alternos?|alternando|tempo|explosiv[eoa]s?|synchro|sync|dual|dynamic|dinamic[oa]s?|strict|estrict[oa]s?|unbroken|ub|heavy|light|max|the|de|del|con|al|a la|la|el|each|per side|por lado|reps?|one|single arm|single)\b/g, ' ')
    .replace(/\s+/g, ' ').trim()
}

type Row = [RegExp, string | null, { db?: string; kb?: string; near?: boolean }?]
const ROWS: Row[] = [
  // Carries, bags and balls: the ball is the load of an ordinary movement
  [/shuttle/, '0685'],
  [/farmer/, '2133', { db: '2917', kb: '3576' }],
  [/sandbag|\bsaco\b/, null],
  [/(med(icine)? ?ball|\bmb\b|\bball\b|balon).*(sit ?up|abdominal)/, '6555'],
  [/(med(icine)? ?ball|\bmb\b|balon).*(step ?up)/, '4579'],
  [/(med(icine)? ?ball|\bmb\b|balon).*(lunge|zancada)/, '1581'],
  [/(med(icine)? ?ball|\bmb\b|balon).*(squat|sentadilla)/, '10384', { near: true }],
  [/(med(icine)? ?ball|\bmb\b|balon).*(clean)/, '10385', { near: true }],
  [/(med(icine)? ?ball|\bmb\b|balon).*(thruster)/, '2458', { near: true }],
  [/bear ?hug.*carry/, '10387'],
  [/(med(icine)? ?ball|\bmb\b|balon).*(slam)|\bslam ?balls?\b|ball slam/, '1354'],
  [/(med(icine)? ?ball|\bmb\b|balon).*(good ?morning)/, '5555', { near: true }],
  [/wall ?balls?|\bwbs?\b|\bwbs\b/, '2458'],
  // Olympic lifts and their pieces
  [/ground to (over ?head|shoulder)|\bg2oh?\b|\bgtoh?\b/, null],
  [/shoulders? to over ?head|\bs2oh?\b|\bstoh?\b/, '1200', { db: '1700', kb: '0540', near: true }],
  [/devil/, '4164'],
  [/cluster/, '5192'],
  [/hang.*clean (and )?(jerk|press)|hang c and j/, '5122', { db: '4377', kb: '4542', near: true }],
  [/clean (and )?jerk|\bc ?and ?j\b|\bcj\b|dos tiempos/, '5122', { db: '4439', kb: '4542' }],
  [/^hang power$/, '1520', { db: '4739', near: true }],
  [/hang.*clean/, '1520', { db: '4739', kb: '0535' }],
  [/muscle ?(clean|cl)\b/, '5075'],
  [/power ?(clean|cl)s?\b/, '0648', { db: '4889', kb: '4543' }],
  [/\bcleans?\b|cargada/, '0648', { db: '0295', kb: '4543', near: true }],
  [/hang.*snatch/, '1522', { db: '10044', kb: '4532' }],
  [/power snatch/, '1530', { db: '3888', kb: '4532' }],
  [/snatch|arrancada/, '1533', { db: '3888', kb: '4532' }],
  [/thruster/, '3305', { db: '2968', kb: '0550' }],
  [/sumo.*high ?pull|\bsdhp\b/, '1199', { kb: '4132' }],
  [/romanian|\brdl\b|rumano/, '0085', { db: '1459' }],
  [/dead ?lifts?|peso muerto|\bdl\b/, '0032', { db: '0300', kb: '3322' }],
  [/split jerk/, '1538', { db: '4389', kb: '0527' }],
  [/jerk/, '1529', { db: '4389', kb: '0527' }],
  [/push ?press/, '1200', { db: '1700', kb: '0540' }],
  // Before the presses
  [/hspu|hand ?stand push|flexion.*pino/, '5151'],
  [/hand ?stand walk|\bhsw\b/, '4376'],
  [/hand ?stand hold|pino/, '6545'],
  [/bench press|press banca/, '0025', { db: '0289' }],
  [/shoulder press|military|press militar|\bpress estricto|^press$|^barbell press$|^db press$|^dumbbell press$/, '1165', { db: '0426', kb: '3572' }],
  // Squats
  [/over ?head squat|\bohs\b/, '0069', { db: '3709' }],
  [/jump(ing)? squat|squat jump|sentadilla.*salto/, '0514'],
  [/front squat|sentadilla frontal|\bfs\b/, '0042', { db: '2966', kb: '0533' }],
  [/back squat|sentadilla trasera|\bbs\b/, '0043'],
  [/goblet/, '0534', { db: '1760', kb: '0534' }],
  [/pistol/, '1759'],
  [/air squat|\bas\b|sentadillas? (al )?aire/, '3948'],
  // Boxes and lunges
  [/burpee.*box|box.*burpee/, '8704'],
  [/burpee.*(over|sobre).*(db|dumbbell|mancuerna)/, '10182'],
  [/burpee.*(over|sobre|target|bar\b)/, '1160', { near: true }],
  [/burpee/, '1160'],
  [/down ?ups?\b/, '1160', { near: true }],
  [/box jump.*over/, '3887'],
  [/box jump|salto.*cajon/, '3650'],
  [/step ?over/, '4579', { db: '9612', near: true }],
  [/step ?ups?|subidas?.*cajon/, '4579', { db: '0431' }],
  [/over ?head.*lunge|\bohl\b/, '3725', { db: '5076', kb: '5071' }],
  [/front rack.*lunge/, '3399', { db: '3398', kb: '4441' }],
  [/lunge|zancada/, '1581', { db: '4295', kb: '3574' }],
  // Hips
  [/swing|\bkbs\b/, '0549', { db: '3368' }],
  [/hip thrust/, '1060', { db: '4742', kb: '4742', near: true }],
  [/glute bridge|puente.*gluteo/, '6435'],
  [/good ?morning/, '0044', { db: '6424', kb: '4817' }],
  [/hip extension/, '2769'],
  // The rig and the rings
  [/\bc2bs?\b|chest to bar|\bctb\b/, '0652', { near: true }],
  [/t2b|toes? to bar|\bttb\b/, '3891'],
  [/k2e|knees? to elbow|knee raise/, '9819'],
  [/\brmus?\b|ring muscle/, '0631'],
  [/\bbmus?\b|muscle ?ups?\b|\bmus?\b/, '0558'],
  [/scap.*push/, '3021'],
  [/scap/, '0688'],
  [/jump(ing)? pull|dominadas?.*salto/, '1198'],
  [/ring ?rows?|remo.*anillas/, '4921'],
  [/pull ?ups?|dominadas?|\bpus?\b/, '0652'],
  [/legless|rope climb|trepa/, '0680'],
  [/ring ?dips?|fondos.*anillas/, '0677'],
  [/(box|bench|banco|cajon) ?dips?|fondos.*(banco|cajon)/, '0129', { near: true }],
  [/\bdips?\b|fondos/, '0251'],
  // The floor
  [/hand release|\bhrpu\b|\bhr push/, '0662', { near: true }],
  [/knee push/, '3211'],
  [/pike push/, '2921'],
  [/push ?ups?|flexion/, '0662'],
  [/wall ?(walk|climb)/, '5234'],
  [/ghd/, '10639'],
  [/sit ?ups?|abmat|abdominales/, '6555'],
  [/tuck ?ups?\b/, '3969'],
  [/\bv ?ups?\b/, '3622'],
  [/b[iy]c[iy]cle ?crunch/, '6211'],
  [/(unilateral|leg).*hamstring bridge/, '9359', { near: true }],
  [/hamstring bridge/, '8358', { near: true }],
  [/curl.*bicep|bicep.*curl|^curls?$|^(db|dumbbell|barbell|kb|kettlebell) curls?$/, '0031', { db: '0294' }],
  [/pogo/, '9070'],
  [/cat ?cow/, '4580'],
  [/pid?geon/, '1943', { near: true }],
  [/thoracic extension/, '11572', { near: true }],
  [/hollow (hold|body)/, '1246'],
  [/hollow/, '5649'],
  [/russian twist/, '0687', { db: '3449', kb: '4393' }],
  [/plank|plancha/, '0463'],
  [/superman/, '3436'],
  [/mountain climber|escalador/, '0630'],
  [/jumping jack/, '3094'],
  [/bear crawl/, '3360'],
  [/inch ?worm|walk ?outs?/, '1471'],
  // Rows of a bar, before the rower
  [/bent ?over row|pendlay|barbell row|db row|dumbbell row|kb row|kettlebell row|remo con barra/, '0027', { db: '0293', kb: '6156' }],
  // The engine
  [/double ?unders?|\bdus?\b|dobles/, '3885'],
  [/single ?unders?|\bsus?\b|comba|skipping/, '2612'],
  [/(air|assault|echo|fan) ?bike|\becho\b|bici.*aire/, '3893'],
  [/bike ?erg|\bbike\b|\bbici\b/, '2138'],
  [/ski/, '2142'],
  [/\brow(ing|er)?\b|\bremo\b/, '1161'],
  [/\b(run|running|carrera|correr)\b/, '0685'],
  [/squats?|sentadillas?/, '3948'],
]
const BAG: Row[] = [[/lunge|zancada/, '9940'], [/carry|walk|paseo/, '10387'], [/squat|sentadilla/, '10384'], [/clean|shoulder|hombro/, '10385'], [/dead/, '10383'], [/row|remo/, '10389']]

export const bellIn = (plain: string): Bell | null => (/\b(dbs?|dumb ?bells?|mancuernas?)\b/.test(plain) ? 'db' : /\b(kbs?|kettle ?bells?|rusas?|pesa rusa)\b/.test(plain) ? 'kb' : /\b(bar ?bell|bb|barra)\b/.test(plain) ? 'bar' : null)
const real = (id: string): boolean => Object.hasOwn(EXIDX, canonicalExId(id))

/**
 * The exercise a name stands for. `heavy` is the heaviest figure written beside it, in kg: a lift
 * that can be done with a bar or with dumbbells, at a weight no bar is loaded to, is the dumbbell one.
 */
export function matchName(raw: string, heavy = 0): Match {
  const p = plainName(raw)
  if (!p) return { id: null }
  const named = bellIn(p)
  const rows = /sandbag|\bsaco\b/.test(p) ? BAG : ROWS
  const row = rows.find(r => r[0].test(p))
  if (row) {
    const [, bar, o = {}] = row
    const bell = named || (heavy > 0 && heavy <= 30 && o.db && !/\b(burpee|step|lunge|bridge)/.test(p) ? 'db' : null)
    const id = (bell === 'db' || bell === 'kb' ? o[bell] : null) || bar
    if (id && real(id)) return { id: canonicalExId(id), ...(o.near && bell !== 'db' ? { near: true } : {}) }
  }
  const hit = exerciseCandidates(p) as { id: string | null; candidates: string[]; kind?: string }
  if (hit.id && (hit.kind === 'alias' || hit.kind === 'exact')) return { id: hit.id }
  // Every word of it is in one longer name ("downward dog"): that one, said to be the closest.
  if (hit.id) return { id: hit.id, near: true }
  return { id: null, others: (hit.candidates || []).slice(0, 4) }
}
