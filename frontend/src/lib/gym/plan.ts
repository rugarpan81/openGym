// The gym wizard's rules (views/Gym.jsx): eight weeks of traditional training from a few answers.
// Offline, no AI, and deterministic: the same answers and the same seed give the same plan.
//
// THE RESULT IS openGym'S OWN. The sessions become ordinary routines you can edit, and the eight
// weeks an ordinary programme (lib/programmes.js): it puts the routines on their weekdays, keeps the
// plan you had and gives it back at the end, and marks the light weeks. The weights follow openGym's
// double progression, from what you log. Nothing here runs again once a plan has started.
//
// HOW A PLAN IS WRITTEN. The days pick the split, the split names the jobs of each session in order
// of importance, the minutes cut that list from the end, and pool.ts fills each job with the best
// exercise the kit, the level and the sore spots allow, a different one each time a job comes back.
import type { State, Routine, RoutineSlot } from '../../types/model.ts'
import type { Zone } from '../wod/types.ts'
import { wodOf, pauseCycle } from '../wod/cycle.ts'
import { mix } from '../wod/engine.ts'
import { saveProgramme, startProgramme, programmeStatus } from '../programmes.js'
import { isoOf, todayISO, uid, weekKey, weekStartOf } from '../format.ts'
import { POOL, GYM, GYM_KIT, INSTEAD } from './pool.ts'
import type { GymEx, GymKit, Slot } from './pool.ts'

export type GymGoal = 'muscle' | 'strength' | 'fatloss' | 'general'
export type GymLevel = 'new' | 'returning' | 'regular'
export type Focus = 'chest' | 'back' | 'shoulders' | 'arms' | 'glutes' | 'legs'
export type Place = 'gym' | 'dumbbells' | 'none' | 'own'
export const GOALS: GymGoal[] = ['muscle', 'strength', 'fatloss', 'general']
export const LEVELS: GymLevel[] = ['new', 'returning', 'regular']
export const MINUTES = [30, 45, 60, 75]
export const ZONES: Zone[] = ['shoulder', 'wrist', 'back', 'hip', 'knee', 'ankle']
export const FOCUSES: Focus[] = ['chest', 'back', 'shoulders', 'arms', 'glutes', 'legs']
export const PLACES: Place[] = ['gym', 'dumbbells', 'none', 'own']
export const WEEKS = 8
export const SRC = 'gym'
export const RULES = 1

/** What the wizard asks. `days` are weekdays as Date#getDay, 0 to 6. */
export interface GymAsk { goal: GymGoal; level: GymLevel; days: number[]; minutes: number; place: Place; kit: GymKit[]; zones: Zone[]; focus: Focus | null }
export interface Item { id: string; slot: Slot; sets: number; reps?: number; repsMin?: number; sec?: number; rest: number; main?: boolean }
export type SessionKey = 'fullA' | 'fullB' | 'fullC' | 'upperA' | 'upperB' | 'lowerA' | 'lowerB' | 'pushA' | 'pushB' | 'pullA' | 'pullB' | 'legsA' | 'legsB'
export interface GymSession { key: SessionKey; day: number; items: Item[]; min: number }
export interface GymDraft { v: number; ask: GymAsk; seed: number; sessions: GymSession[] }
export type GymDoc = State & { gym?: { asked?: boolean; last?: GymAsk }; programme?: unknown; programmes?: unknown }

const SPLIT: Record<number, SessionKey[]> = {
  2: ['fullA', 'fullB'], 3: ['fullA', 'fullB', 'fullC'], 4: ['upperA', 'lowerA', 'upperB', 'lowerB'],
  5: ['upperA', 'lowerA', 'pushA', 'pullA', 'legsB'], 6: ['pushA', 'pullA', 'legsA', 'pushB', 'pullB', 'legsB'],
}
const FULL: SessionKey[] = ['fullA', 'fullB', 'fullC']
/** The jobs of each session, the ones that matter most first. */
const JOBS: Record<SessionKey, Slot[]> = {
  fullA: ['quad', 'push', 'row', 'glute', 'core', 'side', 'bi', 'calf', 'tri'],
  fullB: ['hinge', 'press', 'pull', 'lunge', 'core', 'incline', 'tri', 'rear', 'calf'],
  fullC: ['lunge', 'incline', 'row', 'ham', 'core', 'side', 'bi', 'tri', 'calf'],
  upperA: ['push', 'row', 'press', 'pull', 'side', 'tri', 'bi', 'rear'],
  upperB: ['pull', 'incline', 'row', 'side', 'fly', 'bi', 'tri', 'rear'],
  lowerA: ['quad', 'hinge', 'ham', 'lunge', 'calf', 'core', 'glute'],
  lowerB: ['hinge', 'quad', 'glute', 'ext', 'core', 'calf', 'ham'],
  pushA: ['push', 'press', 'incline', 'side', 'tri', 'fly', 'core'],
  pushB: ['press', 'incline', 'push', 'side', 'tri', 'fly', 'core'],
  pullA: ['pull', 'row', 'rear', 'bi', 'core', 'row', 'bi'],
  pullB: ['row', 'pull', 'rear', 'bi', 'core', 'pull', 'bi'],
  legsA: ['quad', 'hinge', 'ham', 'lunge', 'calf', 'core', 'glute'],
  legsB: ['hinge', 'quad', 'glute', 'ext', 'calf', 'core', 'lunge'],
}
const FOCUS: Record<Focus, Slot[]> = { chest: ['push', 'incline', 'fly'], back: ['row', 'pull'], shoulders: ['press', 'side', 'rear'], arms: ['bi', 'tri'], glutes: ['glute', 'hinge'], legs: ['quad', 'lunge', 'ext', 'ham'] }

/** Weekdays that leave the most rest between sessions, for a number of days. */
export const daysFor = (n: number): number[] => ({ 2: [1, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 5, 6], 6: [1, 2, 3, 4, 5, 6] }[n] || [1, 3, 5]).slice()
export const DEFAULT_ASK: GymAsk = { goal: 'muscle', level: 'new', days: daysFor(3), minutes: 60, place: 'gym', kit: [], zones: [], focus: null }
/** What there is to train with, from where. */
export const kitOf = (a: Pick<GymAsk, 'place' | 'kit'>): GymKit[] => (a.place === 'gym' ? GYM_KIT : a.place === 'dumbbells' ? ['dumbbell'] : a.place === 'none' ? [] : a.kit)

const oneOf = <T>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? v as T : d)
const some = <T>(v: unknown, list: readonly T[]): T[] => (Array.isArray(v) ? list.filter(k => v.includes(k)) : [])
/** Answers read whole: whatever is missing or malformed at its default. */
export function askOf(v: unknown): GymAsk {
  const a = (v && typeof v === 'object' ? v : {}) as Partial<GymAsk>
  const days = Array.isArray(a.days) ? [1, 2, 3, 4, 5, 6, 0].filter(d => a.days!.includes(d)) : []
  return {
    goal: oneOf(a.goal, GOALS, DEFAULT_ASK.goal), level: oneOf(a.level, LEVELS, DEFAULT_ASK.level),
    days: days.length >= 2 && days.length <= 6 ? days : daysFor(3), minutes: oneOf(a.minutes, MINUTES, 60),
    place: oneOf(a.place, PLACES, 'gym'), kit: some(a.kit, GYM_KIT), zones: some(a.zones, ZONES), focus: oneOf<Focus | null>(a.focus, FOCUSES, null),
  }
}

/* ---------- which exercise ---------- */

const LV: Record<GymLevel, number> = { new: 0, returning: 1, regular: 2 }
/** Whether `e` can be in a plan for `a`. `lift`: also what asks for a little experience, never what asks for a lot. */
export function allowed(e: GymEx, a: GymAsk, lift = false): boolean {
  const kit = kitOf(a)
  return e.need.every(k => kit.includes(k)) && !e.z.some(z => a.zones.includes(z)) && (e.lv <= LV[a.level] || (lift && e.lv === 1))
}
/** The exercises for a job: its own, or without any those a beginner can learn. */
const inSlot = (slot: Slot, a: GymAsk): GymEx[] => {
  const own = POOL.filter(e => e.slot === slot && allowed(e, a))
  return own.length ? own : POOL.filter(e => e.slot === slot && allowed(e, a, true))
}
const jitter = (seed: number, id: string): number => (mix(seed, Number(id)) % 1000) / 1000
function score(e: GymEx, a: GymAsk, used: Map<string, number>, seed: number): number {
  let s = e.w * 2
  if (a.goal === 'strength' && e.need.includes('barbell')) s += 3
  if (a.level === 'new' && e.need.includes('machine')) s += 2
  // With something to load it with, body weight is the last choice: it cannot grow with you.
  if (e.bw && kitOf(a).length && e.slot !== 'core' && e.lv < 2) s -= 3
  // Bands are for where there is nothing better: next to a cable or a dumbbell they are not.
  if (e.need.includes('band') && kitOf(a).some(k => k === 'dumbbell' || k === 'cable' || k === 'machine')) s -= 3
  return s - (used.get(e.id) || 0) * 3 + (seed ? jitter(seed, e.id) * 4 : 0)
}
/** `plan`: the session's jobs. What stands in for one is, when it can be, a job the session does not have. */
function choose(slot: Slot, plan: Slot[], a: GymAsk, taken: Set<string>, used: Map<string, number>, seed: number): { e: GymEx; slot: Slot } | null {
  const near = INSTEAD[slot]
  for (const k of [slot, ...near.filter(j => !plan.includes(j)), ...near.filter(j => plan.includes(j))]) {
    const list = inSlot(k, a).filter(e => !taken.has(e.id))
    if (!list.length) continue
    return { slot: k, e: list.reduce((b, e) => (score(e, a, used, seed) > score(b, a, used, seed) ? e : b)) }
  }
  return null
}

/* ---------- how much of it ---------- */

type Dose = [sets: number, from: number, to: number, rest: number]
/** Sets, reps and rest for the main lifts, the other big ones and the small ones. */
const DOSE: Record<GymGoal, [Dose, Dose, Dose]> = {
  muscle: [[4, 6, 10, 120], [3, 8, 12, 90], [3, 10, 15, 60]],
  strength: [[4, 4, 6, 180], [3, 6, 8, 120], [2, 8, 12, 75]],
  fatloss: [[3, 6, 10, 90], [3, 8, 12, 75], [2, 12, 15, 45]],
  general: [[3, 8, 12, 90], [3, 10, 12, 75], [2, 12, 15, 60]],
}
/** A short session rests less, or it would be two exercises and a clock. */
const restFor = (sec: number, minutes: number): number => Math.max(45, Math.round((sec * (minutes <= 30 ? 0.65 : minutes <= 45 ? 0.85 : 1)) / 15) * 15)
export function doseOf(e: GymEx, slot: Slot, a: GymAsk, main: boolean, more = false): Item {
  const [n, lo, hi, rest] = DOSE[a.goal][main ? 0 : e.big ? 1 : 2]
  // Learning a lift takes practice, not a heavy five: a beginner starts at eights, and with a set less.
  const isNew = a.level === 'new'
  const sets = Math.max(2, Math.min(4, isNew ? n - 1 : n)) + (more && !isNew ? 1 : 0)
  if (e.hold) return { id: e.id, slot, sets: 3, sec: isNew ? 20 : 30, rest: 45 }
  let [from, to] = isNew && lo < 8 ? [8, 10] : [lo, hi]
  // Nothing to add but reps: a wider range, or it would be over in a week.
  if (e.bw) [from, to] = e.lv === 2 ? [4, 10] : [8, 20]
  if (e.slot === 'core' || e.slot === 'calf') [from, to] = [10, 15]
  const k = e.side ? 2 : 1
  return { id: e.id, slot, sets, reps: to * k, repsMin: from * k, rest: e.slot === 'core' ? 45 : restFor(rest, a.minutes), ...(main ? { main } : {}) }
}
/** Minutes for getting to it, and for the first sets of the day. */
const WARM_UP = 5
/** Seconds an exercise takes, its rests and walking over to it included. */
export function secondsOf(x: Item): number {
  const e = GYM[x.id]
  const work = x.sec ? x.sec * (e?.side ? 2 : 1) : (x.reps || 10) * 3.5
  return x.sets * (work + x.rest) + 60 + (x.main ? 90 : 0)
}
export const minutesOf = (items: Item[]): number => Math.round(WARM_UP + items.reduce((n, x) => n + secondsOf(x), 0) / 60)
const MOST: Record<number, number> = { 30: 5, 45: 7, 60: 8, 75: 9 }

/** A session's jobs with the focus's own moved up, right behind the two main lifts. */
function jobsOf(key: SessionKey, focus: Focus | null): Slot[] {
  const jobs = JOBS[key]
  if (!focus) return jobs
  const mine = jobs.slice(2).filter(j => FOCUS[focus].includes(j))
  return [...jobs.slice(0, 2), ...mine, ...jobs.slice(2).filter(j => !mine.includes(j))]
}
function writeSession(key: SessionKey, day: number, a: GymAsk, used: Map<string, number>, seed: number, lean = false): GymSession {
  const items: Item[] = []
  const taken = new Set<string>()
  const jobs = new Map<Slot, number>()
  const plan = jobsOf(key, a.focus)
  for (const job of plan) {
    if (items.length >= MOST[a.minutes]!) break
    const hit = choose(job, plan, a, taken, used, seed)
    if (!hit) continue
    // Stand-ins do not pile up: two of a kind is enough of a sore day's other half.
    if (hit.slot !== job && (jobs.get(hit.slot) || 0) >= 2) continue
    const main = items.length < 2 && !!hit.e.big
    let it = doseOf(hit.e, hit.slot, a, main, !!a.focus && FOCUS[a.focus].includes(hit.slot))
    if (lean) it = { ...it, sets: 2 }
    if (minutesOf([...items, it]) > a.minutes) {
      // Short of time: a set less before leaving it out, and a smaller job may still fit.
      it = { ...it, sets: 2 }
      if (minutesOf([...items, it]) > a.minutes) continue
    }
    items.push(it)
    taken.add(it.id)
    jobs.set(hit.slot, (jobs.get(hit.slot) || 0) + 1)
  }
  // Half an hour of long exercises: two sets of each leave room for a third one.
  if (items.length < 3 && !lean) return writeSession(key, day, a, used, seed, true)
  for (const it of items) used.set(it.id, (used.get(it.id) || 0) + 1)
  return { key, day, items, min: minutesOf(items) }
}

/** A plan for these answers, or null when they leave too little to train. Seed 0 is the first choice; any other, another one. */
export function draftPlan(ask: GymAsk, seed = 0): GymDraft | null {
  const a = askOf(ask)
  const write = (split: SessionKey[]): GymSession[] => { const used = new Map<string, number>(); return split.map((key, i) => writeSession(key, a.days[i]!, a, used, seed)) }
  const enough = (list: GymSession[]): boolean => list.every(s => s.items.length >= 3)
  let sessions = write(SPLIT[a.days.length]!)
  // Little kit or a sore spot can leave a leg day with nothing in it: the whole body every day then.
  if (!enough(sessions)) sessions = write(a.days.map((_, i) => FULL[i % 3]!))
  return enough(sessions) ? { v: RULES, ask: a, seed, sessions } : null
}

/* ---------- changing it before it starts ---------- */

/** What could take the place of exercise `i`: the same job first, then the nearest ones. */
export function optionsFor(d: GymDraft, s: number, i: number): GymEx[] {
  const session = d.sessions[s]!
  const it = session.items[i]!
  const taken = new Set(session.items.map(x => x.id))
  const own = GYM[it.id]!.slot
  return [own, ...INSTEAD[own]].flatMap(k => POOL.filter(e => e.slot === k && !taken.has(e.id) && allowed(e, d.ask, true)).sort((a, b) => b.w - a.w))
}
const withItems = (d: GymDraft, s: number, items: Item[]): GymDraft =>
  ({ ...d, sessions: d.sessions.map((x, k) => (k === s ? { ...x, items, min: minutesOf(items) } : x)) })
export function swapItem(d: GymDraft, s: number, i: number, id: string): GymDraft {
  const e = GYM[id]
  const session = d.sessions[s]!
  if (!e || session.items.some(x => x.id === id)) return d
  const was = session.items[i]!
  const now = doseOf(e, e.slot, d.ask, !!was.main && !!e.big)
  return withItems(d, s, session.items.map((x, k) => (k === i ? { ...now, sets: e.hold ? now.sets : was.sets } : x)))
}
export const dropItem = (d: GymDraft, s: number, i: number): GymDraft =>
  (d.sessions[s]!.items.length > 1 ? withItems(d, s, d.sessions[s]!.items.filter((_, k) => k !== i)) : d)

/* ---------- into the app ---------- */

/** Eight weeks by effort: three that climb, a light one, three more, a light one. */
export function weeksOf(level: GymLevel): { rpe: number; deload?: true }[] {
  const from = { new: 6.5, returning: 6, regular: 7 }[level]
  const up = [0, 0.5, 1]
  const light = { rpe: 6, deload: true } as const
  return [...up.map(n => ({ rpe: from + n })), light, ...up.map(n => ({ rpe: from + 0.5 + n })), light]
}
const GLYPH: Record<string, string> = { full: 'figureStrength', upper: 'barbell', lower: 'legs', push: 'barbell', pull: 'pullup', legs: 'legs' }
function slotOf(x: Item): RoutineSlot {
  const e = GYM[x.id]!
  const base = { id: x.id, sets: x.sets, weight: 0, restSec: x.rest, ...(e.bw ? { bodyweight: true } : {}), ...(e.side ? { side: true } : {}) }
  if (x.sec) return { ...base, mode: 'time', sec: x.sec, prog: 'time' }
  return { ...base, mode: 'reps', reps: x.reps, repsMin: x.repsMin, prog: 'double', ...(x.main && !e.bw ? { warmupSets: 2 } : {}) }
}
/** The day week 1 counts from: today, or the next week's first day when this one is half gone. */
function firstWeek(s: GymDoc, today: string): string {
  const week = weekKey(today, weekStartOf(s))
  const next = new Date(week + 'T12:00:00')
  next.setDate(next.getDate() + 7)
  const gone = Math.round((new Date(today + 'T12:00:00').getTime() - new Date(week + 'T12:00:00').getTime()) / 86400000)
  return gone >= 3 ? isoOf(next) : today
}
export interface Words { name: string; folder: string; note: string; session: (k: SessionKey, i: number) => string }

/**
 * Puts a plan in place (inside store.update): its routines beside yours, its programme running from
 * today, whatever you followed before kept. A WOD cycle is paused, not ended. False, with nothing
 * changed, in the middle of a workout.
 */
export function startPlan(s: GymDoc, d: GymDraft, words: Words, today: string = todayISO(), now = Date.now()): boolean {
  if (s.active) return false
  const c = wodOf(s).cycle
  if (c && !c.paused) pauseCycle(s, today, now)
  const routines: Routine[] = d.sessions.map((x, i) => ({
    id: uid(), name: words.session(x.key, i), emoji: GLYPH[x.key.slice(0, -1)]!, folder: words.folder, note: words.note, ex: x.items.map(slotOf),
  }))
  s.routines = [...s.routines, ...routines]
  const days = Object.fromEntries(d.sessions.map((x, i) => [x.day, [routines[i]!.id]]))
  const p = saveProgramme(s, { id: uid(), name: words.name, at: now, src: SRC, days, weeks: weeksOf(d.ask.level) }) as { id: string }
  startProgramme(s, p.id, today, now)
  // Late in a week, week 1 is the next one and these days come on top: programmeStatus never goes
  // under week 1, so it already runs. Otherwise the first week would be over in two days.
  const from = firstWeek(s, today)
  if (from > today) s.programme = { ...(s.programme as object), startedOn: from }
  s.gym = { ...(s.gym || {}), asked: true, last: d.ask }
  return true
}

/** The gym plan that is running, as programmeStatus tells it, or null. */
export function gymNow(S: GymDoc, today: string = todayISO()): { week: number; weeks: number; done: boolean; paused: boolean; programme: { id: string; name: string } } | null {
  const st = programmeStatus(S, today) as { programme: { src?: string; id: string; name: string }; week: number; weeks: number; done: boolean; paused: boolean } | null
  return st && st.programme.src === SRC ? st : null
}

/** Whether to ask how someone wants to train: once, and only while there is nothing of theirs here. */
export function askStart(S: GymDoc | null | undefined): boolean {
  if (!S || S.gym?.asked || S.active) return false
  return !(S.routines || []).length && !(S.workouts || []).length && !wodOf(S).cycle && !wodOf(S).past.length && !S.queue
}
export const markAsked = (s: GymDoc): void => { s.gym = { ...(s.gym || {}), asked: true } }
