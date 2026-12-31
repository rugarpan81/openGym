// The shapes behind openGym WOD (lib/wod/): what an athlete says about themselves, the kit they
// have, and the cycle the engine writes from both. Everything lives under one key of the profile,
// S.wod, so an app that does not know it keeps it untouched and nothing of openGym's own changes.
import type { ISODate, State } from '../../types/model.ts'

export type Goal = 'general' | 'strength' | 'endurance' | 'gymnastics'
export type Level = 'beginner' | 'scaled' | 'rx'
export type SkillStatus = 'ok' | 'learning' | 'no'
export type Zone = 'shoulder' | 'wrist' | 'back' | 'hip' | 'knee' | 'ankle'
export type KitKey = 'barbell' | 'rack' | 'bench' | 'dumbbell' | 'kettlebell' | 'pullup' | 'rings' | 'dips' | 'box'
  | 'jumprope' | 'climbrope' | 'wallball' | 'rower' | 'airbike' | 'skierg' | 'sandbag' | 'band' | 'wall' | 'run'
export type Skill = 'pullup' | 't2b' | 'du' | 'hspu' | 'dip' | 'ringdip' | 'mu' | 'ropeclimb' | 'pistol' | 'ohs' | 'clean' | 'snatch' | 'boxjump'
/** A lift a %1RM is read off. */
export type Lift = 'backsquat' | 'frontsquat' | 'deadlift' | 'press' | 'pushpress' | 'bench' | 'clean' | 'snatch'

/** What is there to train with. Weights are in `u`; an empty list with the kit ticked is "some, unknown". */
export interface Kit {
  items: KitKey[]
  u: 'kg' | 'lb'
  db?: number[]
  kb?: number[]
  /** The empty bar, and the most that can go on it (bar included). */
  bar?: number
  barMax?: number
}
export interface NamedKit { id: string; name: string; kit: Kit }

export interface Mark { w: number; u: 'kg' | 'lb'; d: ISODate }
export interface Athlete {
  level: Level
  skills: Partial<Record<Skill, SkillStatus>>
  /** Movements never programmed, by key (moves.ts). */
  avoid: string[]
  zones: Zone[]
  marks: Partial<Record<Lift, Mark>>
}
export interface Prefs {
  /** The strength of the day cannot be done with today's kit. */
  noLift: 'offer' | 'adapt' | 'ask'
  /** The most weeks in a row without a light one, 3 to 8. */
  maxHard: number
  /** Days without training before a softer return, 7 to 21, and how much softer, 10 to 30 %. */
  backDays: number
  backEase: number
  /** Ask what kit there is when a session starts. */
  askKit: boolean
  /** A benchmark in the first and the last week of a cycle (bench.ts). */
  tests: boolean
  /** How AMRAP, For Time and EMOM run: the result at the end (lib/box.js), or exercise by exercise. */
  clock: 'box' | 'station'
}

export type SessionType = 'strength' | 'gym' | 'oly' | 'engine' | 'mixed'
export type Domain = 'short' | 'medium' | 'long'
export type WodMode = 'amrap' | 'fortime' | 'emom' | 'intervals'
/** One movement with its amount: reps, metres or seconds, as the movement counts. */
export interface Dose { k: string; n: number }
export interface Strength { k: string; sets: number; reps: number; /** % of the 1RM */ pct: number; rpe: number; last?: boolean }
export interface SkillBlock { sk: Skill | null; sets: number; moves: Dose[] }
export interface Wod { mode: WodMode; dom: Domain; moves: Dose[]; min: number; rounds?: number; cap?: number; every?: number; count?: number; work?: number; rest?: number; scheme?: number[]; /** The benchmark this is (bench.ts), and the weights it is frozen at, one per movement (null: as any WOD). */ bench?: string; fix?: { u: 'kg' | 'lb'; w: (number | null)[] } }
export interface Session {
  type: SessionType
  warm: string[]
  strength?: Strength
  skill?: SkillBlock
  wod: Wod
  cool: string[]
  deload?: boolean
  /** How often "Change WOD" was used: the same count always gives the same WOD. */
  roll?: number
  /** The kit this session was adapted to, and what it was before. */
  kit?: Kit
  base?: Omit<Session, 'base' | 'kit'>
  swaps?: { from: string; to: string }[]
}
export interface Setup {
  goal: Goal
  weeks: number
  days: number
  minutes: number
  athlete: Athlete
  kit: Kit
  prefs: Prefs
  seed: number
}
/** `soft`: done in a softer week after a break, so being easy says nothing (adapt.ts). */
export type SlotState = { st: 'done' | 'skip' | 'miss'; d: ISODate; wid?: string | number; soft?: boolean }
/** "How did it go?": 1 easy, 2 right, 3 hard, 4 too much. */
export type Feel = 1 | 2 | 3 | 4
export interface LogRow { d: ISODate; w: number; s?: number; k: 'kit' | 'wod' | 'move' | 'ease' | 'deload' | 'skip' | 'miss' | 'replan' | 'order' | 'load' | 'vol' | 'light' | 'pause' | 'resume'; t?: string }
export interface Cycle {
  id: string
  /** The engine's rules this cycle was written with (RULES). */
  v: number
  goal: Goal
  weeks: number
  days: number
  minutes: number
  seed: number
  startedOn: ISODate
  /** The running week, 0-based, and the calendar week it is trained in. */
  w: number
  weekOf: ISODate
  since: number
  plan: Session[][]
  state: Record<string, SlotState>
  /** The order of the running week's sessions. */
  order: number[]
  /** A softer week after a break: percent taken off. */
  ease?: number
  /** After a long one, what the week after that one takes off. */
  easeNext?: number
  /** Paused by hand since this day: nothing on Home, nothing lost. */
  paused?: ISODate
  /** What was answered to the app's proposals, by proposal (adapt.ts Ask id). */
  answers?: Record<string, 'yes' | 'no'>
  log: LogRow[]
  saved: unknown
  endedOn?: ISODate
}
export interface PastCycle { id: string; goal: Goal; weeks: number; days: number; startedOn: ISODate; endedOn: ISODate; done: number; total: number
  /** Sessions that came up and weeks that were run, fewer than planned in a cycle ended early. */
  due?: number; ran?: number; minutes?: number }
/** The gym plan inside a mixed week: its sessions in order, the next one as of `since`, and the programme's week then. */
export interface MixGym { list: string[][]; at: number; since: number; week: number; key: string | null }
/** A mixed week (mixed.ts): the usual box weekdays, single days changed, the plans it runs and what was there before. */
export interface Mix { box: number[]; days: Record<string, 'box' | 'free'>; cycle: boolean; gym: MixGym | null; saved: unknown }
/** A session made for one day away, and how many were written that day. */
export interface AwaySession { d: ISODate; minutes: number; kit: Kit; roll: number; session: Session }
/** Days away from the box (away.ts): the first one, the first one back (null: not known), and why. */
export interface Trip {
  from: ISODate
  back: ISODate | null
  why: string | null
  /** It has begun, and what it paused. */
  on?: boolean
  cycle?: boolean
  programme?: boolean
  now?: AwaySession
  /** The last sessions trained, for the next one to be another, and how many there were. */
  past?: Session[]
  n?: number
}
export interface WodState {
  kit: Kit
  kits: NamedKit[]
  prefs: Prefs
  athlete: Athlete
  last?: { goal: Goal; weeks: number; days: number; minutes: number }
  cycle: Cycle | null
  mix: Mix | null
  away: Trip | null
  /** The last trip, for the advice on the return. */
  back: Trip | null
  past: PastCycle[]
  /** How each session went, by workout id. */
  feels: Record<string, Feel>
  /** Which benchmark a cycle's workout was, by workout id. */
  tests: Record<string, string>
  /** Each benchmark as it was last done, to be done the same again. */
  bench: Record<string, Wod>
}
export type WodDoc = State & { wod?: Partial<WodState> | null; body?: string; lang?: string }
