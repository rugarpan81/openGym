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
  return String(raw || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    // "D.U.", "s.u.": initials with their dots
    .replace(/\b(?:[a-z]\.)+[a-z]\b\.?|\b(?:[a-z]\.){2,}/g, m => m.replace(/\./g, '') + ' ').replace(/&/g, ' and ').replace(/[^a-z0-9ñ]+/g, ' ').replace(/\boh\b/g, 'overhead')
    .replace(/\bdouble (?=(?:dbs?|kbs?|dumbbells?|kettlebells?)\b)/g, '')
    .replace(/\b(alt|alternating|alternate|alternas?|alternos?|alternando|tempo|explosiv[eoa]s?|synchro|sync|dual|dynamic|dinamic[oa]s?|strict|estrict[oa]s?|unbroken|ub|heavy|light|max|the|de|del|con|al|a la|la|el|each|per side|por lado|reps?|one|single arm|single)\b/g, ' ')
    .replace(/\s+/g, ' ').trim()
}

type Row = [RegExp, string | null, { bar?: string; db?: string; kb?: string; near?: boolean }?]
const ROWS: Row[] = [
  // Carries, bags and balls: the ball is the load of an ordinary movement
  [/shuttle/, 'wod-shuttle-run'],
  // The muscle-up is the movement, the burpee comes before it
  [/burpee.*(\bbmus?\b|\bbar (muscle|mu\b))/, '0558', { near: true }],
  [/kip(ping)? swing|swing kip/, null],
  // Names that hold the name of another movement: "inverted row" is not the rower
  [/\bt[iy]re flips?$/, '2459'],
  [/lateral bounds?/, '3095'],
  [/^swim(ming)?$|natacion|^nadar$/, '6944', { near: true }],
  [/backwards? run|run(ning)? backwards?/, '4258'],
  [/^(barbell|bb) (reverse|rear|back) lunges?$/, '0078'],
  [/weighted chin ?ups?/, '4102'],
  [/\bchin ?ups?\b/, '1326'],
  [/weighted pull ?ups?/, '0841'],
  [/^(\d+ )?l (sit )?pull ?ups?/, '3418'],
  [/ring pull ?ups?/, '5522'],
  [/ring push ?ups?/, '0662', { near: true }],
  [/inverted row|remo invertido/, '0499'],
  [/bar low row/, '0499', { near: true }],
  [/inclin.*\b(bench|press|banca)\b|\b(bench|press|banca)\b.*inclin/, '0047', { db: '0314' }],
  [/sumo dead ?lift(?! hi)/, '0117', { kb: '4046' }],
  [/rack pull/, '0074'],
  [/(?<!(stiff|straight|rigid|bent) )\bleg (romanian|rdl|dead ?lift)/, '1756', { db: '1757', kb: '1569', near: true }],
  [/^(standing |barbell |shoulder )*press behind neck|^(standing |barbell )*behind neck press/, '0788'],
  [/jump(ing)? lunges?|lunge jumps?/, '3582'],
  [/trx.*bicep/, '6232'],
  [/ghd.*hip ext|hip ext.*ghd/, '4762'],
  [/glute ham raise/, '3193'],
  [/ghd.*back ext|back ext.*ghd/, '0489', { near: true }],
  [/weighted plank/, '2135'],
  [/^plank ups?$|up (and )?down plank|plank up (and )?down/, '2978'],
  [/^bar hang$/, '5055', { near: true }],
  [/^arch (hold|rock)s?$/, '3436', { near: true }],
  [/^high knees?$/, '3556', { near: true }],
  [/sled sprint|sprint sled/, '4428', { near: true }],
  [/^vuelos? posterior(es)?$/, '0380'],
  [/^walking (lunge|zancada)s?$|^(barbell|bb|dumbbell|db|kettlebell|kb) walking lunges?$/, '1460', { bar: '5823', db: '4295', kb: '3574' }],
  [/over ?head (carry|walk)(?!.*lunge)/, '2914', { db: '2913', kb: '4244' }],
  [/suitcase.*(carry|walk)/, '2918', { db: '2910', kb: '2910' }],
  // Warm-up drills and floor work with a name of their own, before the words they share with a lift
  [/australian|low bar.*(pull|row)/, '4921', { near: true }],
  [/(shoulder|hip|spinal|spine|torso|wrist).*\b(squat|lunge)|squat.*(mobility|therapy|rack$)/, null],
  [/front rack.*carry/, '2133', { db: '2917', kb: '3576', near: true }],
  [/goblet.*lunge/, '4295', { kb: '3574' }],
  [/goblet.*step ?up|step ?up.*goblet/, '0431', { near: true }],
  [/(push press|push jerk).*snatch grip/, '1200', { near: true }],
  [/snatch dead ?lift|dead ?lift snatch/, '1535'],
  [/dead ?lift hi.*pull/, '1199', { kb: '4132' }],
  [/landmine squat/, '7626'],
  [/turkish|\btgu\b/, '0551'],
  [/renegade|plank.*\brows?\b/, '2980', { kb: '0521' }],
  [/gorill?a ?rows?/, '7230'],
  [/pallof/, '4240'],
  [/pull ?aparts?/, '4568'],
  [/arnold/, '4108', { kb: '0523' }],
  [/\bz ?press/, '4866', { db: '5667', kb: '9703' }],
  [/floor press/, '2982', { near: true }],
  [/landmine.*(rotation|twist|180)(?!.*press)/, '0562'],
  [/landmine.*press/, '5094'],
  [/jefferson curl/, '10857', { db: '7329' }],
  [/windmill/, '3908', { db: '4901', kb: '0554' }],
  [/dead ?bugs?/, '0276', { kb: '4047' }],
  [/shoulder taps?/, '3699'],
  [/reverse nordic|assisted.*nordic/, null],
  [/nordic/, '7746'],
  [/(ball|\bmb\b).*(hamstring|leg) curl/, '5036', { near: true }],
  [/wall ?sit/, '7557'],
  [/\bl ?sit\b(?!.*raise)/, '3419', { near: true }],
  [/flutter/, '0459'],
  [/clamshell/, '9849', { near: true }],
  [/dead hang|passive hang/, '5055'],
  [/burpee.*broad/, '1160', { near: true }],
  [/dep?t?h?t?.*broad/, '4843'],
  [/broad jump/, '1600'],
  [/\bdep?t?h?t? jump/, '4844'],
  [/tuck jump/, '1570'],
  [/lateral jump/, '11782'],
  [/(lateral|shoulder) raise/, '0334'],
  [/split squat/, '3030', { db: '2960', kb: '2960' }],
  [/^(?!.*jump).*step ?down/, '4256', { near: true }],
  [/(kb|kettlebell|db|dumbbell|plank).*(pull|drag) ?through/, '7229', { db: '5497' }],
  [/kang squat|pull ?through|drag through/, null],
  [/muscle snatch/, '1526'],
  [/snatch balance/, '1534'],
  [/snatch pull/, '0776'],
  [/clean high ?pull/, '5705'],
  [/clean pull/, '1517'],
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
  [/(plate|disc|disco)s? .*(ground to over ?head|\bg2oh?\b|\bgtoh?\b)|(ground to over ?head|\bg2oh?\b|\bgtoh?\b).*\b(plate|disc|disco)\b/, 'wod-plate-g2oh'],
  [/ground to (over ?head|shoulder)|\bg2oh?\b|\bgtoh?\b/, null],
  [/shoulders? to over ?head|\bs2oh?\b|\bstoh?\b|\bsht?oh?t?h?\b/, '1200', { db: '1700', kb: '0540', near: true }],
  [/devil/, '4164'],
  [/cluster/, '5192'],
  [/^(db|dumbbell)s? hang power (clean|c) (and )?j(erk)?s?$/, '4740'],
  [/hang.*clean (and )?(jerk|press)|hang c and j/, '5122', { db: '4377', kb: '4542', near: true }],
  [/clean (and )?jerk|\bc ?and ?j\b|\bcj\b|dos tiempos/, '5122', { db: '4439', kb: '4542' }],
  [/^hang power$/, '1520', { db: '4739', near: true }],
  [/hang power (clean|cl)s?\b/, '5704', { db: '4739', kb: '0535' }],
  [/hang.*clean/, '1520', { db: '4739', kb: '0535' }],
  [/muscle ?(clean|cl)\b/, '5075'],
  [/power ?(clean|cl)s?\b/, '0648', { db: '4889', kb: '4543' }],
  [/squat clean(?!.*thruster)/, '5287', { db: '0295', kb: '4543' }],
  [/\bcleans?\b|cargada/, '0648', { db: '0295', kb: '4543', near: true }],
  [/hang.*snatch/, '1522', { db: '10044', kb: '4532' }],
  [/power snatch/, '1530', { db: '3888', kb: '4532' }],
  [/snatch|arrancada/, '1533', { db: '3888', kb: '4532' }],
  [/thruster/, '3305', { db: '2968', kb: '0550' }],
  [/sumo.*high ?pull|\bsdhp\b/, '1199', { kb: '4132' }],
  [/romanian|\brdl\b|rumano/, '0085', { db: '1459' }],
  [/dead ?lifts?|deadflit|peso muerto|\bdl\b/, '0032', { db: '0300', kb: '3322' }],
  [/split jerk/, '1538', { db: '4389', kb: '0527' }],
  [/jerk/, '1529', { db: '4389', kb: '0527' }],
  [/push ?pres+\b/, '1200', { db: '1700', kb: '0540' }],
  // Before the presses
  [/hspu|hand ?stand push|flexion(es)? .*pino/, '5151'],
  [/hand ?stand walk|\bhsw\b/, '4376'],
  [/hand ?stand hold|pino/, '6545'],
  [/bench press|press banca/, '0025', { db: '0289' }],
  [/shoulder press|military|press militar|\bpress estricto|^press$|^barbell press$|^(db|dumbbell) press$|^(db |kb |dumbbell |barbell |standing )*press( from.*)?$|shouder press/, '1165', { db: '0426', kb: '3572' }],
  // Squats
  [/over ?head squat|\bohs\b/, '0069', { db: '3709' }],
  [/jump(ing)? squat|squat jump|sentadilla.*salto/, '0514'],
  [/front squat|sentadilla frontal|\bfs\b/, '0042', { db: '2966', kb: '0533' }],
  [/back squat|sentadilla trasera|\bbs\b/, '0043'],
  [/goblet/, '0534', { db: '1760', kb: '0534' }],
  [/pistol/, '1759'],
  [/air squat|^as$|sentadillas? (al )?aire/, '3948'],
  // Boxes and lunges
  [/burpee.*box|box.*burpee/, '8704'],
  [/burpee.*(over|sobre).*(db|dumbbell|mancuerna)/, '10182'],
  [/burpee.*(over|sobre|facing).*\b(bar|barra|barbell|bb)\b|bar(bell)? facing.*burpee|burpees? bar facing/, 'wod-burpee-over-bar'],
  [/burpee.*(over|sobre|target|bar\b)/, '1160', { near: true }],
  [/burpee/, '1160'],
  [/down ?(and )?ups?\b/, '1160', { near: true }],
  [/box jump.*over/, '3887'],
  [/box jump|salto.*cajon/, '3650'],
  [/step ?over/, '4579', { db: '9612', near: true }],
  [/step ?ups?|subidas?.*cajon/, '4579', { bar: '0114', db: '0431' }],
  [/over ?head.*lunge|\bohl\b/, '3725', { db: '5076', kb: '5071' }],
  [/front rack.*lunge/, '3399', { db: '3398', kb: '4441' }],
  [/lunge|zancada/, '1581', { bar: '0054', db: '4295', kb: '3574' }],
  // Hips
  [/swing|\bkbs\b/, '0549', { db: '3368' }],
  [/hip thrust/, '1060', { db: '4742', kb: '4742', near: true }],
  [/glute bridge|puente.*gluteo/, '6435'],
  [/good ?morning/, '0044', { db: '6424', kb: '4817' }],
  [/hip extension/, '2769'],
  // The rig and the rings
  [/\bjump(ing)?\b.*(\bc2bs?\b|chest to bar|\bctb\b)|(\bc2bs?\b|chest to bar|\bctb\b).*\bjump/, '1198', { near: true }],
  [/\bc2bs?\b|chest to bar|\bctb\b/, 'wod-chest-to-bar'],
  [/t2b|toes? to bar|\bttb\b/, '3891'],
  [/toes? to (ring|kb|target)/, '3891', { near: true }],
  [/k2e|knees? to (elbow|chest)|knee raise/, '9819'],
  [/\brmus?\b|ring (muscle|mus?\b)/, '0631'],
  [/\bbmus?\b|muscle ?ups?\b|\bmus?\b/, '0558'],
  [/scap.*push/, '3021'],
  [/scap.*pull/, '0688'],
  [/scap|escapula/, null],
  [/jump(ing)? pull|dominadas?.*salto/, '1198'],
  [/ring ?rows?|remo.*anillas/, '4921'],
  [/pull ?ups?|dominadas?|\bpus?\b/, '0652'],
  [/legless|rope climb|trepa/, '0680'],
  [/ring ?dips?|fondos.*anillas/, '0677'],
  [/(box|bench|banco|cajon) ?dips?|fondos.*(banco|cajon)/, '0129', { near: true }],
  [/\bdips?\b|fondos/, '0251'],
  // The floor
  [/hand release|\bhrpu\b|\bhr push/, '3947'],
  [/knee push/, '3211'],
  [/pike push/, '2921'],
  [/push ?ups?|(?<!(shoulder|hip|knee|spinal|spine|hombro|cadera|trunk|torso|palmar) )flexion/, '0662'],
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
  [/jump(ing)? jack/, '3094'],
  [/bear crawl/, '3360'],
  [/inch ?worm|walk ?outs?/, '1471'],
  // Rows of a bar, before the rower
  [/bent ?over row|pendlay|barbell row|db row|dumbbell row|kb row|kettlebell row|remo con barra/, '0027', { db: '0293', kb: '6156' }],
  // The engine
  [/double ?unders?|\bdus?\b|dobles/, '3885'],
  [/triple ?unders?/, '3885', { near: true }],
  // "Single" is one of the words left out above
  [/^unders?$|single ?unders?|\bsus?\b|comba|skipping/, '2612'],
  [/(air|assault|echo|fan) ?bike|\baab\b|\becho\b|bici.*aire/, '3893'],
  [/bike? ?erg|\bbikes\b|\bbike\b|\bbici\b/, '2138'],
  [/\bski(ing)?\b|ski ?erg/, '2142'],
  [/(band|plate|disc).*\brow\b/, null],
  [/\b(dbs?|kbs?|dumbbell|kettlebell|unilateral|barbell)\b.*\brow\b/, '0027', { db: '0293', kb: '6156' }],
  [/sprint(?!.*machine)/, '0685'],
  [/\brow(ing|er)?\b|\bremo\b/, '1161'],
  [/\b(run|running|jog|jogging|carreras?|correr|corriendo|trote|trotar)\b/, '0685'],
  [/^(squats?|sentadillas?)$/, '3948'],
  [/squats?|sentadillas?/, '3948', { near: true }],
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
  // "Machine", "Cal erg": the box leaves it open, so which one is asked
  if (/^(sprint )?(cals? )?(erg|machines?|erg machines?|cardio)( cals?)?$/.test(p)) return { id: null, others: ['1161', '2142', '2138', '3893'].filter(real) }
  // How many dumbbells is among the words left out above, and here it is another exercise
  if (named === 'db' && /hang .*(clean (and )?jerk|\bc and j\b)/.test(p) && /\b(one|single|1|alt\w*|una?)\b/i.test(raw) && !/\b(two|2|double|dual|dos)\b/i.test(raw)) return { id: 'wod-one-db-hang-cj' }
  const rows = /sandbag|\bsaco\b/.test(p) ? BAG : ROWS
  const row = rows.find(r => r[0].test(p))
  if (row) {
    const [, bar, o = {}] = row
    const bell = named || (heavy > 0 && heavy <= 30 && o.db && !/\b(burpee|step|lunge|bridge)/.test(p) ? 'db' : null)
    const id = (bell ? o[bell] : null) || bar
    if (id && real(id)) return { id: canonicalExId(id), ...(o.near && bell !== 'db' ? { near: true } : {}) }
  }
  const hit = exerciseCandidates(p) as { id: string | null; candidates: string[]; kind?: string }
  if (hit.id && (hit.kind === 'alias' || hit.kind === 'exact')) return { id: hit.id }
  // Every word of it is in one longer name ("downward dog"): that one, said to be the closest.
  // One word on its own ("kipping", "advanced") says too little: offered, not taken.
  if (hit.id && p.includes(' ')) return { id: hit.id, near: true }
  return { id: null, others: [...new Set([...(hit.id ? [hit.id] : []), ...(hit.candidates || [])])].slice(0, 4) }
}
