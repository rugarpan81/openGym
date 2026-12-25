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
import { plainName } from './names.ts'

export type PartKind = 'warm' | 'strength' | 'skill' | 'wod' | 'cool'
export type Clock =
  /** `sets` of them, `rest` seconds between; with more blocks, each its own AMRAP in turn. */
  | { mode: 'amrap'; cap: number; sets: number; rest: number }
  /** `ladder` n: 1, then 2-1, then 3-2-1, up to n. */
  | { mode: 'fortime'; rounds: number; cap: number; scheme?: number[]; ladder?: number }
  /** A turn every `every` seconds, the blocks in turn, `rounds` times through all of them. */
  | { mode: 'every'; every: number; rounds: number; cap: number }
  | { mode: 'onoff'; on: number; off: number; rounds: number; cap: number }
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
  /** "16 x 7.5 m": metres each. */
  each?: number
  sets?: number
  w?: [number, number]
}
export interface Move { raw: string; opts: Opt[]; notes: string[]; /** Joined to the one before: a complex. */ plus?: boolean }
export interface Block { label: string; moves: Move[]; notes: string[]; /** A turn of the clock to rest in: "3´) Rest". */ rest?: boolean }
export interface Part { kind: PartKind; title: string; clock: Clock; blocks: Block[]; notes: string[]; unread: string[] }
export interface BoxText { title: string; parts: Part[] }

export const TEXT_MAX = 6000

/* ---------- the marks a phone keyboard makes of minutes and seconds ---------- */

function marks(s: string): string {
  return s.replace(/[\u200b\u00a0]/g, ' ').replace(/[×✕]/g, 'x').replace(/[–—−]/g, '-')
    .replace(/(\d)\s?(?:´´|''|’’|‘‘|``|′′|"|“|”|¨|″)/g, '$1″')
    .replace(/(\d)\s?[´'’‘`′]/g, '$1′')
    // "1´ )", "Rest 1:30 ¨": the mark is alone after a space
    .replace(/(\d)\s+″/g, '$1″').replace(/(:\d{2})[″′]/g, '$1')
}
const TIME = String.raw`(?:\d+:\d{2}|\d+(?:[.,]\d+)?\s*(?:′|min(?:utos?|utes?|s)?\b\.?)(?:\s*\d+\s*(?:″|s(?:eg|ec)?\w*\b)?)?|\d+\s*(?:″|s(?:eg|ec)?(?:undos?|onds?|s)?\b\.?))`
const num = (s: string): number => Number(s.replace(',', '.'))
/** Seconds of what TIME matched; a bare number is `bare` seconds each (60: minutes). */
export function secondsOf(s: string, bare = 60): number {
  const x = s.trim()
  let m = /^(\d+):(\d{2})/.exec(x)
  if (m) return Number(m[1]) * 60 + Number(m[2])
  m = /^(\d+(?:[.,]\d+)?)\s*(?:′|min)/.exec(x)
  if (m) { const rest = /(?:′|min\w*\.?)\s*(\d+)/.exec(x); return Math.round(num(m[1]!) * 60 + (rest ? Number(rest[1]) : 0)) }
  m = /^(\d+)\s*(?:″|s)/.exec(x)
  if (m) return Number(m[1])
  return Math.round(num(x) * bare)
}

/* ---------- a clock ---------- */

interface Found { amrap?: number; sets?: number; every?: number; total?: number; on?: number; off?: number; rounds?: number; cap?: number; scheme?: number[]; ladder?: number; fortime?: boolean; rest?: number; left: string }
const T = (src: string): RegExp => new RegExp(src.replace(/TIME/g, TIME), 'i')

/** Every piece of a clock in a line, and what is left of it. */
export function clockIn(line: string): Found {
  const f: Found = { left: line }
  const take = (re: RegExp, set: (m: RegExpExecArray) => void): boolean => {
    const m = re.exec(f.left)
    if (!m) return false
    set(m)
    f.left = f.left.slice(0, m.index) + ' ' + f.left.slice(m.index + m[0].length)
    return true
  }
  take(T(String.raw`(?:\bt\.?\s?c\.?|time\s*cap|\bcap)\s*[:.=]?\s*(TIME|\d+)`), m => { f.cap = secondsOf(m[1]!) })
  take(T(String.raw`(?:rest|descans[oa]r?)\s*[:.-]?\s*(TIME)(?:\s*(?:btw|between|entre|x)\s*(?:amraps?|rounds?|sets?|series|rondas?)?)?|(TIME)\s*(?:rest|descanso)\b`), m => { f.rest = secondsOf(m[1] || m[2]!) })
  take(T(String.raw`(TIME)\s*(?:on|work|trabajo)\b\s*[x/:-]?\s*(TIME)\s*(?:off|rest|descanso)\b`), m => { f.on = secondsOf(m[1]!); f.off = secondsOf(m[2]!) })
  take(/\btabata\b/i, () => { f.on = 20; f.off = 10; f.rounds = 8 })
  take(T(String.raw`(?:(\d+)\s*x\s*)?(?:amrap\s*(?:de|of|in|en|:|-)?\s*(TIME|\d+)|(TIME)\s*amrap)`), m => { f.amrap = secondsOf(m[2] || m[3]!); if (m[1]) f.sets = Number(m[1]) })
  take(T(String.raw`\be(\d*)mom\b\s*(?:de|of|:|-|x|for)?\s*(TIME|\d+)?`), m => { f.every = (Number(m[1]) || 1) * 60; if (m[2]) f.total = secondsOf(m[2]) })
  take(T(String.raw`\b(?:every|cada)\s*(TIME|\d+)`), m => { f.every = secondsOf(m[1]!) })
  take(/\b(12 days|days? of|12 dias|dias de navidad|ladder|escalera)\b/i, () => { f.ladder = 1; f.fortime = true })
  if (f.ladder) f.left = line
  take(/\b(\d+)\s*(?:rounds?|rondas?|rds?|sets?|series|rft|vueltas?)\b(?:\s*(?:of|de)\b)?/i, m => { f.rounds = Number(m[1]); if (/rft/i.test(m[0])) f.fortime = true })
  take(/\bfor\s*time\b|\bpor tiempo\b|\brft\b|\bft\b/i, () => { f.fortime = true })
  take(/(?:^|\s)(\d+(?:\s*-\s*\d+){2,})(?=\s|$|:)/, m => { f.scheme = m[1]!.split('-').map(Number) })
  if (f.every && !f.total) take(T(String.raw`(?:for|durante|x)\s*(TIME)`), m => { f.total = secondsOf(m[1]!) })
  if (f.cap && f.ladder) f.left = f.left.replace(T(String.raw`\(?\s*(?:t\.?\s?c\.?|time\s*cap|cap)\s*[:.=]?\s*(?:TIME|\d+)\s*\)?`), ' ')
  return f
}
const BITS = /\b(alternating|alternado|alternando|btw|between|amraps?|same weight|x|of|de|for|rounds?|then|min)\b/gi
/** What a clock line says besides the clock: a name, or nothing. */
const titleOf = (left: string): string => left.replace(/\(\s*(?:[xX/:,-]|alternating|\s)*\)/g, ' ').replace(/[()]/g, ' ').replace(/\s+/g, ' ').replace(/^[\s:.,x-]+|[\s:.,x-]+$/g, '').trim()
const isClock = (f: Found): boolean => !!(f.amrap || f.every || f.on || f.cap || f.fortime || f.rounds || f.scheme || f.ladder)

/** The clock of a part from what its lines said, once its blocks are known. */
function clockOf(f: Found, p: Part): Clock {
  const turns = Math.max(1, p.blocks.length)
  const cap = f.cap || 0
  if (f.amrap) return { mode: 'amrap', cap: f.amrap, sets: Math.max(1, Math.round((f.sets || 1) / (f.sets && f.sets >= turns ? turns : 1))), rest: f.rest || 0 }
  if (f.on) {
    // "2 rounds, 4 on, 2 off" of AMRAP A, B and C: each its own AMRAP, taken in turn.
    if (f.ladder === 2) return { mode: 'amrap', cap: f.on, sets: f.rounds || 1, rest: f.off || 0 }
    return { mode: 'onoff', on: f.on, off: f.off || 0, rounds: f.rounds || 1, cap }
  }
  if (f.every) {
    const all = f.total || (!f.rounds ? cap : 0)
    let rounds = f.rounds || Math.max(1, Math.round(all / f.every / turns))
    // "Every 1:15 x 9 rounds" of A, B and C is nine turns, three of each: nine of each would be a session of its own.
    if (f.rounds && !all && !cap && turns > 1 && rounds % turns === 0 && f.every * rounds * turns > 25 * 60) rounds /= turns
    return { mode: 'every', every: f.every, rounds, cap }
  }
  if (f.ladder) return { mode: 'fortime', rounds: 1, cap, ladder: p.blocks[0]?.moves.length || 1 }
  if (f.scheme && p.kind !== 'strength') return { mode: 'fortime', rounds: f.scheme.length, cap, scheme: f.scheme }
  if (p.kind === 'strength' || p.kind === 'skill' || p.kind === 'warm' || p.kind === 'cool') {
    if (f.scheme) return { mode: 'sets', rounds: f.scheme.length, rest: f.rest || 0, cap }
    return f.rounds ? { mode: 'sets', rounds: f.rounds, rest: f.rest || 0, cap } : f.fortime ? { mode: 'fortime', rounds: 1, cap } : cap ? { mode: 'sets', rounds: 1, rest: f.rest || 0, cap } : { mode: 'list' }
  }
  if (f.fortime || f.rounds || f.cap) return { mode: 'fortime', rounds: f.rounds || 1, cap }
  return { mode: 'list' }
}

/* ---------- a movement ---------- */

const D = String.raw`\d+(?:[.,]\d+)?`
const WEIGHT = new RegExp(String.raw`\(\s*(${D})\s*(?:kg|lbs?)?\s*(?:/\s*(${D}))?\s*(?:kg|lbs?)?\s*\)|@?\s*\b(${D})\s*/\s*(${D})\s*(?:kg|lbs?)\b|@\s*(${D})\s*(?:/\s*(${D}))?\s*(?:kg|lbs?)?(?!\s*[%\d])|\b(${D})\s*kgs?\b`, 'i')
const UNIT: Record<string, Opt['unit']> = { m: 'm', mts: 'm', mt: 'm', metros: 'm', meters: 'm', km: 'm', cal: 'cal', cals: 'cal', calorias: 'cal', calories: 'cal', reps: 'reps', rep: 'reps' }
const pair = (a: string, b?: string): [number, number] => [num(a), num(b ?? a)]

function readOpt(src: string): Opt {
  let s = src.trim()
  const o: Opt = { name: '' }
  const w = WEIGHT.exec(s)
  if (w) {
    o.w = pair((w[1] || w[3] || w[5] || w[7])!, w[2] || w[4] || w[6])
    s = (s.slice(0, w.index) + ' ' + s.slice(w.index + w[0].length)).trim()
  }
  const eat = (re: RegExp): RegExpExecArray | null => { const m = re.exec(s); if (m) s = s.slice(m[0].length).trim(); return m }
  const unit = (x: string | undefined, f = 1): void => { const u = UNIT[(x || '').toLowerCase().replace('í', 'i')]; if (!u) return; o.unit = u; if (o.n && (x || '').toLowerCase() === 'km') o.n = [o.n[0] * 1000 * f, o.n[1] * 1000 * f] }
  let m: RegExpExecArray | null
  if (eat(/^m[aá]x(?:im[oa]s?)?\b\.?\s*(?:(?:reps?|repeticiones)\b)?\s*(?:(?:of|de)\b)?\s*/i)) o.max = true
  else if ((m = eat(new RegExp(String.raw`^(\d+)\s*x\s*(${D})\s*(?:m|mts?|metros)\b`, 'i')))) { o.each = num(m[2]!); o.n = pair(String(Number(m[1]) * o.each)); o.unit = 'm' }
  else if ((m = eat(/^(\d+)\s*x\s*(\d+)\b(?!\s*[.,]\d)/i))) { o.sets = Number(m[1]); o.n = pair(m[2]!); o.unit = 'reps' }
  else if ((m = eat(new RegExp(String.raw`^(\d+)\s*[-]\s*(\d+)\b\s*(cals?|reps?|m)?\b`, 'i')))) { o.range = [Number(m[1]), Number(m[2])]; o.unit = 'reps'; unit(m[3]) }
  else if ((m = eat(new RegExp(String.raw`^(${D})\s*/\s*(${D})\s*(km|mts?|metros|meters|m|calor[ií]as|calories|cals?)?\b`, 'i')))) {
    o.n = pair(m[1]!, m[2]); o.unit = 'reps'; unit(m[3])
    // "5/5 lunges": a side each, not men and women
    if (o.unit === 'reps' && o.n[0] === o.n[1]) o.n = [o.n[0] * 2, o.n[1] * 2]
    // "30/25-24 cals": a third figure for someone else
    s = s.replace(/^-\s*\d+\s*/, '')
  } else if ((m = eat(new RegExp('^(' + TIME + ')', 'i')))) { const x = secondsOf(m[1]!); o.n = [x, x]; o.unit = 'sec' }
  else if ((m = eat(new RegExp(String.raw`^(${D})\s*(km|mts?|metros|meters|m|calor[ií]as|calories|cals?|reps?)\b`, 'i')))) { o.n = pair(m[1]!); unit(m[2]) }
  else if ((m = eat(/^(\d+)(?![\d.,]*\s*[º°%])(?=\s|[a-zñ])\s*(?:x\s+)?/i))) { o.n = pair(m[1]!); o.unit = 'reps' }
  // "30 Shuttle Run 7,5m"
  if (o.n && o.unit === 'reps' && (m = new RegExp(String.raw`\s(${D})\s*(?:m|mts?|metros)$`, 'i').exec(s))) { o.each = num(m[1]!); o.n = [o.n[0] * o.each, o.n[1] * o.each]; o.unit = 'm'; s = s.slice(0, m.index) }
  // "35/30 ERG cals"
  if (o.n && o.unit === 'reps' && /\s(?:cals?|calor[ií]as|calories)$/i.test(s)) { o.unit = 'cal'; s = s.replace(/\s\S+$/, '') }
  // "20 Wall Balls 1:1 9/6": the partners' turns, and a weight nobody put in brackets
  if (!o.w && (m = new RegExp(String.raw`\s(${D})\s*/\s*(${D})$`).exec(s))) { o.w = pair(m[1]!, m[2]); s = s.slice(0, m.index) }
  s = s.replace(/\s\d:\d$/, '')
  o.name = s.replace(/^(?:of|de|x)\s+/i, '').replace(/[*:,;+/-]+$/g, '').replace(/\s+/g, ' ').trim()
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

/** The movements of a line: one, or several joined by "+". Empty when there is none in it. */
export function readMoves(line: string): Move[] {
  const notes: string[] = []
  // Brackets that hold no weight are a remark: "(Cap 3´)", "(2 series max)".
  const s = line.replace(/\(([^()]*)\)/g, (all, x: string) => { if (new RegExp(String.raw`^\s*${D}\s*(?:kg|lbs?)?\s*(?:/\s*${D}\s*(?:kg|lbs?)?)?\s*$`, 'i').test(x)) return all; if (x.trim()) notes.push(tidy(x)); return ' ' })
  let last: Opt | null = null
  // "5 + 5 Thoracic rotation", "7,5m + 7,5m carry": a figure on its own is more of what comes next
  let more: Opt | null = null
  const out: Move[] = []
  for (const x of split(s, '+')) {
    if (new RegExp(String.raw`^${D}\s*(?:m|mts?|metros|cals?|′|″)?$`, 'i').test(x)) { more = readOpt(x + ' x'); continue }
    const opts: Opt[] = split(x, '/').map(readOpt).filter(o => /[a-zñ]/i.test(o.name))
    const first = opts[0]
    if (!first) continue
    if (more?.n && first.n && more.unit === first.unit) first.n = [first.n[0] + more.n[0], first.n[1] + more.n[1]]
    more = null
    // "5 walkout + push-up": the figure is for both. Its options share the first one's.
    if (!hasDose(first) && last) Object.assign(first, dose(last))
    // A weight written once, after the last option, is for the line's options that have none.
    const w = opts.findLast(o => o.w)?.w
    opts.forEach((o, i) => { if (i && !hasDose(o)) Object.assign(o, dose(first)); if (!o.w && w && opts.filter(y => y.w).length === 1 && !/\b(pull|ring|push|dip|row|t2b|bmu|rmu|legless)/i.test(o.name)) o.w = w })
    last = first
    out.push({ raw: x.trim(), opts, notes: out.length ? [] : notes, ...(out.length ? { plus: true } : {}) })
  }
  return out
}
const hasDose = (o: Opt): boolean => !!(o.n || o.range || o.max)
const dose = (o: Opt): Partial<Opt> => ({ ...(o.n ? { n: o.n } : {}), ...(o.unit ? { unit: o.unit } : {}), ...(o.range ? { range: o.range } : {}), ...(o.max ? { max: true } : {}), ...(o.each ? { each: o.each } : {}), ...(o.sets ? { sets: o.sets } : {}) })
const tidy = (s: string): string => s.replace(/\s+/g, ' ').replace(/^[\s*•-]+/, '').trim()

/* ---------- the whole text ---------- */

const HEADS: [PartKind, RegExp][] = [
  ['warm', /^(?:warm[\s-]*up|calentamiento|movilidad|mobility|activaci[oó]n|activation)\b/i],
  ['strength', /^(?:strength|fuerza|weight ?lifting|halterofilia|barbell|oly(?:mpic)?(?: lifts?)?)\b(?=\s*(?:[:.-]|$|\/|\+))/i],
  ['skill', /^(?:skills?|t[eé]cnica|gymnastics?|gimn[aá]sticos?|ac+es+or(?:y|ies|ios?)|core)\b(?=\s*(?:[:.-]|$|\/|\+))/i],
  ['wod', /^(?:wod|met ?con|conditioning)\b/i],
  ['cool', /^(?:cool[\s-]*down|vuelta a la calma|stretching|estiramientos?)\b/i],
]

export function readBoxText(text: string): BoxText {
  const day: BoxText = { title: '', parts: [] }
  let p: Part | null = null
  let found: Found = { left: '' }
  let ladderAt = 0
  const close = (): void => {
    if (!p) return
    p.blocks = p.blocks.filter(b => b.moves.length || b.rest)
    // One movement per line and a clock that hands out turns: every line is a turn, when there is
    // only time for one or none says how many. "Every 3´" with reps on every line is all of them.
    const only = p.blocks.length === 1 ? p.blocks[0]! : null
    const span = found.every || found.on || 0
    if (only && !only.label && span && only.moves.filter(m => !m.plus).length > 1 && (span < 60 || only.moves.some(m => !m.plus && !m.opts[0]!.n && !m.opts[0]!.range))) {
      const turns: Block[] = []
      for (const m of only.moves) { if (m.plus && turns.length) turns.at(-1)!.moves.push(m); else turns.push({ label: '', moves: [m], notes: [] }) }
      p.blocks = turns
    }
    p.clock = clockOf(found, p)
    if (p.blocks.length || p.notes.length || p.unread.length || p.title) day.parts.push(p)
    p = null
  }
  const open = (kind: PartKind): Part => { close(); found = { left: '' }; ladderAt = 0; p = { kind, title: '', clock: { mode: 'list' }, blocks: [{ label: '', moves: [], notes: [] }], notes: [], unread: [] }; return p }
  const learn = (part: Part, f: Found): void => {
    const { left, ...rest } = f
    found = { ...found, ...rest }
    const name = titleOf(left)
    if (/[a-zñ]{2}/i.test(name.replace(BITS, ''))) part.title = [part.title, name].filter(Boolean).join(' ')
  }
  for (const row of marks(String(text || '').slice(0, TEXT_MAX)).split(/\r?\n/)) {
    let line = row.replace(/^[\s•·▪►>_=-]+/, '').trim()
    if (!line || /^[^a-z0-9ñ*(]+$/i.test(line)) continue
    const head = HEADS.find(([, re]) => re.test(line))
    if (head) {
      const part = open(head[0])
      const rest = line.replace(head[1], '').replace(/^\s*(?:\d\b(?!\s*(?:x|rounds?|sets?|rondas?|series|′)))?\s*[:.-]?\s*/i, '')
      if (!rest) continue
      const f = clockIn(rest)
      if (isClock(f)) { learn(part, f); continue }
      line = rest
      if (!/\d/.test(line)) { part.title = tidy(line); continue }
    }
    if (!p) {
      // The box's name, a date: what comes before the first part. A board with no parts is a WOD.
      const f = clockIn(line)
      if (!isClock(f) && !/^\s*(?:\d|max)/i.test(line)) { if (!/^ej(emplo)?\.?\s*\d+$/i.test(line)) day.title = [day.title, tidy(line)].filter(Boolean).join(' · ').slice(0, 80); continue }
      open('wod')
    }
    const part = p as unknown as Part
    let block = part.blocks.at(-1)!
    if (/^\*/.test(line)) { part.notes.push(tidy(line)); continue }
    if (/^\(.*\)$/.test(line) || /^(?:rest|descans)/i.test(line)) {
      const f = clockIn(line)
      if (f.rest) { found.rest = f.rest; continue }
      if (isClock(f) && !titleOf(f.left)) { learn(part, f); continue }
      const note = tidy(line.replace(/^\(|\)$/g, ''))
      const m = block.moves.at(-1)
      if (m) m.notes.push(note); else part.notes.push(note)
      continue
    }
    // "AMRAP A", "A) 5 Power Clean", "B - 12 ..."
    const turn = /^(?:amrap|bloque|block|part|parte)\s+([A-H])\b\s*[:).-]?\s*(.*)$/i.exec(line) || /^([A-H])\s*(?:[).:]|\s-)\s*(.*)$/.exec(line)
    if (turn) {
      if (/^amrap/i.test(line)) found.ladder = 2
      if (block.moves.length || block.label || block.rest) part.blocks.push(block = { label: '', moves: [], notes: [] })
      block.label = turn[1]!.toUpperCase()
      line = turn[2]!
      if (!line) continue
    }
    // "1´) Burpees" in an EMOM, "3. BMU" in a ladder, "1. Burpees" in a list
    const at = /^(\d{1,2})\s*′?\s*(?:\)|\.(?!\d))\s*(.+)$/.exec(line)
    if (at) {
      line = at[2]!
      if (found.ladder === 1) ladderAt = Number(at[1])
      else if (found.every && !turn && (block.moves.length || block.rest)) part.blocks.push(block = { label: '', moves: [], notes: [] })
    }
    if (/^(?:rest|descanso)\W*$/i.test(line)) { block.rest = true; continue }
    const f = clockIn(line)
    if (isClock(f) && !/[a-zñ]{3}/i.test(titleOf(f.left).replace(BITS, ''))) {
      // "A) AMRAP 5´" under "5´ on, 1´ off": what each turn is, not another clock.
      if (turn && f.amrap && found.on) { found.ladder = 2; continue }
      if (turn && f.amrap && found.amrap && found.amrap !== f.amrap) { block.notes.push(tidy(line)); continue }
      learn(part, f)
      continue
    }
    // "15´ to find 3RM of Back squat"
    const rm = !line.includes('%') && /\b(\d{1,2})\s*RM\b/i.exec(line)
    if (rm) {
      const time = T('(TIME)').exec(line)
      if (time && !found.cap) found.cap = secondsOf(time[1]!)
      const name = tidy(line.replace(rm[0], ' ').replace(T('(?:in|en)?\\s*TIME'), ' ').replace(/\b(?:to|para|find|buscar|encontrar|build(?: up)?|up to|heavy|hasta|of|de|your|tu|new|nuevo)\b/gi, ' ').replace(/[()]/g, ' ')) || part.title
      if (name) { const n = Number(rm[1]); block.moves.push({ raw: tidy(line), opts: [{ name, n: [n, n], unit: 'reps' }], notes: [`${n}RM`] }); continue }
    }
    const moves = readMoves(line)
    if (!moves.length) { part.unread.push(tidy(line)); continue }
    if (found.ladder === 1 && ladderAt) moves.forEach(m => m.opts.forEach(o => { if (!o.n) { o.n = [ladderAt, ladderAt]; o.unit = 'reps' } }))
    block.moves.push(...moves)
  }
  close()
  return day
}

/** How long a part takes by its clock, in seconds, or 0 when the text does not say. */
export function lengthOf(p: Part): number {
  const c = p.clock, turns = Math.max(1, p.blocks.length)
  if (c.mode === 'list') return 0
  // A rest with a single AMRAP is taken inside it.
  if (c.mode === 'amrap') return c.sets * turns * c.cap + (c.sets * turns - 1) * c.rest
  if (c.mode === 'every') return c.every * c.rounds * turns
  if (c.mode === 'onoff') return c.rounds * turns * (c.on + c.off)
  return c.cap
}
/** The same line written the same way: what a choice made once is remembered under. */
export const lineKey = (m: Move): string => m.opts.map(o => plainName(o.name)).join('/').slice(0, 80)
