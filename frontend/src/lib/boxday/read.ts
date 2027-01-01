// A box's session read off its text, the way it is posted in the box's own app: "WOD: 2 Rounds
// (4´ ON x 2´ OFF) (T.C. 36´)", "A) 5 Power Clean (60/40)". Rules only, so it works with no
// connection, and the same text always reads the same.
//
// WHAT IT CANNOT READ IT SAYS. Every line ends up as a movement, a clock, a note, or `unread`; none
// is dropped, and the text itself is kept with the workout. A clock is never made up: a part
// without one is a list of movements.
//
// THE SHAPE. A day is parts (warm-up, strength, WOD), a part has one clock and blocks. A block is
// what one turn of the clock holds: a single one for "4 rounds of", one per letter for "A) B) C)",
// one per minute in an EMOM.
import { matchName, plainName } from './names.ts'

export type PartKind = 'warm' | 'strength' | 'skill' | 'wod' | 'cool'
export type Clock =
  /** `sets` of them, `rest` seconds between; with more blocks, each its own AMRAP in turn. */
  /** `caps`, `rests`: turn by turn, when they are not all the same. */
  | { mode: 'amrap'; cap: number; sets: number; rest: number; caps?: number[]; rests?: number[] }
  /** `ladder` n: 1, then 2-1, then 3-2-1, up to n. */
  | { mode: 'fortime'; rounds: number; cap: number; scheme?: number[]; ladder?: number }
  /** A turn every `every` seconds, the blocks in turn, `rounds` times through all of them. */
  /** `turns`: how many there are when they do not come to whole rounds ("EMOM 10´" of three). */
  | { mode: 'every'; every: number; rounds: number; cap: number; turns?: number }
  /** `rest`: between rounds, instead of the `off`. `turns` as in `every`. */
  | { mode: 'onoff'; on: number; off: number; rounds: number; cap: number; rest?: number; turns?: number }
  | { mode: 'sets'; rounds: number; rest: number; cap: number }
  | { mode: 'list' }

/** One way of doing a movement: "BMU / RMU / Ring Dips" has three. */
export interface Opt {
  name: string
  /** One figure, or what is written for men and for women. */
  n?: [number, number]
  unit?: 'reps' | 'm' | 'cal' | 'sec'
  /** "8-12": from, to. */
  range?: [number, number]
  max?: boolean
  /** "5-5-3-3-1-1": reps set by set. */
  seq?: number[]
  /** "16 x 7.5 m": metres each. */
  each?: number
  sets?: number
  w?: [number, number]
  /** How high the box is, in cm (or inches): never kilos. */
  h?: [number, number]
}
export interface Move { raw: string; opts: Opt[]; notes: string[]; /** Joined to the one before: a complex. */ plus?: boolean; /** Before or after the rounds, not in each: "Cash in". */ once?: boolean; /** What the board calls that. */ lead?: string; /** After them: "Cash out". */ last?: true; /** Shared with a partner, rep by rep or metre by metre: about half of it is theirs. */ half?: true; /** At once, with a weight for the bar and one for the dumbbells: half the reps with each. */ split?: true }
export interface Block { label: string; /** Its own length when it is not the others': "AMRAP B 8´". */ cap?: number; /** The rest written after it, in seconds. */ after?: number; /** Turns it lasts: "3´ - 4´ - 5´) 600 m Run". */ span?: number; moves: Move[]; notes: string[]; /** A turn of the clock to rest in: "3´) Rest". */ rest?: boolean }
export interface Part { kind: PartKind; title: string; clock: Clock; blocks: Block[]; notes: string[]; unread: string[]; /** "21-15-9" on some lines only, and no rounds in the text: whoever did it has to look. */ mixed?: true }
export interface BoxText { title: string; parts: Part[] }

export const TEXT_MAX = 6000

/* ---------- the marks a phone keyboard makes of minutes and seconds ---------- */

function marks(s: string): string {
  return s.replace(/\bamarp\b/gi, 'AMRAP').replace(/\b([dsm])\.\s?u\b\.?/gi, x => x[0]!.toUpperCase() + 'U')
    // "18/15 cal erg - 15/12 cal echo": one or the other
    .replace(/([a-z])[ \t]*[-–][ \t]*(?=\d+(?:\s*\/\s*\d+)?\s*(?:cals?\b\.?\s*)?(?:echo|bike|erg|row|ski|assault|machine)\b)/gi, '$1 / ')
    // "Row - Ski": one machine or the other
    .replace(/\b(row|remo|ski|bike|bici|erg|echo|assault)[ \t]+[-–][ \t]+(?=(?:row|remo|ski|bike|bici|echo|assault|air ?bike)\b)/gi, '$1 / ')
    .replace(/(\d)\s?[´'’′]:(?=\d{2})/g, '$1:').replace(/(\d)\s?[´'’‘`′]{3}/g, '$1″').replace(/[\u200b\u00a0]/g, ' ').replace(/[×✕]/g, 'x').replace(/[–—−]/g, '-')
    .replace(/(\d)\s?(?:´´|''|’’|‘‘|``|′′|"|“|”|¨|″)/g, '$1″')
    .replace(/(\d)\s?[´'’‘`′]/g, '$1′')
    // "1´ )", "Rest 1:30 ¨": the mark is alone after a space
    .replace(/(\d)\s+″/g, '$1″').replace(/(:\d{2})[″′]/g, '$1')
}
const TIME = String.raw`(?:\d+:\d{2}|\d+(?:[.,]\d+)?\s*(?:′|min(?:utos?|utes?|s)?\b\.?)(?:\s*\d+\s*(?:″|s(?:eg|ec)?\w*\b)?)?|\d+\s*(?:″|s(?:eg|ec)?(?:undos?|onds?|s)?\b\.?))`
const num = (s: string): number => Number(s.replace(',', '.'))
/** Seconds of what TIME matched; a bare number is `bare` seconds each (60: minutes). */
export function secondsOf(s: string, bare = 60): number {
  const x = s.trim().toLowerCase()
  let m = /^(\d+):(\d{2})/.exec(x)
  if (m) return Number(m[1]) * 60 + Number(m[2])
  m = /^(\d+(?:[.,]\d+)?)\s*(?:′|min)/.exec(x)
  if (m) { const rest = /(?:′|min\w*\.?)\s*(\d+)/.exec(x); return Math.round(num(m[1]!) * 60 + (rest ? Number(rest[1]) : 0)) }
  m = /^(\d+)\s*(?:″|s)/.exec(x)
  if (m) return Number(m[1])
  return Math.round(num(x) * bare)
}

/* ---------- a clock ---------- */

interface Found { amrap?: number; /** "AMRAP 5´-4´-3´". */ caps?: number[]; sets?: number; every?: number; total?: number; on?: number; off?: number; rounds?: number; cap?: number; scheme?: number[]; ladder?: number; fortime?: boolean; rest?: number; left: string }
const T = (src: string): RegExp => new RegExp(src.replace(/TIME/g, TIME), 'i')

/** Every piece of a clock in a line, and what is left of it. */
export function clockIn(line: string): Found {
  const f: Found = { left: line.replace(/[,(]?\s*start(?:ing|s)?\s+at\s+\d+:\d{2}\)?/i, ' ') }
  const take = (re: RegExp, set: (m: RegExpExecArray) => void): boolean => {
    const m = re.exec(f.left)
    if (!m) return false
    set(m)
    f.left = f.left.slice(0, m.index) + ' ' + f.left.slice(m.index + m[0].length)
    return true
  }
  take(T(String.raw`(?:\bt\.?\s?c\.?|time\s*cap|\bcap)\s*[:.=]?\s*(TIME|\d+)`), m => { f.cap = secondsOf(m[1]!) })
  take(T(String.raw`(TIME)\s*(?:on|work|trabajo)\b\s*(?:[x/:,.+-]\s*)*(TIME)\s*(?:off|rest|descanso)\b`), m => { f.on = secondsOf(m[1]!); f.off = secondsOf(m[2]!) })
  take(T(String.raw`(?:rest|descans[oa]r?)\s*[:.-]?\s*(TIME)(?:\s*(?:btw|between|entre|x)\s*(?:amraps?|rounds?|sets?|series|rondas?)?)?|(TIME)\s*(?:rest|descanso)\b`), m => { f.rest = secondsOf(m[1] || m[2]!) })
  take(/\btabata\b/i, () => { f.on = 20; f.off = 10; f.rounds = 8 })
  // Bare figures are lengths when there are three or more: "AMRAP 8 - 10 burpees" is one.
  take(T(String.raw`\bamraps?\s*:?\s*(TIME(?:\s*[-/]\s*TIME)+|\d+(?:\s*[-/]\s*\d+)+\s*[-/]\s*(?:TIME|\d+))(?=\s*(?:$|[,;:.(/-]))`), m => { f.caps = m[1]!.split(/[-/]/).map(x => secondsOf(x)); f.amrap = f.caps[0]! })
  if (!f.caps) take(T(String.raw`(?:(\d+)\s*x\s*)?(?:amrap\s*(?:de|of|in|en|:|-)?\s*(TIME|\d+)|(TIME)\s*amrap)`), m => { f.amrap = secondsOf(m[2] || m[3]!); if (m[1]) f.sets = Number(m[1]) })
  take(T(String.raw`\be(\d*)mom\b\s*(?:de|of|:|-|x|for)?\s*(TIME|\d+)?`), m => { f.every = (Number(m[1]) || 1) * 60; if (m[2]) f.total = secondsOf(m[2]) })
  take(T(String.raw`\b(?:every|cada)\s*(TIME|\d+)`), m => { f.every = secondsOf(m[1]!) })
  take(/\b(12 days|days? of|12 dias|dias de navidad|ladder|escalera)\b/i, () => { f.ladder = 1; f.fortime = true })
  if (f.ladder) f.left = line
  take(/\b(\d+)\s*(?:rounds?|rondas?|rds?|sets?|series|rft|vueltas?)\b(?:\s*(?:of|de)\b)?/i, m => { f.rounds = Number(m[1]); if (/rft/i.test(m[0])) f.fortime = true })
  take(/\bfor\s*time\b|\bpor tiempo\b|\brft\b|\bft\b/i, () => { f.fortime = true })
  take(/(?:^|\s)(\d+(?:\s*-\s*\d+){2,})(?=\s|$|:)/, m => { f.scheme = m[1]!.split('-').map(Number) })
  if ((f.every || f.on) && !f.total) take(T(String.raw`(?:for|durante|x)\s*(TIME)`), m => { f.total = secondsOf(m[1]!) })
  if (f.cap && f.ladder) f.left = f.left.replace(T(String.raw`\(?\s*(?:t\.?\s?c\.?|time\s*cap|cap)\s*[:.=]?\s*(?:TIME|\d+)\s*\)?`), ' ')
  return f
}
/** Words beside a clock that name no movement: "3 rounds for quality", "4 rounds, 3 rest BTR". */
const FILL = /\b(quality|calidad|accumulate|complete|to|in|m[aá]x(?:im[oa]s?)?|reps?|repeticiones|durante|open|workouts?|solo|barra|same|weight|bt[ra]|rest|partner|alt|alternat\w*|sets?|rondas?|series|por|advanced|avanzad[oa]s?|novel|start(?:ing)?|at|and|y|a|the)\b/gi
const BITS = /\b(alternating|alternado|alternando|btw|between|amraps?|same weight|x|of|de|for|rounds?|then|min|rest|bt[ra])\b/gi
/** What a clock line says besides the clock: a name, or nothing. */
const titleOf = (left: string): string => left.replace(/\(\s*(?:[xX/:,-]|alternating|\s)*\)/g, ' ').replace(/[()]/g, ' ').replace(/\s+/g, ' ').replace(/^[\s:;/.,x-]+|[\s:;/.,x-]+$/g, '').trim()
const isClock = (f: Found): boolean => !!(f.amrap || f.every || f.on || f.cap || f.fortime || f.rounds || f.scheme || f.ladder)

/** Turns of the clock in one go through the blocks. */
const turnsOf = (p: Part): number => Math.max(1, p.blocks.reduce((n, b) => n + (b.span || 1), 0))

/** Rounds the lines give by themselves: 3 when all are "21-15-9 …", 0 when none is, -1 when they do not agree. */
const seqRounds = (p: Part): number => {
  const n = p.blocks.flatMap(b => b.moves).filter(m => !m.once).map(m => m.opts[0]!.seq?.length || 0)
  return n.every(x => x === n[0]) ? n[0] || 0 : -1
}

function amrapOf(f: Found, p: Part, cap: number, sets: number, rest: number): Clock {
  const n = Math.max(1, p.blocks.length)
  if (f.caps && n === 1) sets = f.caps.length
  // More lengths than blocks, or fewer: which is whose is not known.
  else if (f.caps && f.caps.length !== n) cap = 0
  const turns = Array.from({ length: sets * n }, (_, i) => i)
  const caps = turns.map(i => (cap && f.caps ? f.caps[i % f.caps.length]! : p.blocks[i % n]?.cap || cap))
  const rests = turns.slice(1).map(i => p.blocks[(i - 1) % n]?.after ?? rest)
  return { mode: 'amrap', cap, sets, rest, ...(caps.some(x => x !== cap) ? { caps } : {}), ...(rests.some(x => x !== rest) ? { rests } : {}) }
}
/** The clock of a part from what its lines said, once its blocks are known. */
function clockOf(f: Found, p: Part): Clock {
  const turns = turnsOf(p)
  const cap = f.cap || 0
  // "AMRAP A", "AMRAP B": each its own, taken in turn, under "2 rounds, 4 on, 2 off" or with its own time
  if (f.ladder === 2 && !f.sets) return amrapOf(f, p, f.on || f.amrap || 0, f.rounds || 1, f.off || f.rest || 0)
  if (f.amrap) return amrapOf(f, p, f.amrap, Math.max(1, Math.round((f.sets || 1) / (f.sets && f.sets >= turns ? turns : 1))), f.rest || 0)
  if (f.on) {
    const all = f.total || cap, off = f.off || 0
    const said = f.rounds ? 0 : Math.round(all / (f.on + off)), rounds = f.rounds || Math.max(1, Math.round(said / turns))
    return { mode: 'onoff', on: f.on, off, rounds, cap, ...(f.rest && f.rest !== off ? { rest: f.rest } : {}), ...(said > 0 && said !== rounds * turns ? { turns: said } : {}) }
  }
  if (f.every) {
    const all = f.total || (!f.rounds ? cap : 0)
    // "5-5-3-3-1-1" every 1:30 is six turns
    const seq = turns === 1 ? p.blocks[0]?.moves[0]?.opts[0]?.seq?.length : 0
    let rounds = f.rounds || (!all && seq) || Math.max(1, Math.round(all / f.every / turns))
    // "Every 1:15 x 9 rounds" of A, B and C is nine turns, three of each: nine of each would be a session of its own.
    if (f.rounds && !all && !cap && turns > 1 && rounds % turns === 0 && f.every * rounds * turns > 25 * 60) rounds /= turns
    const said = Math.round(all / f.every)
    return { mode: 'every', every: f.every, rounds, cap, ...(!f.rounds && said > 0 && said !== rounds * turns ? { turns: said } : {}) }
  }
  if (f.ladder) return { mode: 'fortime', rounds: 1, cap, ladder: p.blocks[0]?.moves.length || 1 }
  if (f.scheme && p.kind !== 'strength') return { mode: 'fortime', rounds: f.scheme.length, cap, scheme: f.scheme }
  if (p.kind === 'strength' || p.kind === 'skill' || p.kind === 'warm' || p.kind === 'cool') {
    if (f.scheme) return { mode: 'sets', rounds: f.scheme.length, rest: f.rest || 0, cap }
    return f.rounds ? { mode: 'sets', rounds: f.rounds, rest: f.rest || 0, cap } : f.fortime ? { mode: 'fortime', rounds: 1, cap } : cap ? { mode: 'sets', rounds: 1, rest: f.rest || 0, cap } : { mode: 'list' }
  }
  if (f.fortime || f.rounds || f.cap) return { mode: 'fortime', rounds: f.rounds || Math.max(1, seqRounds(p)), cap }
  return { mode: 'list' }
}

/* ---------- a movement ---------- */

const D = String.raw`\d+(?:[.,]\d+)?`
const WEIGHT = new RegExp(String.raw`\(\s*(${D})\s*(?:kg|lbs?)?\s*(?:/\s*(${D}))?\s*(?:kg|lbs?)?\s*\)|@?\s*\b(${D})\s*/\s*(${D})\s*(?:kg|lbs?)\b|@\s*(${D})\s*(?:/\s*(${D}))?\s*(?:kg|lbs?)?(?!\s*[%\d])|\b(${D})\s*kgs?\b`, 'i')
const UNIT: Record<string, Opt['unit']> = { m: 'm', mts: 'm', mt: 'm', metros: 'm', meters: 'm', km: 'm', cal: 'cal', cals: 'cal', calorias: 'cal', calories: 'cal', reps: 'reps', rep: 'reps' }
const pair = (a: string, b?: string): [number, number] => [num(a), num(b ?? a)]

/** "Box jump over (75/60)" is how high the box is. A step-up with a small figure is the weight carried. */
const isHeight = (name: string, w: [number, number]): boolean => {
  if (/\b(dbs?|kbs?|dumbbells?|kettlebells?|mancuernas?|rusas?|med ?balls?|sandbag|barbell)\b/i.test(name)) return false
  if (/\bbox|\bcaj[oó]n/i.test(name) && /jump|salto|burpee/i.test(name)) return true
  return /\bstep[\s-]?(?:ups?|overs?)\b|\bbox\b.*\bover\b|subida/i.test(name) && Math.min(...w) >= 40
}

/** The ways a board writes a distance, as the one the reader knows: "1 mile", "5k run", "400 metres". */
const metres = (s: string): string => s
  .replace(new RegExp(String.raw`\b(${D})\s*(?:millas?|miles?)\b`, 'gi'), (_, x: string) => Math.round(num(x) * 1609) + ' m')
  .replace(/^(\s*\d+(?:[.,]\d+)?)\s*k(?=\s*$|\s+(?:run|row|bike|ski|carrera|remo|bici)\b)/i, '$1 km')
  .replace(/(\d)\s*(?:mtrs?|metro|met(?:re|er)s?)\b\.?/gi, '$1 m')
/** "400 m", "4 x 400 m" and no more: on a board that is a run. A short one is part of what comes next. */
const BARE = new RegExp(String.raw`^(?:\d+\s*x\s*)?(${D})(?:\s*/\s*${D})?\s*(km|mts?|metros|m)\.?$`, 'i')
const isRun = (s: string): boolean => { const m = BARE.exec(s.trim()); return !!m && (/km/i.test(m[2]!) || num(m[1]!) >= 100) }
/** "Run 400 m", "Shuttle run 10 x 10 m": the figure comes last. */
const LAST = new RegExp(String.raw`^([^\d].*?[a-zñ]\W*)\s((?:\d+\s*x\s*)?${D}(?:\s*/\s*${D})?\s*(?:km|mts?|metros|m))\s*(\**)$`, 'i')

const MAX = /^m[aá]x(?:im[oa]s?)?\b\.?\s*(?:(?:reps?|repeticiones)\b)?\s*(?:(?:of|de)\b)?\s*/i
function readOpt(src: string): Opt {
  let s = src.trim()
  const o: Opt = { name: '' }
  // "Step up 60/50cm"
  const high = new RegExp(String.raw`(${D})\s*(?:/\s*(${D}))?\s*(?:cm|in(?:ch)?)\b\.?`, 'i').exec(s)
  if (high) { o.h = pair(high[1]!, high[2]); s = (s.slice(0, high.index) + ' ' + s.slice(high.index + high[0].length)).trim() }
  const w = WEIGHT.exec(s)
  if (w) {
    o.w = pair((w[1] || w[3] || w[5] || w[7])!, w[2] || w[4] || w[6])
    // "@95-105": from the first
    s = (s.slice(0, w.index) + ' ' + s.slice(w.index + w[0].length).replace(/^\s*-\s*\d+(?=\s|$)/, '')).trim()
  }
  const eat = (re: RegExp): RegExpExecArray | null => { const m = re.exec(s); if (m) s = s.slice(m[0].length).trim(); return m }
  const unit = (x: string | undefined, f = 1): void => { const u = UNIT[(x || '').toLowerCase().replace('í', 'i')]; if (!u) return; o.unit = u; if (o.n && (x || '').toLowerCase() === 'km') o.n = [o.n[0] * 1000 * f, o.n[1] * 1000 * f] }
  const maxOf = (): boolean => { if (!eat(MAX)) return false; o.max = true; const u = eat(/^(cals?|calor[ií]as|calories|mts?|m|metros|meters)\b\.?\s*(?=\S)/i); if (u) unit(u[1]); return true }
  let m: RegExpExecArray | null
  if (!MAX.test(s) && (m = LAST.exec(s))) s = m[2] + ' ' + m[1] + m[3]
  if (maxOf()) { /* "Max cal row": in the text only */ }
  else if ((m = eat(/^(\d+(?:\s*-\s*\d+){2,})\s+(?=[a-zñ])/i))) { o.seq = m[1]!.split('-').map(Number); o.unit = 'reps' }
  else if ((m = eat(/^(\d+)\s*″\s*-\s*(\d+)\s*″/))) { o.n = pair(m[1]!); o.unit = 'sec' }
  else if ((m = eat(new RegExp(String.raw`^(\d+)\s*x\s*(${D})\s*(?:m|mts?|metros)\b`, 'i')))) { o.each = num(m[2]!); o.n = pair(String(Number(m[1]) * o.each)); o.unit = 'm' }
  else if ((m = eat(new RegExp(String.raw`^(\d+)\s*x\s*(${TIME})`, 'i')))) { o.sets = Number(m[1]); o.n = pair(String(secondsOf(m[2]!))); o.unit = 'sec' }
  else if ((m = eat(/^(\d+)\s*x\s*(\d+)\b(?!\s*[.,]\d)/i))) { o.sets = Number(m[1]); o.n = pair(m[2]!); o.unit = 'reps' }
  else if ((m = eat(new RegExp(String.raw`^(\d+)\s*[-]\s*(\d+)(?![\d′″])\s*(?:(cals?|reps?|mts?|m)\b)?`, 'i')))) { o.range = [Number(m[1]), Number(m[2])]; o.unit = 'reps'; unit(m[3]) }
  else if ((m = eat(new RegExp(String.raw`^(${D})\s*/\s*(${D})\s*(km|mts?|metros|meters|m|calor[ií]as|calories|cals?)?\b`, 'i')))) {
    o.n = pair(m[1]!, m[2]); o.unit = 'reps'; unit(m[3])
    // "5/5 lunges": a side each, not men and women
    if (o.unit === 'reps' && o.n[0] === o.n[1]) o.n = [o.n[0] * 2, o.n[1] * 2]
    // "30/25-24 cals": a third figure for someone else
    s = s.replace(/^-\s*\d+\s*/, '')
  } else if ((m = eat(new RegExp('^(' + TIME + ')', 'i')))) { const x = secondsOf(m[1]!); if (!maxOf()) { o.n = [x, x]; o.unit = 'sec' } }
  else if ((m = eat(new RegExp(String.raw`^(${D})\s*(km|mts?|metros|meters|m|calor[ií]as|calories|cals?|reps?)\b`, 'i')))) { o.n = pair(m[1]!); unit(m[2]) }
  else if ((m = eat(/^(\d+)(?![\d.,]*\s*[º°%]|\s+to\s+\d)(?=\s|\.\s|[a-zñ])\s*(?:x\s+)?/i))) { o.n = pair(m[1]!); o.unit = 'reps' }
  // "40 cal. Bike"
  s = s.replace(/^\.\s*/, '').replace(/@\s*(?=[a-z]).*$/i, '').trim()
  // "30 Shuttle Run 7,5m"
  if (o.n && o.unit === 'reps' && (m = new RegExp(String.raw`\s(${D})\s*(?:m|mts?|metros)$`, 'i').exec(s))) { o.each = num(m[1]!); o.n = [o.n[0] * o.each, o.n[1] * o.each]; o.unit = 'm'; s = s.slice(0, m.index) }
  // "35/30 ERG cals"
  if ((o.max || o.n && o.unit === 'reps') && /\s(?:cals?|calor[ií]as|calories)$/i.test(s)) { o.unit = 'cal'; s = s.replace(/\s\S+$/, '') }
  // "20 Wall Balls 1:1 9/6": the partners' turns, and a weight nobody put in brackets
  if (!o.w && (m = new RegExp(String.raw`\s(${D})\s*/\s*(${D})$`).exec(s))) { o.w = pair(m[1]!, m[2]); s = s.slice(0, m.index) }
  s = s.replace(/\s\d:\d$/, '').replace(/\s\d\s*x$/i, '')
  // "Machines 2′", and "20/15 Bikerg", which is calories
  if (!hasDose(o) && (m = new RegExp(String.raw`\s(${TIME})$`, 'i').exec(s))) { const x = secondsOf(m[1]!); o.n = [x, x]; o.unit = 'sec'; s = s.slice(0, m.index) }
  if (o.unit === 'reps' && o.n && /^(?:bike? ?erg|(?:echo|assault|air)(?: bike)?|(?:ski|row)?(?: ?erg)?(?: machine)?|machine)$/i.test(s.trim())) o.unit = 'cal'
  o.name = s.replace(/^(?:of|de|x)\s+/i, '').replace(/[*:,;+/-]+$/g, '').replace(/\s+/g, ' ').trim()
  if (o.w && !/kg|lb/i.test(w?.[0] || '') && isHeight(o.name, o.w)) { o.h = o.w; delete o.w }
  return o
}

/** Splits at `sep` outside brackets; for "/", never between two figures ("60/40", "700/600m"). */
function split(s: string, sep: '/' | '+'): string[] {
  const out: string[] = []
  let depth = 0, from = 0
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '(') depth++
    else if (s[i] === ')') depth = Math.max(0, depth - 1)
    else if (s[i] === sep && !depth && !(sep === '/' && /\d\s*$/.test(s.slice(0, i)) && /^\s*\d/.test(s.slice(i + 1)))) { out.push(s.slice(from, i)); from = i + 1 }
  }
  out.push(s.slice(from))
  return out.map(x => x.trim()).filter(Boolean)
}

const REMAINING = /^(?:remaining time|max(?:imum)? rounds of|tiempo restante)\b\s*[:;,]?\s*/i
const GEAR = 'dbs?|kbs?|bb|disc|plate|dumbbells?|kettlebells?|barbell|barra|mancuernas?|rusas?'
const TOOL = new RegExp(String.raw`\b(${GEAR})\s*/\s*(${GEAR})\b(?=\s+[a-z])`, 'i')
/** "12 Clean and Jerk - Barra/DB": the same, written after the movement. */
const TOOL_LAST = new RegExp(String.raw`^([\d\s.,/-]*)([a-zñ].*?)\s*-?\s*\b((?:${GEAR})\s*/\s*(?:${GEAR}))\s*((?:\([^()]*\))?)$`, 'i')
/** "10 m DB/KB Farmer carry" is one movement with either: written out as two options. */
function tools(x: string): string {
  const last = TOOL_LAST.exec(x)
  if (last) { const [one, two] = last[3]!.split('/').map(y => y.trim()); return `${last[1]}${last[2]} ${one} / ${last[2]} ${two} ${last[4]}`.trim() }
  if (!TOOL.test(x)) return x
  const one = x.replace(TOOL, '$1')
  return split(one, '/').length > 1 ? one : one + ' / ' + x.replace(TOOL, '$2').replace(/^[\d\s.,x″′/-]+(?:(?:mts?|m|cals?)\b\.?)?\s*/i, '').replace(/\([^()]*\)/g, ' ')
}

const KG = String.raw`\(\s*${D}\s*(?:kg|lbs?)?\s*(?:/\s*${D}\s*(?:kg|lbs?)?)?\s*\)`
/** "(60/40) (25/17,5)" at the end: a weight for each option of the line. */
const KGS = new RegExp(String.raw`(?:${KG}\s*){2,}$`, 'i')
/** Puts them on the options, in order. False when there are not as many, and whose is whose is not known. */
function weigh(m: Move | undefined, s: string): boolean {
  const all = s.match(new RegExp(KG, 'gi')) || []
  if (!m || all.length !== m.opts.length) return false
  m.opts.forEach((o, i) => { o.w = readOpt('x ' + all[i]).w! })
  return true
}
/** "(X2 Bikeerg)": another machine or movement, for as many times the figure. */
const TIMES = /^x\s*(\d)\s+([a-zñ].*)$/i

/** The movements of a line: one, or several joined by "+". Empty when there is none in it. */
export function readMoves(line: string): Move[] {
  const kgs = KGS.exec(line)
  if (kgs) {
    const moves = readMoves(line.slice(0, kgs.index))
    if (weigh(moves.at(-1), kgs[0])) return moves
  }
  const notes: string[] = []
  // Brackets that hold no weight are a remark: "(Cap 3´)", "(2 series max)".
  const s = line
    // "2 x 22,5/15 kg": two of them, not a figure to read
    .replace(new RegExp(String.raw`\b[12]\s*x\s*(?=${D}\s*(?:/\s*${D})?\s*kgs?\b|\d+[.,]5\b)`, 'gi'), '').replace(/@\s*(\d{2})1RM\w*/i, (_, x: string) => { notes.push(x + ' % 1RM'); return ' ' }).replace(/@\s*(\d+(?:\s*-\s*\d+)?\s*%)\S*/, (_, x: string) => { notes.push(x); return ' ' }).replace(/-{3,}(.*)$/, (_, x: string) => { notes.push(tidy(x)); return ' ' }).replace(/\*\s*([a-zñ].*)$/i, (_, x: string) => { notes.push(tidy(x)); return ' ' }).replace(/\b(?:ahap|unbroken)\b/gi, x => { notes.push(x); return ' ' })
    .replace(/\b(over the \w+)\s*\/\s*(?:the\s+)?(?:line|bar|dbs?|kbs?|box)\b/i, '$1').replace(/\(([^()]*)\)/g, (all, x: string) => { if (new RegExp(String.raw`^\s*${D}\s*(?:kg|lbs?)?\s*(?:/\s*${D}\s*(?:kg|lbs?)?)?\s*$`, 'i').test(x)) return all; if (x.trim()) notes.push(tidy(x)); return ' ' })
  let last: Opt | null = null
  // "5 + 5 Thoracic rotation", "7,5m + 7,5m carry": a figure on its own is more of what comes next
  let more: Opt | null = null
  const out: Move[] = []
  for (const piece of split(s, '+')) {
    const rest = REMAINING.test(piece)
    const said = metres(tools(piece.replace(REMAINING, '')))
    const x = isRun(said) ? said + ' Run' : said
    if (new RegExp(String.raw`^${D}\s*(?:m|mts?|metros|cals?|′|″)?$`, 'i').test(x)) { more = readOpt(x + ' x'); continue }
    const opts: Opt[] = split(x, '/').map(readOpt).filter(o => /[a-zñ]/i.test(o.name))
    const first = opts[0]
    if (!first) continue
    // "30″ (15″ right + 15″ left)": a side, not a movement
    if (/^(?:right|left|derecha|izquierda)$/i.test(first.name)) continue
    if (rest && !hasDose(first)) opts.forEach(o => { o.max = true })
    if (more?.n && first.n && more.unit === first.unit) first.n = [first.n[0] + more.n[0], first.n[1] + more.n[1]]
    more = null
    // "5 walkout + push-up": the figure is for both. Its options share the first one's.
    if (!hasDose(first) && last) Object.assign(first, dose(last))
    // A weight written once, after the last option, is for the line's options that have none.
    const w = opts.findLast(o => o.w)?.w
    opts.forEach((o, i) => { if (i && !hasDose(o)) Object.assign(o, dose(first)); if (!o.w && w && opts.filter(y => y.w).length === 1 && !/\b(pull|ring|push|dip|row|t2b|bmu|rmu|legless|hspu|c2b|handstand)/i.test(o.name)) o.w = w })
    last = first
    for (const note of out.length ? [] : [...notes]) {
      const m = TIMES.exec(note), hit = m && matchName(m[2]!)
      if (m && hit?.id && !hit.near && first.n) { notes.splice(notes.indexOf(note), 1); opts.push({ name: m[2]!, n: [first.n[0] * Number(m[1]), first.n[1] * Number(m[1])], unit: first.unit! }) }
    }
    out.push({ raw: x.trim(), opts, notes: out.length ? [] : notes, ...(out.length ? { plus: true } : {}) })
  }
  return out
}
const hasDose = (o: Opt): boolean => !!(o.n || o.range || o.max || o.seq)
const dose = (o: Opt): Partial<Opt> => ({ ...(o.n ? { n: o.n } : {}), ...(o.unit ? { unit: o.unit } : {}), ...(o.range ? { range: o.range } : {}), ...(o.max ? { max: true } : {}), ...(o.seq ? { seq: o.seq } : {}), ...(o.each ? { each: o.each } : {}), ...(o.sets ? { sets: o.sets } : {}) })
const tidy = (s: string): string => s.replace(/\s+/g, ' ').replace(/^[\s*•-]+/, '').trim()

/* ---------- the whole text ---------- */

const HEADS: [PartKind, RegExp][] = [
  ['warm', /^(?:partner\s+)?(?:warm[\s-]*up|calentamiento|movilidad|mobility|activaci[oó]n|activation)\b/i],
  ['skill', /^(?:skills?(?:\s+transfer)?|(?:(?:gymnastics?|weight ?lifting|barbell)\s+)?te[ch]+ni[cq]u?e|t[eé]cnica|(?:gymnastics?|gimn[aá]stic[oa]s?|core)(?:\s+(?:strength|skills?|fuerza))?|ac+es+or(?:y|ies|ios?))\b(?=\s*(?:[:;.-]|$|\/|\+))/i],
  ['strength', /^(?:partner\s+)?(?:stren(?:gth|ght|th)(?:ening)?|fuerza|weight ?lifting(?:\s+(?:complex|strength))?|halterofilia|barbell|oly(?:mpic)?(?: lifts?)?)\b(?=\s*(?:[:;.-]|$|\/|\+))/i],
  ['wod', /^(?:(?:partner|hybrid|team)\s+)?(?:wod|met ?con|metabolic|conditioning|endurance|workout(?=\s*(?:[:;-]|$)))\b|^hybrid(?:\s+partner)?$/i],
  ['cool', /^(?:cool[\s-]*down|vuelta a la calma|stretching|estiramientos?)\b/i],
]

/** What a coach adds for some: another version, the weights in words. */
const ASIDE = /^(?:advanced|avanzad[oa]s?|adaptation|adaptaci[oó]n|adaptad[oa]s?|scaled|rx\+?|weights?|reference|obj[ec]+tiv[eo]s?|target(?: time)?|options?|opci[oó]n|sc(?=\s*:)|hh|mm|hm)\b(?!.*\b(?:emom|amrap|every)\b)/i
/** "*Advanced: HSPU" under the list: another way to do the line that ends in the same asterisks. Only when
 *  it is one line, whole, and what is said is a movement: a weight or a doubt stays a note. */
function starred(line: string, part: Part): boolean {
  const m = /^(\*+)\s*((?:advanced|avanzad[oa]s?|intermediate|intermedi[oa]s?|adaptation|adaptaci[oó]n|scaled|novel)\b\s*:?\s*(.+))$/i.exec(line)
  if (!m) return false
  const moves = part.blocks.flatMap(b => b.moves), marked = moves.filter(x => /\*+$/.exec(x.raw)?.[0] === m[1])
  const move = marked[0]
  const said = readMoves(m[3]!)
  if (!move || marked.length > 1 || move.plus || moves[moves.indexOf(move) + 1]?.plus || said.length !== 1 || !said[0]!.opts.every(o => matchName(o.name).id)) return false
  for (const o of said[0]!.opts) move.opts.push(hasDose(o) ? o : { ...o, ...dose(move.opts[0]!) })
  move.notes.push(tidy(m[2]!))
  return true
}
/** Done between two, and done by both at once. */
const PAIR = /\b(?:partners?|parejas?|pairs?|team of 2|teams of 2|synchro\w*|sync|sincro\w*)\b/i
const SYNC = /\b(?:synchro\w*|sync|sincro\w*)\b/i
const LEAD = /^(remaining time\s*:?\s*amrap(?=\W*$)|then|luego|directly into|buy[\s-]?in|cash[\s-]?(?:in|out))\b\s*[:;,]?\s*/i

export function readBoxText(text: string): BoxText {
  const day: BoxText = { title: '', parts: [] }
  let p: Part | null = null
  let found: Found = { left: '' }
  let ladderAt = 0
  // "Cash in", until the rounds start; and a second "10-15-20", for the movements under it
  let once = ''
  let steps: number[] | null = null
  let loose: number[] | null = null
  let until = 0
  let pair = false, here = ''
  const close = (): void => {
    if (!p) return
    // "1:1" beside reps is one each in turn. Beside metres it may be a rest as long as the work.
    const moves = p.blocks.flatMap(b => b.moves), said = (m: Move): string => [m.raw, ...m.notes].join(' ')
    const turns = moves.filter(m => m.opts[0]!.unit === 'reps' && /\b1:1\b/.test(said(m)))
    for (const m of moves) if (SYNC.test(said(m)) && m.opts.length === 2 && !found.ladder && m.opts.every(o => o.w && o.n)) m.split = true
    for (const m of moves) if (turns.includes(m) || ((pair || turns.length) && !SYNC.test(said(m)) && (m.once || /\b1:1\b/.test(said(m))))) m.half = true
    // "Tempo back squat" as the title and only figures under it: that is the movement
    if ((p.kind === 'strength' || p.kind === 'skill') && p.title && !p.blocks.some(b => b.moves.length || b.rest)) {
      const name = p.title.replace(/\bfor quality\b/i, '').trim(), hit = matchName(name)
      if (hit.id) p.blocks[0]!.moves.push({ raw: p.title, opts: [{ name, ...(loose ? { seq: loose, unit: 'reps' as const } : {}) }], notes: [] })
    }
    p.blocks = p.blocks.filter(b => b.moves.length || b.rest)
    // One movement per line and a clock that hands out turns: every line is a turn, when there is
    // only time for one or none says how many. "Every 3´" with reps on every line is all of them.
    const only = p.blocks.length === 1 ? p.blocks[0]! : null
    const span = found.every || found.on || 0
    if (only && !only.label && span && only.moves.filter(m => !m.plus).length > 1 && (span < 60 || only.moves.every(m => m.plus || (!m.opts[0]!.n && !m.opts[0]!.range && !m.opts[0]!.seq)))) {
      const turns: Block[] = []
      for (const m of only.moves) { if (m.plus && turns.length) turns.at(-1)!.moves.push(m); else turns.push({ label: '', moves: [m], notes: [] }) }
      p.blocks = turns
    }
    p.clock = clockOf(found, p)
    if (p.kind === 'wod' && !found.rounds && !found.scheme && !found.ladder && (p.clock.mode === 'fortime' || p.clock.mode === 'list') && seqRounds(p) < 0) p.mixed = true
    if (p.blocks.length || p.notes.length || p.unread.length || p.title) day.parts.push(p)
    p = null
  }
  const open = (kind: PartKind): Part => { close(); found = { left: '' }; ladderAt = 0; once = ''; steps = null; loose = null; until = 0; pair = PAIR.test(here); p = { kind, title: '', clock: { mode: 'list' }, blocks: [{ label: '', moves: [], notes: [] }], notes: [], unread: [] }; return p }
  const learn = (part: Part, f: Found): void => {
    const { left, ...rest } = f
    found = { ...found, ...rest }
    // A figure of time left over is a clock that was not understood, not a name.
    const name = titleOf(left.replace(new RegExp(TIME, 'gi'), ' ').replace(/\b(?:on|off)\b/gi, ' '))
    if (/[a-zñ]{2}/i.test(name.replace(BITS, ''))) part.title = [part.title, name].filter(Boolean).join(' ')
  }
  const rows = marks(String(text || '').slice(0, TEXT_MAX)).split(/\r?\n/)
  for (const [at0, row] of rows.entries()) {
    here = row
    let line = row.replace(/^[\s•·▪►>_=-]+/, '').trim()
    if (!line || /^[^a-z0-9ñ*(]+$/i.test(line)) continue
    const head = HEADS.find(([, re]) => re.test(line))
    const now = p as Part | null
    // "WOD: for time", then "Hybrid partner": the same part, named
    if (head && now && now.kind === head[0] && isClock(found) && !now.blocks.some(b => b.moves.length) && !/\d/.test(line)) { pair ||= PAIR.test(row); now.title = [now.title, tidy(line)].filter(Boolean).join(' '); continue }
    if (head) {
      const part = open(head[0])
      const rest = line.replace(head[1], '').replace(/^\s*(?:\d\b(?!\s*(?:x|rounds?|sets?|rondas?|series|′)))?\s*[:;.-]?\s*/i, '')
      if (!rest) continue
      const f = clockIn(rest)
      if (isClock(f)) { learn(part, f); continue }
      line = rest
      if (!/\d/.test(line)) { part.title = tidy(line); continue }
    }
    if (!p) {
      // The box's name, a date: what comes before the first part. A board with no parts is a WOD.
      const f = clockIn(line)
      if (!isClock(f) && !/^\s*(?:\d|max|amrap\b)/i.test(line)) { if (!/^ej(emplo)?\.?\s*\d+$/i.test(line)) day.title = [day.title, tidy(line)].filter(Boolean).join(' · ').slice(0, 80); continue }
      open('wod')
    }
    const part = p as unknown as Part
    let block = part.blocks.at(-1)!
    if (PAIR.test(row)) pair = true
    if (starred(line, part)) continue
    if (/^\*/.test(line) || ASIDE.test(line)) { part.notes.push(tidy(line)); continue }
    // "0 - 8´ Max cal row", "7:00 to 14:00": a running clock, a block for each stretch of it
    const span = /^\(?\s*(\d+(?::\d{2}|′)?)\s*(?:-|to|a|hasta)\s*(\d+(?::\d{2}|′))\s*:?\s*(.*?)\)?$/i.exec(line)
    if (span && !found.every && (secondsOf(span[1]!) === until && (until > 0 || /^0/.test(span[1]!)))) {
      until = found.cap = secondsOf(span[2]!)
      const what = span[3]!.replace(/^(?:amrap|rest|descanso)\b\s*:?/i, '').trim()
      if (block.moves.length) part.blocks.push(block = { label: '', moves: [], notes: [] })
      if (/^(?:rest|descanso)/i.test(span[3]!)) { part.notes.push(tidy(line.replace(/[()]/g, ''))); continue }
      block.notes.push(`${span[1]!}-${span[2]!}`)
      if (!what) continue
      line = what
    }
    // The weight on a line of its own is the last movement's
    const lone = WEIGHT.exec(line), prev = block.moves.at(-1)
    if (lone && prev && !line.slice(0, lone.index).trim() && !/[a-zñ]/i.test(line.slice(lone.index + lone[0].length).replace(/\bcm\b/i, '')) && (KGS.test(line) || !/\d\s*\/\s*\d/.test(line.slice(lone.index + lone[0].length)))) {
      if (KGS.test(line) && weigh(prev, line)) continue
      const at = readOpt('x ' + lone[0])
      if (at.w) { prev.opts.forEach(o => { if (!/kg|lb/i.test(lone[0]) && isHeight(o.name, at.w!)) o.h ??= at.w!; else o.w ??= at.w! }); continue }
    }
    // "10 left", under the one to the right
    const bare = line.replace(/^\d{1,2}\s*′?\s*\)\s*/, ''), last = part.blocks.findLast(b => b.moves.length)?.moves.at(-1)
    if (last && /^(?:\d+\s*[″′]?\s*)?(?:right|left|derecha|izquierda)\W*$/i.test(bare)) {
      const name = last.opts[0]!.name, side = /\b(?:right|left|derecha|izquierda)\b/i
      const other = side.exec(bare)![0].toLowerCase()
      // "Hip cars right", "Left": a line of its own, the other side
      if (side.test(name)) (block.moves.length && bare !== line && found.every ? (part.blocks.push(block = { label: '', moves: [], notes: [] }), block) : block).moves.push({ ...last, raw: tidy(bare), opts: [{ ...last.opts[0]!, name: name.replace(side, other) }], notes: [] })
      else last.notes.push(tidy(bare))
      continue
    }
    // "3 rep - 1´ rest": a set of what the title says
    const set = T('^(\\d+)\\s*reps?\\s*-\\s*(TIME)\\s*(?:rest|descanso)\\b').exec(line)
    if (set && !block.moves.length) { (loose ??= []).push(Number(set[1])); part.notes.push(tidy(line)); continue }
    if (/^\(.*\)\s*(?:rir[\s\d-]*)?$/i.test(line) || /^(?:rest|descans)/i.test(line) || T('^TIME\\s*(?:de\\s+)?(?:rest|descanso)\\b').test(line)) {
      const f = clockIn(line)
      if (f.rest) { found.rest = f.rest; if (found.amrap && block.moves.length) block.after = f.rest; continue }
      if (isClock(f) && !titleOf(f.left)) { learn(part, f); continue }
      const note = tidy(line.replace(/^\(|\)$/g, ''))
      const m = block.moves.at(-1)
      if (m) m.notes.push(note); else part.notes.push(note)
      continue
    }
    const lead = LEAD.exec(line)
    if (lead) { once = /buy|cash/i.test(lead[1]!) ? tidy(lead[1]!) : ''; line = line.slice(lead[0].length); if (!line) continue }
    // "Entre set: 22 x 7,5 m run", "AMRAP: 5 BMU", "2-4 Complex: ..."
    const every = /^(?:entre|btw|between|after(?:\s+(?:every|each))?|cada)\s+(?:sets?|rounds?|series|rondas?)\s*:?\s*(.*)$/i.exec(line)
    if (every) { part.notes.push(tidy(line)); continue }
    line = line.replace(/^P\d(?:\s*(?:y|and|&)\s*P\d)?\s*[:)]\s*/i, '')
    // "AMRAP A", "A) 5 Power Clean", "B - 12 ..."
    const turn = /^(?:amrap|bloque|block|part|parte)\s+([A-H])\b\s*[:).-]?\s*(.*)$/i.exec(line) || /^([A-H])\s*(?:[).:]|\s-)\s*(.*)$/.exec(line) || /^([a-h])\s*\)\s*(.*)$/.exec(line)
    if (turn) {
      once = ''
      const amrap = /^amrap/i.test(line)
      if (amrap) found.ladder = 2
      if (block.moves.length || block.label || block.rest) part.blocks.push(block = { label: '', moves: [], notes: [] })
      block.label = turn[1]!.toUpperCase()
      line = turn[2]!
      if (!line) continue
      // "AMRAP A 5´": its time, which is a clock and no movement
      if (amrap && T('^\\(?\\s*(?:TIME|\\d+)\\s*\\)?$').test(line)) line = 'AMRAP ' + line.replace(/[()]/g, '')
    }
    line = line.replace(/^(odd|even|impar|par)\s*:\s*/i, '$1) ')
    // "1´) Burpees" in an EMOM, "3. BMU" in a ladder, "1. Burpees" in a list
    const at = /^(\d{1,2}|odd|even|impar|par)\s*[′ª]?((?:\s*(?:-|y|,|and|&)\s*\d{1,2}\s*[′ª]?)*)\s*(?:\)|\.(?!\d))\s*(.+)$/i.exec(line)
    if (at) {
      line = at[3]!
      if (found.ladder === 1) ladderAt = Number(at[1])
      else if (found.every && !turn && (block.moves.length || block.rest)) part.blocks.push(block = { label: '', moves: [], notes: [] })
      const more = (at[2]!.match(/\d+/g) || []).length
      if (more && found.every) block.span = 1 + more
    }
    if (/^(?:rest|descanso)\W*$/i.test(line)) { block.rest = true; continue }
    const who = /^(novel|advanced(?:\s+plus)?|avanzad[oa]s?|principiantes?)\s*[:;]\s*(.*)$/i.exec(line)
    if (who) { block.notes.push(tidy(who[1]!)); line = who[2]!; if (!line) continue }
    if (!T('^(?:max\\s+)?amrap\\s*:?\\s*(?:TIME|\\d+\\s*$)').test(line)) line = line.replace(/^(?:max\s+)?amrap\s*(?::\s*|$)/i, '')
    const cx = /^((?:\d+(?:\s*-\s*\d+)?\s*)?(?:max\.?\s+)?complex)\s*:\s*/i.exec(line)
    if (cx) { if (/\d|max/i.test(cx[1]!)) block.notes.push(tidy(cx[1]!)); line = line.slice(cx[0].length) }
    if (!line) continue
    // The benchmark's name: "Isabel"
    const named = /^["“”¨]\s*(.+?)\s*["“”¨]\W*$/.exec(line) || /^(open\s+\d\d\.\d)$/i.exec(line)
    if (named) { part.title = [part.title, tidy(named[1]!)].filter(Boolean).join(' '); continue }
    // "Every 1:15 x 2 deadlift": the clock, and what is done in it
    const own = /^(?:every|cada|emom|e\d+mom)\b/i.test(line) || T('^TIME\\s*on\\b').test(line) ? clockIn(line) : null
    if (own && (own.every || own.on) && /[a-zñ]{3}/i.test(own.left.replace(BITS, '').replace(FILL, ''))) {
      if (own.on) { learn(part, own); continue }
      learn(part, { ...own, left: '' })
      line = own.left.replace(/^[\s:,x-]+/i, '').trim()
    }
    const f = clockIn(line)
    if (isClock(f) && !/[a-zñ]{3}/i.test(titleOf(f.left).replace(BITS, '').replace(FILL, ''))) {
      // "A) AMRAP 5´" under "5´ on, 1´ off": what each turn is, not another clock.
      if (turn && f.amrap && found.on) { found.ladder = 2; continue }
      if (turn && f.amrap && found.amrap && found.amrap !== f.amrap) { block.cap = f.amrap; block.notes.push(tidy(line)); continue }
      once = ''
      const clocks = !!(f.amrap || f.every || f.on)
      if (clocks && !turn && !at && block.moves.length && (!block.label || /^AMRAP/.test(block.label))) {
        const plain = block.moves.every(m => m.opts.every(o => !hasDose(o)))
        // "Back squat" and its clock under it: the name of what comes next, not one more movement
        if (plain && (part.kind === 'strength' || part.kind === 'skill') && !found.amrap && !found.every && !found.on) { part.title = [part.title, ...block.moves.map(m => m.raw)].filter(Boolean).join(' '); block.moves = [] }
        // "AMRAP 5´", "Rest 2´", "AMRAP 8´": one clock, with a block for each.
        else if (found.amrap && f.amrap && block.after && !f.caps && !found.caps && !f.sets && !found.sets && !found.rounds && !f.rounds) {
          part.blocks.forEach((b, i) => { b.label = `AMRAP ${i + 1}` })
          const name = titleOf(f.left)
          part.blocks.push(block = { label: `AMRAP ${part.blocks.length + 1}`, moves: [], notes: /[a-zñ]{2}/i.test(name) ? [name] : [], ...(f.amrap !== found.amrap ? { cap: f.amrap } : {}) })
          if (f.rest) found.rest = f.rest
          continue
        }
        // A second clock with movements of its own is another part
        else if (found.amrap || found.every || found.on) { learn(open(part.kind), f); continue }
      }
      if (f.scheme && found.scheme && block.moves.length) { steps = f.scheme; continue }
      learn(part, f)
      continue
    }
    // "12´ to find a heavy rep", of what the part is about
    const heavy = /@?\s*\b(?:to\s+)?(?:find|build)\s+(?:up\s+to\s+|to\s+|an?\s+)*(\d+)?\s*(?:an?\s+)?heavy\b\s*(?:(?:reps?|singles?|sets?|complex)\b)?\s*(?:of\b)?/i.exec(line)
    let hint = ''
    if (heavy) {
      const time = T('(TIME)').exec(line.slice(0, heavy.index))
      if (time && !found.cap) found.cap = secondsOf(time[1]!)
      hint = tidy(heavy[0].replace(/^@/, ''))
      const before = time ? line.slice(0, heavy.index).replace(time[0], ' ') : line.slice(0, heavy.index)
      line = tidy([heavy[1], before, line.slice(heavy.index + heavy[0].length)].filter(Boolean).join(' ')).replace(/^[\s:-]+/, '')
      if (!/[a-zñ]{3}/i.test(line)) { part.notes.push(hint); continue }
    }
    // "15´ to find 3RM of Back squat"
    const rm = !line.includes('%') && /\b(\d{1,2})\s*RM\b/i.exec(line)
    if (rm) {
      const time = T('(TIME)').exec(line)
      if (time && !found.cap) found.cap = secondsOf(time[1]!)
      const name = tidy(line.replace(rm[0], ' ').replace(T('(?:in|en)?\\s*TIME'), ' ').replace(/\b(?:to|para|find|buscar|encontrar|build(?: up)?|up to|heavy|hasta|of|de|your|tu|new|nuevo)\b/gi, ' ').replace(/[()]/g, ' ')) || part.title
      if (name) { const n = Number(rm[1]); block.moves.push({ raw: tidy(line), opts: [{ name, n: [n, n], unit: 'reps' }], notes: [`${n}RM`] }); continue }
    }
    // "3,6,9,12…": how it climbs, in words of its own
    const climb = line.replace(/\([^()]*\)/g, ' ')
    if (/^[\d\s,./…+x(-]+$/i.test(climb)) { if (/^\s*\d+(?:\s*-\s*\d+)+\s*$/.test(climb)) loose = climb.split('-').map(Number); part.notes.push(tidy(line)); continue }
    // "2x6 al 60%" under "Split jerk"
    const under = block.moves.at(-1), series = /^(\d+)\s*x\s*(\d+)(?:\s*\+\s*\d+)*\s*(?:(?:al|at|@)\s*)?(\d+(?:\s*-\s*\d+)?\s*%)?\s*(?:\(.*)?$/i.exec(climb.trim())
    if (under && series) {
      const n = Number(series[2])
      const o: Opt = { name: under.opts[0]!.name, sets: Number(series[1]), n: [n, n], unit: 'reps' }
      if (!hasDose(under.opts[0]!)) block.moves.pop()
      block.moves.push({ raw: tidy(line), opts: [o], notes: series[3] ? [series[3]] : [] })
      continue
    }
    const moves = readMoves(line)
    if (!moves.length) { part.unread.push(tidy(line)); continue }
    if (hint) moves[0]!.notes.push(hint)
    if (found.ladder === 1 && ladderAt) moves.forEach(m => m.opts.forEach(o => { if (!o.n) { o.n = [ladderAt, ladderAt]; o.unit = 'reps' } }))
    if (once) { moves.forEach(m => { m.once = true; m.lead = once; if (/out/i.test(once)) m.last = true }) }
    // "3 rounds", "Cash in: 400 m run", "10 burpees": the burpees are in the rounds, unless a "Then" comes to say where they begin.
    if (lead && (found.rounds || found.scheme) && !rows.slice(at0 + 1).some(r => /^\W*(?:then|luego|despu[eé]s|directly|remaining)\b/i.test(r))) once = ''
    if (steps) for (const m of moves) for (const o of m.opts) if (!hasDose(o)) { o.seq = steps; o.unit = 'reps' }
    block.moves.push(...moves)
  }
  close()
  return day
}

/** How long a part takes by its clock, in seconds, or 0 when the text does not say. */
export function lengthOf(p: Part): number {
  const c = p.clock, turns = turnsOf(p)
  if (c.mode === 'list') return 0
  // A rest with a single AMRAP is taken inside it.
  if (c.mode === 'amrap') {
    const sum = (list: number[]): number => list.reduce((n, x) => n + x, 0)
    return (c.caps ? sum(c.caps) : c.sets * turns * c.cap) + (c.rests ? sum(c.rests) : (c.sets * turns - 1) * c.rest)
  }
  if (c.mode === 'every') return c.every * c.rounds * turns
  if (c.mode === 'onoff') return (c.turns || c.rounds * turns) * (c.on + c.off) + (c.rest ? (c.rounds - 1) * (c.rest - c.off) : 0)
  return c.cap
}
/** The same line written the same way: what a choice made once is remembered under. */
export const lineKey = (m: Move): string => m.opts.map(o => plainName(o.name)).join('/').slice(0, 80)
