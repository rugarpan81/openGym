// What was done of a box's session (read.ts), turned into a workout of the history.
//
// NOTHING IS MADE UP. Only sets whose reps are known are logged: a "max" nobody counted, an AMRAP
// without its rounds stays in the text, which is kept whole on the workout
// (`w.box`) with the results. The text lives there and not in S.wod because S.wod is merged between
// devices as a single value, and a workout is merged on its own.
//
// Weights on a board are kilos. What the athlete types is in the profile's unit.
import { EXIDX } from '../exercises.ts'
import { importId } from '../import-csv.js'
import { withMeaning } from '../dumbbells.ts'
import { workoutVolume } from '../history.ts'
import { syncSideAggregate } from '../workout-model.ts'
import { buildCompletedWorkout } from '../finish-workout.ts'
import { backfillStart } from '../backfill.js'
import { todayISO } from '../format.ts'
import { matchName } from './names.ts'
import { lineKey, readBoxText } from './read.ts'
import type { BoxText, Clock, Move, Opt, Part, PartKind } from './read.ts'
import type { Run } from './clock.ts'
import type { BuiltWorkout, LogProfile } from '../log-workout.ts'
import type { SetRow, Workout } from '../../types/model.ts'

/** What was changed on a line: which option, another exercise, the kilos or reps (one figure or one a set), or not done. */
export interface Edit { opt?: number; id?: string; kg?: string; reps?: string; off?: boolean }
export interface Score { rounds?: number | null; extra?: number | null }
export interface Result {
  /** For time: finished under the cap. */
  done?: boolean
  sec?: number | null
  /** Rounds and reps: one per AMRAP, or one of a for time that was cut off. */
  scores?: Score[]
  /** Sets or rounds done, when they are not the ones the text says. */
  rounds?: number | null
  note?: string
}
export interface Draft { text: string; which: 0 | 1; edits: Record<string, Edit>; res: Record<number, Result>; d?: string; min?: number; /** The clock that is running, and of which part. It never goes to the history. */ run?: { p: number; run: Run } }
export const emptyDraft = (which: 0 | 1 = 0): Draft => ({ text: '', which, edits: {}, res: {} })

/** A line of the board as it was done: its block, the option taken and the exercise behind it. */
export interface BoxLine { b: number; opt: Opt; id: string | null; off?: true; /** Before or after the rounds: "Cash in". */ lead?: string }
export interface BoxResult { kind: PartKind; title: string; clock: Clock; blocks: string[]; res: Result; lines?: BoxLine[] }
/** Kept on the workout: the text as it was pasted, the results, and the choices to offer next time. */
export interface BoxRecord { text: string; which: 0 | 1; parts: BoxResult[]; picks: Record<string, { o?: string; id?: string }> }
type BoxWorkout = Workout & { box?: BoxRecord }

const LB = 2.2046226
const round1 = (n: number): number => Math.round(n * 10) / 10
/** "60 65 70", "62,5" or "60,65,70": the figures in it. */
export function figures(s: string | undefined, most = 2000): number[] {
  const x = String(s || '').trim()
  if (!x) return []
  const listed = (x.match(/\d,\d/g) || []).length > 1 && !/\s/.test(x)
  return x.replace(listed ? /,/g : /,(?=\s|$)/g, ' ').replace(/,/g, '.').split(/[^\d.]+/).map(Number).filter(n => Number.isFinite(n) && n >= 0 && n <= most)
}
const wholes = (s: string | undefined, most: number): number[] => figures(s, most).map(Math.round).filter(n => n >= 1 && n <= most)

/** The choices made the last times: the newest one of each line, and which figure of "60/40" is theirs. */
export function recall(S: LogProfile): { which: 0 | 1; picks: BoxRecord['picks'] } {
  const boxes = (S.workouts || []).map(w => (w as BoxWorkout)?.box).filter((b): b is BoxRecord => !!b && typeof b === 'object')
  const picks: BoxRecord['picks'] = {}
  for (const b of boxes.slice(-80)) Object.assign(picks, b.picks)
  return { which: boxes.at(-1)?.which === 1 ? 1 : 0, picks }
}

export interface Line {
  key: string
  move: Move
  opt: Opt
  at: number
  id: string | null
  /** The catalogue's closest, not the movement itself. */
  near: boolean
  others: string[]
  kg: number[]
  /** Reps a round; empty when nobody said. */
  reps: number[]
  /** What the board asks of the two of them, when `reps` is a share of it. */
  both?: number[]
  /** One of the two halves of a line done with both options. */
  split?: 0 | 1
  /** The reps were typed, and are all there were. */
  typed: boolean
  off: boolean
  /** There is an exercise behind it, so it can go to the history. */
  counts: boolean
  /** Every row this line leaves in the history. */
  rows: SetRow[]
}

const keyOf = (p: number, b: number, m: number, move: Move): string => `${p}.${b}.${m}.${lineKey(move)}`

/** The lines of a part with today's choices on them, and the sets they come to. */
export function linesOf(S: LogProfile, part: Part, p: number, draft: Draft, mem = recall(S)): Line[][] {
  const blocks = part.blocks.map((block, b) => {
    let lead: Line | null = null
    return block.moves.flatMap((move, m): Line[] => {
      const key = keyOf(p, b, m, move)
      return move.split ? [line(move, key, 0), line(move, key + '~', 1)] : [line(move, key)]
    })
    function line(move: Move, key: string, split?: 0 | 1): Line {
      const e = draft.edits[key] || {}
      const past = split == null ? mem.picks[lineKey(move)] : undefined
      const wanted = past?.o ? move.opts.findIndex(o => o.name.toLowerCase() === past.o) : -1
      const at = split ?? (e.opt != null && move.opts[e.opt] ? e.opt : Math.max(0, wanted))
      const whole = move.opts[at]!
      const opt = split == null ? whole : { ...whole, n: whole.n!.map(x => (split ? x - half(x) : half(x))) as [number, number] }
      const hit = matchName(opt.name, opt.w ? Math.max(...opt.w) : 0)
      // An exercise picked by hand last time holds for the option it was picked for.
      const kept = e.opt == null || at === wanted || !past?.o ? past?.id : undefined
      const known = (x: string | undefined): x is string => !!x && (Object.hasOwn(EXIDX, x) || (S.customEx || []).some(c => c?.id === x))
      const own = known(e.id) ? e.id : known(kept) ? kept : null
      const id = own || hit.id
      const said = opt.w ? round1(opt.w[draft.which] * (S.unit === 'lb' ? LB : 1)) : 0
      const typedKg = figures(e.kg)
      let kg = typedKg.length ? typedKg : said > 0 ? [said] : []
      // A complex is done with one bar: its first weight is the others' too.
      if (!kg.length && move.plus && lead?.kg.length && id && lead.id && gearOf(id) === gearOf(lead.id)) kg = lead.kg
      const typedReps = wholes(e.reps, opt.unit === 'm' ? 100000 : 1000)
      const n = opt.range ? opt.range[0] : opt.n?.[draft.which]
      const asked = opt.seq ? opt.seq : n && !opt.max ? [Math.round(n)] : []
      // A cash-out the time ran out before: nothing of it is done unless they say how much.
      const missed = !!move.last && part.clock.mode === 'fortime' && draft.res[p]?.done === false
      const line: Line = {
        key, move, opt, at, id, near: !own && !!hit.near, others: own || hit.id ? [] : hit.others || [], kg,
        reps: typedReps.length ? typedReps : missed ? [] : move.half ? asked.map(half) : asked, ...(move.half ? { both: asked } : {}), ...(split == null ? {} : { split }), typed: typedReps.length > 0,
        off: !!e.off, counts: !!id, rows: [],
      }
      if (!move.plus) lead = line
      return line
    }
  })
  if (part.kind !== 'warm' && part.kind !== 'cool') fill(part, blocks, draft.res[p] || {})
  return blocks
}

/** Their share of what two do in turns: 16 of 31, and the next one put right by hand. */
const half = (n: number): number => Math.round(n / 2)

const row = (l: Line, n: number, i: number): SetRow => {
  const w = l.kg.length ? l.kg[Math.min(i, l.kg.length - 1)]! : 0
  return l.opt.unit === 'sec' ? { sec: n, w, done: true } : l.opt.unit === 'm' ? { m: n, w, done: true } : l.opt.unit === 'cal' ? { cal: n, done: true } : { w, r: n, done: true }
}
/** AMRAPs in the part: the blocks in turn, as many times as it says. */
export const scoresIn = (part: Part): number => (part.clock.mode === 'amrap' ? part.clock.sets * Math.max(1, part.blocks.length) : 1)
/** How much of it was done is not known: a "max", or a line with no figure that no 21-15-9 or clock gives one. */
export const unsaid = (c: Clock, l: Line): boolean => !l.reps.length && !l.rows.length && (!!l.opt.max || !(c.mode === 'fortime' && (c.scheme || c.ladder)))
export const hasMax = (block: Line[]): boolean => block.some(l => l.opt.max)
/** How many rounds a "for time" has: rounds, the steps of 21-15-9, or the days of a ladder. */
export const roundsOf = (c: Clock): number => (c.mode === 'fortime' ? c.ladder || c.scheme?.length || c.rounds : 'rounds' in c ? c.rounds : 1)

function fill(part: Part, blocks: Line[][], res: Result): void {
  const c = part.clock
  const put = (l: Line, n: number): void => {
    // "4 x 400 m" are four runs; "16 x 7,5 m", one shuttle of 120.
    const each = l.opt.unit === 'm' && !l.typed && (l.opt.each || 0) >= 100 ? l.opt.each! : n
    for (let left = n; left > 0; left -= each) l.rows.push(row(l, Math.min(each, left), l.rows.length))
  }
  // Reps typed one by one are the sets there were; one figure is every round's.
  const each = (l: Line, asked: number): void => {
    // More weights than sets: a set for each ("to find 3RM": 80 90 100).
    const rounds = Math.min(100, res.rounds ?? (part.kind === 'strength' ? Math.max(asked, l.kg.length) : asked))
    if (l.move.once) { if (rounds > 0) l.reps.slice(0, 1).forEach(n => put(l, n)) }
    else if (l.typed && (l.reps.length > 1 || l.opt.max)) l.reps.forEach(n => put(l, n))
    else if (l.opt.seq && !l.typed) l.reps.slice(0, res.rounds ?? undefined).forEach(n => put(l, n))
    else if (l.reps.length) for (let r = 0; r < rounds; r++) put(l, l.reps[0]!)
  }
  // A cash-out is in no round: it goes after the last one.
  const after = (l: Line): boolean => c.mode === 'fortime' && !c.ladder && !!l.move.last
  /** What a round asks of every line, in order: of them, and of both when they share it. */
  const round = (block: Line[], r: number): [Line, number, number][] => {
    const of = (l: Line, n: number, both?: number): [Line, number, number] => [l, n, both || n]
    if (c.mode === 'fortime' && c.ladder) return block.slice(0, r + 1).reverse().map(l => of(l, l.reps[0] || 0, l.both?.[0]))
    const step = c.mode === 'fortime' ? c.scheme?.[r] : undefined
    return block.filter(l => !after(l)).map(l => {
      if (l.move.once && r > 0) return of(l, 0)
      const at = (list: number[]): number => l.typed || l.opt.seq ? list[Math.min(r, list.length - 1)] || 0 : l.opt.n || l.opt.range || !step ? list[0] || 0 : l.opt.max ? 0 : step
      const both = l.both && at(l.both)
      return of(l, both && !l.typed ? half(both) : at(l.reps), both)
    })
  }
  const scored = (block: Line[], s: Score | undefined, most: number): void => {
    const rounds = Math.max(0, Math.min(most, Math.floor(s?.rounds || 0)))
    let extra = Math.max(0, Math.floor(s?.extra || 0))
    for (let r = 0; r < rounds; r++) for (const [l, n] of round(block, r)) put(l, n)
    // Left-over reps go down the list. Metres are not reps, but those before a rep that was done were run.
    let way: [Line, number][] = []
    for (const [l, n, both] of rounds < most ? round(block, rounds) : []) {
      if (l.opt.unit === 'm') way.push([l, n])
      if (l.off || l.opt.unit === 'sec' || l.opt.unit === 'm') continue
      const did = Math.min(extra, both)
      if (did > 0) { way.forEach(([x, m]) => put(x, m)); way = [] }
      // The score is the pair's, and the history is theirs.
      put(l, both === n ? did : Math.round(did * n / both))
      extra -= did
      if (extra <= 0) break
    }
  }
  if (c.mode === 'amrap') {
    blocks.forEach((block, b) => {
      if (hasMax(block)) return block.forEach(l => each(l, c.sets))
      for (let s = 0; s < c.sets; s++) scored(block, res.scores?.[s * blocks.length + b], 200)
    })
  } else if (c.mode === 'fortime') {
    const all = roundsOf(c)
    // The screen has "Finished" on until they say the time ran out.
    const finished = res.done !== false
    blocks.forEach((block, b) => { if (finished) scored(block, { rounds: all }, all); else scored(block, res.scores?.[b], all)
      for (const l of block) if (after(l) && (finished || (l.typed && (res.scores?.[b]?.rounds || 0) >= all))) l.reps.forEach(n => put(l, n)) })
    // On a board that does not say the rounds, a "21-15-9" still says all of its own.
    for (const l of blocks.flat()) if ((l.opt.max && l.typed) || (part.mixed && finished && l.opt.seq)) { l.rows = []; each(l, 1) }
  } else blocks.forEach(block => block.forEach(l => each(l, roundsOf(c))))
  // Alone in "40″ on, 20″ off" with no figure: the seconds of work are the clock's.
  if (c.mode === 'onoff') for (const [l, next] of blocks) if (l && !next && !l.reps.length && !l.opt.max) for (let r = 0; r < Math.min(100, res.rounds ?? c.rounds); r++) l.rows.push({ sec: c.on, w: l.kg[0] || 0, done: true })
  // Not done, or nothing the history can hold. Fifty sets is what an exercise takes there.
  for (const l of blocks.flat()) {
    if (l.off || !l.counts) l.rows = []
    while (l.rows.length > 50) l.rows = l.rows.flatMap((x, i, a) => {
      const k = x.m ? 'm' : x.sec ? 'sec' : x.cal ? 'cal' : 'r'
      return i % 2 ? [] : [a[i + 1] && a[i + 1]!.w === x.w ? { ...x, [k]: (x[k] || 0) + (a[i + 1]![k] || 0) } : x]
    })
  }
}

/** A skipping rope has no kilos to say. */
// The catalogue has two words for the same bar.
const gearOf = (id: string): string | undefined => EXIDX[id]?.eq?.replace('olympic ', '')
const noKilos = (l: Line): boolean => !!l.id && !l.kg.length && EXIDX[l.id]?.eq === 'rope'

/** The session's name in the history: the WOD's own, or null for "Box WOD". */
export const nameOf = (day: BoxText): string | null => day.parts.find(p => p.kind === 'wod' && p.title)?.title.slice(0, 80) || null

// shortcut: only the exercise that is always one dumbbell; the others when the text says how many hands ("2 DB Snatch" is the one arm snatch too).
const BY_SIDE = 'wod-one-db-hang-cj'
/** Half the reps with each hand; the odd one goes to the left, then to the right. */
const bySide = (rows: SetRow[]): SetRow[] => rows.map((x, i) => {
  const r = x.r || 0, more = Math.ceil(r / 2), side = (n: number) => ({ w: x.w || 0, r: n, done: true })
  return syncSideAggregate({ ...x, sides: { L: side(i % 2 ? r - more : more), R: side(i % 2 ? more : r - more) } })
})

export interface BoxSave { name: string; d: string; min: number; now?: number }
export function buildBoxWorkout(S: LogProfile, draft: Draft, { name, d, min, now = Date.now() }: BoxSave): BuiltWorkout {
  const day = readBoxText(draft.text)
  const mem = recall(S)
  const picks: BoxRecord['picks'] = {}
  const entries: { id: string; sets: SetRow[]; target: object; noProg?: true }[] = []
  const parts: BoxResult[] = day.parts.map((part, p) => {
    const blocks = linesOf(S, part, p, draft, mem)
    const lines = blocks.flat()
    for (const l of lines) {
      const e = draft.edits[l.key]
      if (l.split == null && e && (e.opt != null || e.id)) picks[lineKey(l.move)] = { ...(l.move.opts.length > 1 ? { o: l.opt.name.toLowerCase() } : {}), ...(e.id && e.id === l.id ? { id: e.id } : {}) }
    }
    // A movement that comes back in the same part (a chipper going down again) is one exercise.
    const mine = new Map<string, (typeof entries)[number]>()
    for (const l of lines) {
      if (!l.id || !l.rows.length) continue
      const one = l.rows[0]!, mode = one.sec ? 'time' : one.m ? 'distance' : one.cal ? 'cardio' : 'reps'
      const had = mine.get(l.id + mode)
      if (had) { had.sets.push(...l.rows); continue }
      // Only strength work moves the next session's targets; a WOD is done tired and light.
      const entry = { id: l.id, sets: [...l.rows], target: { ...withMeaning(S, { id: l.id, mode }, l.id), ...(noKilos(l) ? { bodyweight: true } : {}) }, ...(part.kind === 'strength' ? {} : { noProg: true as const }) }
      mine.set(l.id + mode, entry)
      entries.push(entry)
    }
    for (const e of mine.values()) if (e.id === BY_SIDE && e.sets[0]!.r) { e.sets = bySide(e.sets); e.target = { ...e.target, side: true } }
    return { kind: part.kind, title: part.title, clock: part.clock, blocks: part.blocks.map(b => b.label), res: draft.res[p] || {}, lines: blocks.flatMap((block, b) => block.map(l => ({ b, opt: l.opt, id: l.id, ...(l.off ? { off: true as const } : {}), ...(l.move.lead ? { lead: l.move.lead } : {}) }))) }
  })
  const today = todayISO()
  const past = d < today
  const long = Math.max(1, Math.round(min)) * 60000
  const start = past ? backfillStart(d) : Math.max(new Date(d + 'T00:00:00').getTime(), now - long)
  const end = past ? start + long : now
  const id = importId('bx', JSON.stringify([d, draft.text, draft.which, draft.edits, draft.res, min]))
  const workout = buildCompletedWorkout({ id, d, start, name, bw: null, routineIds: [], entries } as unknown as Parameters<typeof buildCompletedWorkout>[0], { end, prs: [] }) as BoxWorkout
  workout.vol = workoutVolume(workout)
  workout.box = { text: draft.text.trim(), which: draft.which, parts, picks }
  return { workout, past, customEx: [], resolved: [] }
}

/* ---------- the session noted before training, until it is saved ---------- */

const KEY = 'gym_box_draft'
/** On this device only: it is a sheet of paper, and becomes data when it is saved. */
export function loadDraft(): Draft | null {
  try {
    const x = JSON.parse(localStorage.getItem(KEY) || 'null')
    return x && typeof x.text === 'string' && x.text.trim() ? { ...emptyDraft(x.which === 1 ? 1 : 0), ...x, edits: x.edits && typeof x.edits === 'object' ? x.edits : {}, res: x.res && typeof x.res === 'object' ? x.res : {} } : null
  } catch { return null }
}
export function keepDraft(d: Draft | null): void {
  try { if (d && d.text.trim()) localStorage.setItem(KEY, JSON.stringify(d)); else localStorage.removeItem(KEY) } catch { /* the page still has it */ }
}
