// The planner behind openGym WOD: a whole cycle of sessions, written from what the athlete said
// about themselves, the time they have and the kit they own. Rules only, no network, no model.
//
// DETERMINISTIC. The same Setup (its seed included) always gives the same cycle, under the same
// RULES version. The whole cycle is written once, when it is made, and kept: a result logged later
// changes the weights a session opens at (load.ts), never which sessions are coming. What changes a
// written session is asked for: today's kit, "Change WOD", a new setup for the weeks ahead.
//
// WHAT IT BALANCES
//   the week     session types per goal and number of days (TYPES), hard strength days apart
//   the cycle    strength climbs week by week (WAVE), with a light week before `maxHard` runs out
//   the WOD      time domains take turns, a mode is not used twice in a row, and movements are
//                scored against what the last sessions used, so a pattern or a pair does not repeat
//   the tests    the same benchmark in the first and the last week (bench.ts), on days without a
//                heavy lift where the week has them
//   the clock    every block has a budget (BUDGET) that adds up to less than the minutes asked for
import type { Athlete, Domain, Dose, Goal, Kit, Session, SessionType, Setup, SkillBlock, Strength, Wod, WodMode } from './types.ts'
import { MOVES, MOVE, LIFTS, LIFT, SKILLS, WARM, COOL, blocked, hasKit, lvl, skillOf } from './moves.ts'
import type { Family, LiftDef, Move, Pattern } from './moves.ts'
import { hasBell, pickBench, plain } from './bench.ts'

/** Raised when the same setup would give another cycle. A running cycle keeps the one it was written with. */
export const RULES = 2
export const WEEKS = [4, 6, 8, 12]
export const DAYS = [2, 3, 4, 5, 6]
export const MINUTES = [30, 45, 60, 75]

/* ---------- a seeded generator ---------- */
export function rng(seed: number): () => number {
  let x = (seed >>> 0) || 0x9e3779b9
  const next = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296 }
  for (let i = 0; i < 8; i++) next()
  return next
}
export const mix = (...ns: number[]): number => ns.reduce((h, n) => Math.imul((h ^ (n + 0x9e3779b9)) >>> 0, 0x01000193) >>> 0, 0x811c9dc5)

/* ---------- the week ---------- */
const TYPES: Record<Goal, Record<number, SessionType[]>> = {
  general: { 2: ['strength', 'strength'], 3: ['strength', 'gym', 'strength'], 4: ['strength', 'gym', 'strength', 'engine'], 5: ['strength', 'gym', 'oly', 'engine', 'strength'], 6: ['strength', 'gym', 'oly', 'engine', 'strength', 'mixed'] },
  strength: { 2: ['strength', 'strength'], 3: ['strength', 'oly', 'strength'], 4: ['strength', 'oly', 'strength', 'engine'], 5: ['strength', 'gym', 'strength', 'oly', 'strength'], 6: ['strength', 'engine', 'strength', 'oly', 'strength', 'gym'] },
  endurance: { 2: ['engine', 'strength'], 3: ['engine', 'strength', 'engine'], 4: ['engine', 'strength', 'engine', 'gym'], 5: ['engine', 'strength', 'engine', 'gym', 'engine'], 6: ['engine', 'strength', 'engine', 'gym', 'engine', 'strength'] },
  gymnastics: { 2: ['gym', 'strength'], 3: ['gym', 'strength', 'gym'], 4: ['gym', 'strength', 'gym', 'engine'], 5: ['gym', 'strength', 'gym', 'engine', 'gym'], 6: ['gym', 'strength', 'gym', 'engine', 'gym', 'oly'] },
}
/** The session types of week `w`. Three days or fewer take turns with what they have no room for. */
export function weekTypes(goal: Goal, days: number, w: number): SessionType[] {
  const list = [...(TYPES[goal][days] || TYPES[goal][3]!)]
  if (goal === 'general' && days === 3 && w % 2 === 1) list[1] = w % 4 === 3 ? 'oly' : 'engine'
  if (goal === 'general' && days === 4 && w % 3 === 2) list[1] = 'oly'
  if (goal === 'gymnastics' && days === 3 && w % 3 === 2) list[2] = 'engine'
  return list
}

/** The light weeks (0-based) of a cycle: never more than `maxHard` hard weeks in a row, and the last week is never one. */
export function deloadWeeks(weeks: number, maxHard: number): number[] {
  const max = Math.max(3, Math.min(8, Math.round(maxHard) || 6))
  const n = Math.ceil((weeks + 1) / (max + 1)) - 1
  // Spread evenly: n light weeks cut the cycle into n + 1 stretches of about the same length.
  return Array.from({ length: n }, (_, i) => Math.round(((i + 1) * (weeks + 1)) / (n + 1)) - 1)
}

/* ---------- strength ---------- */
// Sets, reps, %1RM and RPE from the first hard week to the last.
const WAVE: { sets: number; reps: number; pct: number; rpe: number }[] = [
  { sets: 4, reps: 6, pct: 68, rpe: 7 },
  { sets: 5, reps: 5, pct: 72, rpe: 7 },
  { sets: 5, reps: 5, pct: 75, rpe: 7.5 },
  { sets: 5, reps: 4, pct: 78, rpe: 8 },
  { sets: 5, reps: 3, pct: 82, rpe: 8 },
  { sets: 4, reps: 3, pct: 85, rpe: 8.5 },
]
const LIGHT = { sets: 3, reps: 5, pct: 60, rpe: 6 }
export function waveAt(w: number, weeks: number, light: number[]): { sets: number; reps: number; pct: number; rpe: number } {
  if (light.includes(w)) return LIGHT
  const hard = Array.from({ length: weeks }, (_, i) => i).filter(i => !light.includes(i))
  const at = hard.indexOf(w)
  return WAVE[hard.length < 2 ? 0 : Math.round((at / (hard.length - 1)) * (WAVE.length - 1))]!
}
const LIFT_TURNS: Record<Goal, Family[]> = {
  general: ['squat', 'press', 'hinge', 'pull'], strength: ['squat', 'press', 'hinge'], endurance: ['squat', 'hinge', 'press'], gymnastics: ['press', 'squat', 'pull', 'hinge'],
}
/** The lift a family trains here: the first one that can be done, `turn` walking the bar variants. */
export function pickLift(fam: Family, a: Athlete, kit: Kit, turn = 0, skip: string[] = []): LiftDef | null {
  const can = LIFTS.filter(l => l.fam === fam && !skip.includes(l.k) && !blocked(l, a, kit))
  const bars = can.filter(l => l.on === 'bar' && l.ref)
  if (bars.length) return bars[turn % bars.length]!
  return can[0] || null
}

/* ---------- the clock ---------- */
export interface Budget { warm: number; a: number; wod: number; long: number; cool: number }
/** Minutes per block; `a` the strength or skill block, `wod` beside one, `long` without one. They
 *  leave a few minutes for setting up and changing over. */
export const BUDGET: Record<number, Budget> = {
  30: { warm: 4, a: 0, wod: 17, long: 17, cool: 3 },
  45: { warm: 6, a: 16, wod: 12, long: 26, cool: 3 },
  60: { warm: 8, a: 24, wod: 16, long: 32, cool: 4 },
  75: { warm: 10, a: 30, wod: 22, long: 38, cool: 5 },
}
export const budgetOf = (minutes: number): Budget => BUDGET[minutes] || BUDGET[60]!
const CHANGE = 5          // seconds between two movements
const PACE = [1.35, 1.15, 1]   // how much longer a rep takes: beginner, scaled, Rx
export const secOf = (m: Move, n: number, level: number): number => (m.u === 'sec' ? n : n * m.s * PACE[level]!)
const roundSec = (doses: Dose[], level: number): number => doses.reduce((s, d) => s + secOf(MOVE[d.k]!, d.n, level) + CHANGE, 0)
/** Reps to a number people count: 5s for long sets, 50s for metres. */
export function neat(m: Move, n: number): number {
  if (m.u === 'm') return m.p === 'mono' ? Math.max(100, Math.round(n / 50) * 50) : Math.max(10, Math.round(n / 5) * 5)
  if (m.u === 'sec') return Math.max(20, Math.round(n / 5) * 5)
  return Math.max(1, n > 30 ? Math.round(n / 10) * 10 : n > 20 ? Math.round(n / 5) * 5 : Math.round(n))
}

export const restOf = (st: Strength): number => (st.pct >= 80 ? 150 : st.pct >= 70 ? 120 : 90)
export function strengthMin(st: Strength): number {
  const bar = LIFT[st.k]?.on === 'bar'
  return ((bar ? 240 : 90) + st.sets * (st.reps * 4 + restOf(st))) / 60
}
export function skillMin(b: SkillBlock, level: number): number {
  return (b.sets * (b.moves.reduce((s, d) => s + secOf(MOVE[d.k]!, d.n, level) + 15, 0) + 45)) / 60
}
/** The WOD's length in minutes: its clock, or for a For Time what it is expected to take. */
export const wodMin = (w: Wod): number => w.min
/** The most a WOD can last: a For Time runs to its cap. */
export const wodMax = (w: Wod): number => (w.mode === 'fortime' ? (w.cap || 0) / 60 : w.min)
/** The whole session at its longest, warm-up to stretch, changing over included. */
export function sessionMin(s: Session, minutes: number, level: number): number {
  const b = budgetOf(minutes)
  const parts = 1 + (s.strength ? 1 : 0) + (s.skill ? 1 : 0)
  return b.warm + (s.strength ? strengthMin(s.strength) : 0) + (s.skill ? skillMin(s.skill, level) : 0) + wodMax(s.wod) + b.cool + parts
}

/* ---------- the WOD ---------- */
export interface Used { moves: Map<string, number>; pats: Map<string, number>; combos: Set<string>; mode?: WodMode; at: number }
export const newUsed = (): Used => ({ moves: new Map(), pats: new Map(), combos: new Set(), at: 0 })
const comboOf = (moves: Dose[]): string => moves.map(d => d.k).sort().join('+')
export function markUsed(u: Used, s: Session): void {
  u.at++
  for (const d of s.wod.moves) { u.moves.set(d.k, u.at); u.pats.set(MOVE[d.k]!.p, u.at) }
  if (s.strength) u.pats.set(LIFT[s.strength.k]!.fam, u.at)
  u.combos.add(comboOf(s.wod.moves))
  u.mode = s.wod.mode
}

const PAT_OF: Record<Family, Pattern[]> = { squat: ['squat', 'lunge'], press: ['press'], hinge: ['hinge'], pull: ['pull'] }
const TURN: Record<SessionType, Domain[]> = {
  strength: ['short', 'medium', 'short', 'medium'], gym: ['medium', 'long', 'medium', 'short'], oly: ['medium', 'short'], engine: ['long', 'long', 'medium'], mixed: ['long'],
}
const LENGTH: Record<Domain, [number, number]> = { short: [6, 9], medium: [10, 15], long: [18, 34] }

function candidates(a: Athlete, kit: Kit): Move[] { return MOVES.filter(m => !blocked(m, a, kit)) }

/** `n` movements that go together: different patterns, one engine movement where it fits, fresh before used. */
function pickMoves(n: number, ctx: { a: Athlete; kit: Kit; used: Used; rand: () => number; type: SessionType; goal: Goal; tired: Pattern[]; ok: (m: Move) => boolean; ban: string[] }): Move[] {
  const pool = candidates(ctx.a, ctx.kit).filter(m => ctx.ok(m))
  const out: Move[] = []
  const level = lvl(ctx.a.level)
  const score = (m: Move): number => {
    let s = ctx.rand() * 5
    const last = ctx.used.moves.get(m.k)
    if (last != null) s -= Math.max(0, 8 - (ctx.used.at - last) * 1.3)
    const pat = ctx.used.pats.get(m.p)
    if (pat != null && m.p !== 'mono') s -= Math.max(0, 2.5 - (ctx.used.at - pat))
    if (ctx.ban.includes(m.k)) s -= 20
    if (ctx.tired.includes(m.p)) s -= 6
    if (ctx.goal === 'gymnastics' && m.m === 'G') s += 1.5
    if (ctx.goal === 'strength' && m.m === 'W') s += 1.5
    if (ctx.type === 'gym' && m.sk) s += 2
    if (ctx.type === 'oly' && m.load) s += 1
    // What someone at this level would call filler, when there is something better to do it with.
    if (level > 0 && (m.k === 'jack' || m.k === 'kneerun' || m.k === 'kneepush' || m.k === 'superman' || m.k === 'bridge')) s -= 3
    if (level === 2 && (m.k === 'su' || m.k === 'stepup' || m.k === 'ringrow' || m.k === 'jumppull' || m.k === 'hangknee')) s -= 3
    // Kit in the room beats an empty floor.
    if (m.need.some(k => k !== 'wall')) s += 1.2
    return s
  }
  const wantMono = ctx.type === 'engine' || (n >= 3 && ctx.rand() < 0.65) || (n === 2 && ctx.rand() < 0.35)
  const ranked = pool.map(m => ({ m, s: score(m) })).sort((x, y) => y.s - x.s || (x.m.k < y.m.k ? -1 : 1))
  const take = (f: (m: Move) => boolean): boolean => {
    const hit = ranked.find(x => !out.includes(x.m) && f(x.m))
    if (hit) out.push(hit.m)
    return !!hit
  }
  if (wantMono) take(m => m.p === 'mono')
  const near = (m: Move): boolean => out.every(o => o.p !== m.p && !(o.p === 'squat' && m.p === 'lunge') && !(o.p === 'lunge' && m.p === 'squat'))
  while (out.length < n) {
    // Two shoulder-heavy movements are plenty, and one skill under fatigue is.
    const calm = (m: Move): boolean => (m.z.includes('shoulder') ? out.filter(o => o.z.includes('shoulder')).length < Math.max(1, n - 2) : true)
      && !(m.sk && out.some(o => o.sk))
    if (take(m => near(m) && calm(m) && !(m.p === 'mono' && !wantMono))) continue
    if (take(m => near(m) && calm(m))) continue
    if (take(near)) continue
    if (take(m => out.every(o => o.id !== m.id))) continue
    break
  }
  // The engine movement opens the round; the rest keep the order they were picked in.
  return out.sort((x, y) => Number(y.p === 'mono') - Number(x.p === 'mono'))
}

const doseOf = (m: Move, level: number, f = 1): Dose => ({ k: m.k, n: neat(m, m.n[level]! * f) })
/** Keeps every movement inside what one WOD may ask of it. */
const capped = (doses: Dose[], rounds: number, level: number): Dose[] => doses.map(d => {
  const m = MOVE[d.k]!
  const max = m.max[level]!
  return d.n * rounds > max ? { k: d.k, n: neat(m, Math.max(1, Math.floor(max / rounds))) } : d
})
const SCHEME_BY: number[][][] = [
  [[15, 12, 9], [12, 9, 6], [10, 8, 6, 4]],
  [[15, 12, 9], [21, 15, 9], [12, 10, 8, 6]],
  [[21, 15, 9], [21, 15, 9], [15, 12, 9, 6], [10, 9, 8, 7, 6, 5, 4, 3, 2, 1]],
]

export interface WodCtx { setup: Setup; type: SessionType; budget: number; dom: Domain; used: Used; tired: Pattern[]; seed: number; light?: boolean; ban?: string[]; avoidMode?: WodMode; /** The mode of the session after this one, when it is known. */ before?: WodMode; /** The WOD is the whole session: at least this long. */ floor?: number; /** The strength lift's exercise: never in the same day's WOD. */ liftId?: string }

/** One WOD inside `budget` minutes, or null when the athlete's limits leave nothing to build it from. */
export function buildWod(c: WodCtx): Wod | null {
  const rand = rng(c.seed)
  const level = lvl(c.setup.athlete.level)
  const [low, hi] = LENGTH[c.dom]
  const lo = Math.min(c.budget, Math.max(low, c.floor || 0))
  let target = Math.min(c.budget, lo + rand() * (Math.min(hi, c.budget) - Math.min(lo, c.budget)))
  if (c.light) target = Math.max(5, target * 0.7)
  target = Math.max(4, Math.round(target))
  const modes: WodMode[] = c.dom === 'short' ? ['fortime', 'amrap', 'intervals', 'fortime'] : c.dom === 'medium' ? ['amrap', 'fortime', 'emom', 'fortime'] : ['amrap', 'emom', 'fortime', 'intervals']
  const avoid = c.avoidMode || c.used.mode
  const open = modes.filter(m => m !== avoid && m !== c.before)
  const mode = (open.length ? open : modes)[Math.floor(rand() * (open.length || modes.length))]!
  const scheme = mode === 'fortime' && c.dom !== 'long' && rand() < (c.floor ? 0.35 : 0.6) ? SCHEME_BY[level]![Math.floor(rand() * SCHEME_BY[level]!.length)]! : null
  let n = c.dom === 'short' ? 2 : c.dom === 'medium' ? (rand() < 0.35 ? 2 : 3) : (rand() < 0.5 ? 3 : 4)
  if (scheme) n = scheme.length > 6 ? 2 : rand() < 0.7 ? 2 : 3
  const ok = (m: Move): boolean => {
    if (m.id === c.liftId) return false
    // A 400 m run does not fit in a minute, and nobody fits a rope climb's rest in one either.
    if (mode === 'emom') return m.k !== 'run' && m.k !== 'ropeclimb' && m.k !== 'wallwalk'
    if (mode === 'intervals') return m.k !== 'ropeclimb' && m.k !== 'cj' && !(m.k === 'run' && c.dom === 'short')
    if (scheme) return m.sch === true && m.max[level]! >= scheme.reduce((a, b) => a + b, 0) * 0.95
    return true
  }
  const ctx = { a: c.setup.athlete, kit: c.setup.kit, used: c.used, rand, type: c.type, goal: c.setup.goal, tired: c.tired, ok, ban: c.ban || [] }
  let picked = pickMoves(n, ctx)
  // The same movements already met in this cycle: look again, a few times, then live with it.
  for (let i = 0; i < 6 && picked.length > 1 && c.used.combos.has(picked.map(m => m.k).sort().join('+')); i++) picked = pickMoves(n, { ...ctx, ban: [...ctx.ban, picked[picked.length - 1]!.k] })
  if (!picked.length) return scheme ? buildWod({ ...c, seed: mix(c.seed, 7) }) : null
  if (scheme && picked.length < 2) return buildWod({ ...c, seed: mix(c.seed, 11) })
  const base = picked.map(m => doseOf(m, level))

  if (mode === 'emom') {
    const doses = picked.map(m => ({ k: m.k, n: neat(m, Math.min(m.n[level]! * 1.1, (m.u === 'sec' ? 40 : 38 / (m.s * PACE[level]!)))) }))
    const count = Math.max(doses.length * 2, Math.floor(target / doses.length) * doses.length)
    return { mode, dom: c.dom, moves: capped(doses, Math.ceil(count / doses.length), level), every: 60, count, min: count }
  }
  if (mode === 'intervals') {
    const [work, rest] = c.dom === 'short' ? [20, 10] : level === 0 ? [30, 30] : [40, 20]
    const doses = picked.map(m => ({ k: m.k, n: work }))
    const rounds = Math.max(2, Math.floor((target * 60) / ((work + rest) * doses.length)))
    return { mode, dom: c.dom, moves: doses, work, rest, rounds, min: Math.ceil((rounds * doses.length * (work + rest)) / 60) }
  }
  if (mode === 'amrap') {
    // About a round every two minutes, a little longer on the long ones.
    const doses = capped(base, Math.max(2, Math.round((target * 60) / roundSec(base, level))), level)
    return { mode, dom: c.dom, moves: doses, cap: target * 60, min: target }
  }
  const capMin = (est: number): number => Math.min(c.budget, Math.max(Math.ceil(est * 1.35), Math.ceil(est) + 2))
  if (scheme) {
    const doses = picked.map(m => ({ k: m.k, n: scheme[0]! }))
    const est = scheme.reduce((s, r) => s + picked.reduce((q, m) => q + secOf(m, r, level) + CHANGE, 0), 0) * 1.25 / 60
    if (est * 1.15 <= c.budget) return { mode, dom: c.dom, moves: doses, scheme: [...scheme], rounds: scheme.length, cap: capMin(est) * 60, min: Math.ceil(est) }
  }
  // Rounds for time: aim under the target, so the cap is a limit and not the plan.
  const aim = Math.max(3, Math.min(target, c.budget / 1.3))
  const rounds = Math.max(2, Math.min(10, Math.round((aim * 60) / (roundSec(base, level) * 1.1))))
  let doses = capped(base, rounds, level)
  const est = () => (roundSec(doses, level) * rounds * 1.1) / 60
  if (est() > aim) doses = doses.map(d => ({ k: d.k, n: neat(MOVE[d.k]!, Math.max(1, d.n * (aim / est()))) }))
  return { mode, dom: c.dom, moves: doses, rounds, cap: capMin(est()) * 60, min: Math.max(1, Math.ceil(est())) }
}

/* ---------- the skill block ---------- */
function buildSkill(setup: Setup, turn: number, minutes: number, light: boolean): SkillBlock | null {
  const a = setup.athlete
  const level = lvl(a.level)
  const can = (k: string, skill = true): boolean => !!MOVE[k] && !blocked(MOVE[k]!, a, setup.kit, { skill })
  const olys = ['clean', 'snatch', 'ohs']
  const gym = SKILLS.filter(s => !olys.includes(s.sk))
  // What is being learned comes first, each in turn; then what is not there yet; then practice of what is.
  const by = (st: string) => gym.filter(s => skillOf(a, s.sk) === st && (st === 'ok' ? can(s.k) : (st === 'learning' && can(s.k, false)) || s.build.some(b => can(b))) && hasKit(setup.kit, st === 'no' ? [] : MOVE[s.k]!.need))
  const list = by('learning').length ? by('learning') : by('no').length && turn % 2 === 0 ? by('no') : by('ok').length ? by('ok') : by('no')
  const s = list[turn % Math.max(1, list.length)]
  const moves: Dose[] = []
  const add = (k: string, f: number) => { if (moves.length < 3 && !moves.some(d => d.k === k)) moves.push(doseOf(MOVE[k]!, level, f)) }
  if (s) {
    const st = skillOf(a, s.sk)
    if (st === 'ok') add(s.k, 0.6)
    else if (st === 'learning' && can(s.k, false)) moves.push({ k: s.k, n: Math.max(1, neat(MOVE[s.k]!, MOVE[s.k]!.n[0]! * 0.5)) })
    for (const b of s.build) if (can(b)) add(b, 0.8)
  }
  for (const k of ['hollow', 'plank', 'superman', 'airsq']) if (moves.length < 2 && can(k)) add(k, 1)
  if (!moves.length) return null
  const block: SkillBlock = { sk: s ? s.sk : null, sets: light ? 3 : 7, moves }
  while (block.sets > 2 && skillMin(block, level) > minutes) block.sets--
  if (skillMin(block, level) > minutes) block.moves = block.moves.slice(0, 2)
  return skillMin(block, level) > minutes + 1 ? null : block
}
/** The Olympic block: the lift itself at a working %, its technique with a light bar, or what leads to it. */
function buildOly(setup: Setup, turn: number, wave: { reps: number; pct: number }, minutes: number, light: boolean): SkillBlock | null {
  const a = setup.athlete
  const level = lvl(a.level)
  const which = [['clean', 'pclean'], ['snatch', 'psnatch']] as const
  for (let i = 0; i < 2; i++) {
    const [sk, k] = which[(turn + i) % 2]!
    const st = skillOf(a, sk)
    const m = MOVE[k]!
    const moves: Dose[] = []
    if (st !== 'no' && !blocked(m, a, setup.kit, { skill: false })) moves.push({ k, n: st === 'ok' ? (wave.pct >= 80 ? 2 : 3) : 3 })
    for (const b of SKILLS.find(s => s.sk === sk)!.build) if (moves.length < 2 && !blocked(MOVE[b]!, a, setup.kit)) moves.push(doseOf(MOVE[b]!, level, 0.7))
    if (!moves.length) continue
    const block: SkillBlock = { sk, sets: light ? 4 : 7, moves }
    while (block.sets > 3 && skillMin(block, level) + 3 > minutes) block.sets--
    return block
  }
  return null
}

/* ---------- around it ---------- */
const patternsOf = (s: Pick<Session, 'strength' | 'skill' | 'wod'>): Pattern[] => [...new Set([
  ...(s.strength ? PAT_OF[LIFT[s.strength.k]!.fam] : []), ...(s.skill?.moves || []).map(d => MOVE[d.k]!.p), ...s.wod.moves.map(d => MOVE[d.k]!.p),
])]
export function around(s: Pick<Session, 'strength' | 'skill' | 'wod'>, setup: Setup, seed: number): { warm: string[]; cool: string[] } {
  const rand = rng(seed)
  const pats = patternsOf(s)
  // An exercise is in a session once: what the WOD does is not its own warm-up.
  const taken = new Set([...s.wod.moves, ...(s.skill?.moves || [])].map(d => MOVE[d.k]!.id))
  const rank = <T extends { id: string; for: Pattern[] }>(list: T[]) => list.filter(x => !taken.has(x.id))
    .map(x => ({ x, s: x.for.filter(p => pats.includes(p)).length + rand() * 1.5 })).sort((a, b) => b.s - a.s || (a.x.id < b.x.id ? -1 : 1)).map(y => y.x.id)
  const zones = setup.athlete.zones
  const warm = rank(WARM.filter(x => hasKit(setup.kit, x.need) && !x.z.some(z => zones.includes(z)))).slice(0, setup.minutes >= 45 ? 4 : 3)
  return { warm, cool: rank(COOL.filter(x => !x.z.some(z => zones.includes(z)))).slice(0, 3) }
}

/* ---------- a session ---------- */
interface Counters { lift: number; skill: number; oly: number; turn: Record<string, number>; fam: Record<string, number> }

function buildSession(setup: Setup, type: SessionType, w: number, s: number, wave: ReturnType<typeof waveAt>, light: boolean, lastWeek: boolean, used: Used, c: Counters, { test, before }: { test?: Wod; before?: WodMode } = {}): Session | null {
  const level = lvl(setup.athlete.level)
  const b = budgetOf(setup.minutes)
  const out: Partial<Session> = { type }
  const testIds = (test?.moves || []).map(d => MOVE[d.k]!.id)
  if (b.a > 0 && type === 'strength') {
    const turns = LIFT_TURNS[setup.goal]
    for (let i = 0; i < turns.length && !out.strength; i++) {
      const fam = turns[(c.lift + i) % turns.length]!
      const lift = pickLift(fam, setup.athlete, setup.kit, Math.floor((c.fam[fam] || 0) / 2), LIFTS.filter(l => testIds.includes(l.id)).map(l => l.k))
      if (!lift) continue
      c.fam[fam] = (c.fam[fam] || 0) + 1
      c.lift += i + 1
      out.strength = strengthFor(lift, wave, level, light, lastWeek, b.a)
    }
  } else if (test) { /* no skill work before a test */ }
  else if (b.a > 0 && type === 'oly') out.skill = buildOly(setup, c.oly++, wave, b.a, light) || undefined
  else if (b.a > 0 && type === 'gym') out.skill = buildSkill(setup, c.skill++, b.a, light) || undefined
  // Test day: warm, do it, go home. Nothing before it but the lift of a week made of nothing else.
  if (test) {
    const body = { ...(out.strength ? { strength: out.strength } : {}), wod: { ...test, moves: test.moves.map(d => ({ ...d })) } }
    const rim = around(body, setup, mix(setup.seed, w, s, 99))
    return { type, warm: rim.warm, ...body, cool: rim.cool }
  }
  const alone = !out.strength && !out.skill
  const doms = TURN[type]
  const at = (c.turn[type] = (c.turn[type] || 0) + 1) - 1
  let dom: Domain = doms[at % doms.length]!
  // A skill block rarely fills its half: what it leaves goes to the WOD.
  const spare = out.skill && !out.strength ? Math.max(0, Math.floor(b.a - skillMin(out.skill, level)) - 1) : 0
  const budget = alone ? b.long : b.wod + spare
  if (alone && dom === 'short' && budget >= 14) dom = 'medium'
  if (dom === 'long' && budget < 18) dom = 'medium'
  if (dom === 'medium' && budget < 10) dom = 'short'
  const tired = out.strength ? PAT_OF[LIFT[out.strength.k]!.fam] : []
  const wod = buildWod({ setup, type, budget, dom, used, tired, seed: mix(setup.seed, w, s, 0), light, before, floor: alone ? Math.floor(b.long * 0.6) : 0, liftId: out.strength && LIFT[out.strength.k]!.id, ban: (out.skill?.moves || []).map(d => d.k) })
  if (!wod) return null
  // An exercise belongs to one block: twice in a routine it would share one history entry's target.
  const ids = new Set(wod.moves.map(d => MOVE[d.k]!.id))
  if (out.skill) { out.skill.moves = out.skill.moves.filter(d => !ids.has(MOVE[d.k]!.id)); if (!out.skill.moves.length) delete out.skill }
  const body: Pick<Session, 'strength' | 'skill' | 'wod'> = { ...(out.strength ? { strength: out.strength } : {}), ...(out.skill ? { skill: out.skill } : {}), wod }
  const extra = accessory(setup, { type, warm: [], cool: [], ...body }, used, mix(setup.seed, w, s, 55), light)
  if (extra) Object.assign(body, { skill: extra })
  const rim = around(body, setup, mix(setup.seed, w, s, 99))
  return { type, warm: rim.warm, ...body, cool: rim.cool, ...(light ? { deload: true } : {}) }
}

/** What is left of the hour after a short WOD: two easy movements for what the day did not touch. */
function accessory(setup: Setup, s: Session, used: Used, seed: number, light: boolean): SkillBlock | null {
  if (s.skill || light || setup.minutes < 45) return null
  const level = lvl(setup.athlete.level)
  const room = setup.minutes - sessionMin(s, setup.minutes, level) - 3
  if (room < 7) return null
  const rand = rng(seed)
  const pats = patternsOf(s)
  const ids = new Set([...s.wod.moves.map(d => MOVE[d.k]!.id), ...(s.strength ? [LIFT[s.strength.k]!.id] : [])])
  const pool = candidates(setup.athlete, setup.kit).filter(m => ['pull', 'core', 'press', 'lunge', 'carry', 'hinge'].includes(m.p) && !ids.has(m.id) && m.load?.on !== 'bar' && !m.sk && m.k !== 'burpeedb')
    .map(m => ({ m, s: (pats.includes(m.p) ? 0 : 4) + (m.p === 'pull' ? 1.5 : m.p === 'core' ? 1 : 0) - Math.max(0, 4 - (used.at - (used.moves.get(m.k) ?? -9))) + rand() * 3 }))
    .sort((a, b) => b.s - a.s || (a.m.k < b.m.k ? -1 : 1)).map(x => x.m)
  const one = pool[0]
  const two = pool.find(m => one && m.p !== one.p)
  if (!one || !two) return null
  const block: SkillBlock = { sk: null, sets: 5, moves: [doseOf(one, level), doseOf(two, level)] }
  while (block.sets > 2 && skillMin(block, level) > Math.min(room, 14)) block.sets--
  return skillMin(block, level) > room ? null : block
}

export function strengthFor(lift: LiftDef, wave: { sets: number; reps: number; pct: number; rpe: number }, level: number, light: boolean, last: boolean, minutes: number): Strength {
  // Only a bar lift with a 1RM to read runs on a percentage; anything lighter works for reps instead.
  // Strict pull-ups are heavy enough at the bar's own reps.
  const reps = (lift.on === 'bar' && lift.ref) || lift.k === 'pullstrict' ? wave.reps : lift.on === 'bar' ? wave.reps + 4 : light ? 8 : Math.round(12 - (wave.pct - 68) / 4.5)
  // A beginner stays a step under: the bar has to look the same on every rep first.
  const pct = level === 0 ? Math.min(78, wave.pct) : wave.pct
  const st: Strength = { k: lift.k, sets: wave.sets, reps: level === 0 && pct < wave.pct ? Math.max(4, reps) : reps, pct, rpe: level === 0 ? Math.min(8, wave.rpe) : wave.rpe, ...(last && !light && lift.ref ? { last: true } : {}) }
  while (st.sets > 3 && strengthMin(st) > minutes) st.sets--
  return st
}

/**
 * Where a cycle's benchmark goes, in its first and its last week, and the minutes it has there. Both
 * on a day without heavy strength, of the same type if there is one, or both after the lift: one
 * fresh and one tired would say nothing.
 */
export function testSlots(setup: Pick<Setup, 'goal' | 'days' | 'weeks' | 'minutes'>): { first: number; last: number; budget: number } | null {
  const a = weekTypes(setup.goal, setup.days, 0), z = weekTypes(setup.goal, setup.days, setup.weeks - 1)
  const b = budgetOf(setup.minutes)
  const free: SessionType[] = ['engine', 'mixed', 'gym', 'oly']
  for (const x of free) if (a.includes(x) && z.includes(x)) return { first: a.indexOf(x), last: z.indexOf(x), budget: b.long }
  const first = a.findIndex(x => free.includes(x)), last = z.findIndex(x => free.includes(x))
  if (first >= 0 && last >= 0) return { first, last, budget: b.long }
  const f = a.indexOf('strength'), l = z.indexOf('strength')
  return f >= 0 && l >= 0 ? { first: f, last: l, budget: b.wod } : null
}

/**
 * The whole cycle, week by week, or null when the limits given leave nothing to program. `keep` is
 * the benchmark of a cycle already running, null for none; without it one is picked.
 */
export function generate(setup: Setup, keep?: Wod | null): Session[][] | null {
  const at = setup.prefs.tests === false || keep === null ? null : testSlots(setup)
  const picked = at && (keep || pickBench(setup.athlete, setup.kit, setup.goal, at.budget, rng(mix(setup.seed, 77))))
  const test = picked && wodMax(picked) <= at.budget ? picked : null
  const testAt = (w: number, s: number): boolean => !!test && !!at && ((w === 0 && s === at.first) || (w === setup.weeks - 1 && s === at.last))
  const light = deloadWeeks(setup.weeks, setup.prefs.maxHard)
  const used = newUsed()
  if (test) used.combos.add(comboOf(test.moves))
  const c: Counters = { lift: 0, skill: 0, oly: 0, turn: {}, fam: {} }
  const plan: Session[][] = []
  for (let w = 0; w < setup.weeks; w++) {
    const wave = waveAt(w, setup.weeks, light)
    const week: Session[] = []
    const types = weekTypes(setup.goal, setup.days, w)
    for (const [s, type] of types.entries()) {
      const next = s + 1 < types.length ? testAt(w, s + 1) : testAt(w + 1, 0)
      const session = buildSession(setup, type, w, s, wave, light.includes(w), w === setup.weeks - 1, used, c, { ...(testAt(w, s) ? { test: test! } : {}), ...(next ? { before: test!.mode } : {}) })
      if (!session) return null
      markUsed(used, session)
      week.push(session)
    }
    plan.push(week)
  }
  return plan
}

/**
 * One session on its own, for a day away from the box: strength when there is time and a lift for
 * the kit, else a WOD that fills the time. `n` were done before it, `before` are the last of them.
 * A short WOD would leave half the time asked for empty, so it looks again for one that fills it.
 */
export function oneSession(setup: Setup, n: number, before: Session[] = []): Session | null {
  const used = newUsed()
  for (const s of before) markUsed(used, s)
  const lifts = budgetOf(setup.minutes).a > 0 && LIFT_TURNS[setup.goal].some(f => pickLift(f, setup.athlete, setup.kit))
  const type: SessionType = lifts ? 'strength' : n % 2 ? 'engine' : 'mixed'
  const length = (s: Session): number => sessionMin(s, setup.minutes, lvl(setup.athlete.level))
  let best: Session | null = null
  for (let i = 0; i < 12 && !(best && length(best) >= setup.minutes * 0.75); i++) {
    const s = buildSession({ ...setup, seed: mix(setup.seed, i) }, type, 0, n, WAVE[0]!, false, false, used, { lift: n, skill: n, oly: n, turn: { [type]: n }, fam: {} })
    if (s && (!best || length(s) > length(best))) best = s
  }
  return best
}

/* ---------- changing what is written ---------- */

const usedAround = (plan: Session[][], w: number, s: number): Used => {
  const u = newUsed()
  const flat = plan.flatMap((week, i) => week.map((x, j) => ({ x, i, j })))
  const at = flat.findIndex(y => y.i === w && y.j === s)
  for (const y of flat.slice(Math.max(0, at - 5), at)) markUsed(u, y.x)
  for (const y of flat) u.combos.add(comboOf(y.x.wod.moves))
  return u
}
const bodyOf = (s: Session): Omit<Session, 'base' | 'kit'> => { const { base: _b, kit: _k, ...rest } = s; return rest }

/** "Change WOD": another one for the same slot, same kind of effort, other movements. Strength and skill stay. */
export function rerollWod(plan: Session[][], w: number, s: number, setup: Setup): Session | null {
  const cur = plan[w]?.[s]
  if (!cur) return null
  const roll = (cur.roll || 0) + 1
  const b = budgetOf(setup.minutes)
  const here = cur.kit ? { ...setup, kit: cur.kit } : setup
  const wod = buildWod({
    setup: here, type: cur.type, budget: cur.strength || cur.skill ? b.wod : b.long, floor: cur.strength || cur.skill ? 0 : Math.floor(b.long * 0.6), dom: cur.wod.dom, used: usedAround(plan, w, s),
    tired: cur.strength ? PAT_OF[LIFT[cur.strength.k]!.fam] : [], seed: mix(setup.seed, w, s, roll), light: cur.deload,
    liftId: cur.strength && LIFT[cur.strength.k]!.id, ban: [...cur.wod.moves, ...(cur.skill?.moves || [])].map(d => d.k), avoidMode: cur.wod.mode,
  })
  if (!wod) return null
  const next: Session = { ...cur, wod, roll }
  delete next.swaps
  const now = new Set(wod.moves.map(d => MOVE[d.k]!.id))
  if (next.skill?.moves.some(d => now.has(MOVE[d.k]!.id))) {
    next.skill = { ...next.skill, moves: next.skill.moves.filter(d => !now.has(MOVE[d.k]!.id)) }
    if (!next.skill.moves.length) delete next.skill
  }
  const rim = around(next, here, mix(setup.seed, w, s, 99))
  // The session before today's kit keeps its own WOD: undoing the kit brings that one back.
  return { ...next, warm: rim.warm, cool: rim.cool }
}

/** What could take movement `k`'s place, best first: the same pattern, then the same kind, then the same effort. */
export function substitutes(k: string, a: Athlete, kit: Kit, taken: string[] = [], { sch = false } = {}): Move[] {
  const m = MOVE[k]
  if (!m) return []
  const ids = new Set(taken.map(t => MOVE[t]?.id))
  const kin: Partial<Record<Pattern, Pattern[]>> = { squat: ['lunge', 'jump'], lunge: ['squat'], jump: ['squat', 'lunge', 'full'], hinge: ['full', 'squat'], pull: ['hinge', 'core'], press: ['full'], mono: ['jump', 'full'], core: ['full'], full: ['mono', 'press'], carry: ['mono', 'hinge'] }
  const score = (x: Move): number => (x.p === m.p ? 10 : kin[m.p]?.includes(x.p) ? 5 : 0) + (x.m === m.m ? 2 : 0) + (!!x.load === !!m.load ? 1.5 : 0)
    + (x.u === m.u ? 0.5 : 0) - Math.min(2, Math.abs(Math.log((x.s * x.n[1]!) / (m.s * m.n[1]!)))) - (x.k === 'kneepush' && a.level !== 'beginner' ? 1 : 0)
  // The same level of hard: someone who has pull-ups gets rows, not a rest.
  return candidates(a, kit).filter(x => x.k !== k && !ids.has(x.id) && (!sch || x.sch)).map(x => ({ x, s: score(x) }))
    .sort((p, q) => q.s - p.s || (p.x.k < q.x.k ? -1 : 1)).map(y => y.x)
}
/** `to` in place of `from`, for about the same time under it. */
export function swapDose(d: Dose, to: Move, wod: Wod | null, level: number): Dose {
  if (wod?.mode === 'intervals' || wod?.scheme) return { k: to.k, n: d.n }
  const from = MOVE[d.k]!
  const sec = secOf(from, d.n, level)
  const n = to.u === 'sec' ? sec : sec / (to.s * PACE[level]!)
  const most = to.n[level]! * 1.4
  return { k: to.k, n: neat(to, Math.max(to.n[level]! * 0.4, Math.min(most, n))) }
}
/** One movement of a session's WOD changed by hand. */
export function swapMove(s: Session, i: number, to: string, setup: Setup): Session {
  const d = s.wod.moves[i]
  const m = MOVE[to]
  if (!d || !m) return s
  const level = lvl(setup.athlete.level)
  return { ...s, wod: { ...plain(s.wod), moves: s.wod.moves.map((x, j) => (j === i ? swapDose(x, m, s.wod, level) : x)) }, swaps: [...(s.swaps || []), { from: d.k, to }] }
}

/** Whether today's kit does the session's strength work. */
export const liftFits = (s: Session, a: Athlete, kit: Kit): boolean => !s.strength || !blocked(LIFT[s.strength.k]!, a, kit)

/**
 * The session with today's kit: whatever cannot be done is replaced by the nearest thing that can,
 * the clock, the order and everything else stay. Always worked out from the session as it was
 * written, so ticking a barbell back on gives the barbell back. `session.swaps` says what moved.
 */
export function adaptTo(s: Session, kit: Kit, setup: Setup): Session {
  const base = s.base ? { ...s.base } : bodyOf(s)
  const a = setup.athlete
  const level = lvl(a.level)
  const swaps: { from: string; to: string }[] = []
  const out: Session = { ...base, wod: { ...base.wod }, base, kit }
  if (base.strength && !liftFits(base as Session, a, kit)) {
    const was = LIFT[base.strength.k]!
    const to = pickLift(was.fam, a, kit)
    if (to) {
      swaps.push({ from: was.k, to: to.k })
      out.strength = strengthFor(to, { sets: base.strength.sets, reps: base.strength.reps, pct: base.strength.pct, rpe: base.strength.rpe }, level, !!base.deload, false, budgetOf(setup.minutes).a)
    } else delete out.strength
  }
  const stays = (k: string, skill: boolean) => !blocked(MOVE[k]!, a, kit, { skill })
  const liftId = out.strength ? LIFT[out.strength.k]!.id : null
  // The WOD goes first: it has more to lose. Each swap avoids what is already in the session.
  const moves = [...base.wod.moves]
  const keep = moves.filter(d => stays(d.k, true) && MOVE[d.k]!.id !== liftId).map(d => d.k)
  out.wod.moves = moves.map(d => {
    if (keep.includes(d.k)) return d
    const to = substitutes(d.k, a, kit, [...keep, ...swaps.map(x => x.to)], { sch: !!base.wod.scheme }).find(m => m.id !== liftId)
    if (!to) return null
    swaps.push({ from: d.k, to: to.k }); keep.push(to.k)
    return swapDose(d, to, base.wod, level)
  }).filter((d): d is Dose => !!d)
  // Another movement, or a bell it was not frozen with: today it is a WOD like any other.
  if (out.wod.bench && (out.wod.moves.length !== moves.length || out.wod.moves.some((d, i) => d.k !== moves[i]!.k || !hasBell(base.wod, i, kit)))) out.wod = plain(out.wod)
  if (base.skill) {
    const inWod = new Set(out.wod.moves.map(d => MOVE[d.k]!.id))
    const list: Dose[] = []
    for (const d of base.skill.moves) {
      const m = MOVE[d.k]!
      if (stays(d.k, false) && !inWod.has(m.id) && m.id !== liftId) { list.push(d); continue }
      const to = substitutes(d.k, a, kit, [...out.wod.moves.map(x => x.k), ...list.map(x => x.k), ...base.skill.moves.map(x => x.k)]).find(x => x.id !== liftId)
      if (to) { list.push(swapDose(d, to, null, level)); swaps.push({ from: d.k, to: to.k }) }
    }
    if (list.length) out.skill = { ...base.skill, moves: list }; else delete out.skill
  }
  const rim = around(out, { ...setup, kit }, mix(setup.seed, base.roll || 0, 99))
  out.warm = rim.warm; out.cool = rim.cool
  // Swaps made by hand on the written session are part of it already; these are the kit's.
  out.swaps = swaps
  return out
}

/** Back to the session as it was written. */
export const unadapt = (s: Session): Session => (s.base ? { ...s.base } : s)

/** The session as a light one: fewer sets, lighter, and about a third off the WOD. */
export function lighten(s: Session): Session {
  if (s.deload) return s
  const cut = (n: number) => Math.max(1, Math.round(n * 0.7))
  const wod: Wod = plain(s.wod)
  if (wod.mode === 'amrap') { wod.cap = Math.max(240, cut(wod.cap! / 60) * 60); wod.min = wod.cap / 60 }
  else if (wod.mode === 'emom') { wod.count = Math.max(wod.moves.length, cut(wod.count! / wod.moves.length) * wod.moves.length); wod.min = wod.count }
  else if (wod.scheme) { wod.scheme = wod.scheme.slice(1).length > 1 ? wod.scheme.slice(1) : wod.scheme; wod.rounds = wod.scheme.length; wod.moves = wod.moves.map(d => ({ k: d.k, n: wod.scheme![0]! })); wod.min = Math.max(1, cut(wod.min)) }
  else { const r = wod.rounds!; wod.rounds = Math.max(2, cut(r)); wod.min = Math.max(1, Math.ceil(wod.min * (wod.rounds / r))) }
  const out: Session = { ...s, wod, deload: true }
  if (s.strength) out.strength = { ...s.strength, sets: Math.min(3, s.strength.sets), pct: Math.min(60, s.strength.pct), rpe: 6, last: undefined }
  if (s.skill) out.skill = { ...s.skill, sets: Math.max(2, s.skill.sets - 2) }
  if (s.base) out.base = undefined
  return out
}
