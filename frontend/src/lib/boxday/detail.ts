// A saved session of the box, part by part, for the history: what the board asked for, which of the
// workout's exercises belong to each part, and what was never noted. Asked before saving too.
import { EXIDX } from '../exercises.ts'
import { matchName } from './names.ts'
import { lineKey, readBoxText } from './read.ts'
import type { Opt, Part } from './read.ts'
import { hasMax, scoresIn, unsaid } from './save.ts'
import type { BoxLine, BoxRecord, BoxResult, Line, Result } from './save.ts'
import type { Workout } from '../../types/model.ts'

const useful = (p: { kind: string }): boolean => p.kind !== 'warm' && p.kind !== 'cool'

/** Lifted with something that has kilos: without them the history would say "0 kg". */
export const isLoaded = (id: string | null): boolean => !!id && /barbell|dumbbell|kettlebell|medicine ball|trap bar|weight plate/.test(String(EXIDX[id]?.eq || ''))

/** A workout saved before the lines were kept has the text: it is read again. */
function reread(box: BoxRecord): BoxResult[] {
  const parts = readBoxText(box.text).parts
  // Read in other parts than when it was saved: the results would go to the wrong ones.
  if (parts.length !== box.parts.length) return box.parts
  return parts.map((part, p): BoxResult => ({
    kind: part.kind, title: part.title, clock: part.clock, blocks: part.blocks.map(b => b.label), res: box.parts[p]?.res || {},
    lines: part.blocks.flatMap((block, b) => block.moves.map((m): BoxLine => {
      const pick = box.picks?.[lineKey(m)]
      const opt = m.opts.find(o => o.name.toLowerCase() === pick?.o) || m.opts[0]!
      return { b, opt, id: pick?.id || matchName(opt.name, opt.w ? Math.max(...opt.w) : 0).id }
    })),
  }))
}

export interface Shown extends BoxResult { lines: BoxLine[]; /** Which of the workout's entries are its. */ items: number[]; /** Asked for, done, and not in the history. */ blank: string[] }
/** The parts to show, every entry in exactly one of them; null when it cannot be told. */
export function shownParts(w: Workout & { box?: BoxRecord }): Shown[] | null {
  const box = w?.box
  if (!box || !Array.isArray(box.parts)) return null
  const whole = box.parts.every(p => Array.isArray(p?.lines))
  const parts = (whole ? box.parts : reread(box)).filter(useful).map((p): Shown => ({ ...p, lines: p.lines || [], items: [], blank: [] }))
  const entries = w.entries || []
  if (!parts.length) return entries.length ? null : []
  // They were filed in the order of the board, so an exercise that is in two parts goes in turn.
  let at = 0
  // Corrected afterwards, it still belongs where its line was.
  const isOf = (e: Workout['entries'][number], l: BoxLine): boolean => l.id === e.id || (!!l.id && !!(e as { swapFrom?: string[] }).swapFrom?.includes(l.id))
  entries.forEach((e, i) => {
    const has = (p: Shown): boolean => p.lines.some(l => isOf(e, l)) && !p.items.some(k => entries[k]!.id === e.id)
    const next = parts.findIndex((p, k) => k >= at && has(p))
    const any = next >= 0 ? next : parts.findIndex(has)
    if (any >= 0) at = any
    parts[at]!.items.push(i)
  })
  for (const p of parts) p.blank = p.lines.filter(l => l.opt.max && !l.off && !p.items.some(i => isOf(entries[i]!, l))).map(l => l.opt.name)
  return parts
}

export interface Missing { /** Lines with no exercise behind them. */ none: string[]; reps: string[]; kg: string[]; /** Parts with nothing noted on them, by index. */ result: number[] }
/** What the history would go without if it was saved now. */
export function missingIn(parts: Part[], lines: Line[][][], res: Record<number, Result>): Missing {
  const out: Missing = { none: [], reps: [], kg: [], result: [] }
  parts.forEach((part, p) => {
    if (!useful(part) || res[p]?.rounds === 0) return
    out.none.push(...lines[p]!.flat().filter(l => !l.off && !l.id).map(l => l.opt.name))
    const all = lines[p]!.flat().filter(l => !l.off && l.counts)
    const max = all.filter(l => unsaid(part.clock, l) && (l.opt.max || !l.opt.n && !l.opt.range && !l.opt.seq))
    out.reps.push(...max.map(l => l.opt.name))
    out.kg.push(...all.filter(l => l.rows.length && !l.kg.length && isLoaded(l.id)).map(l => l.opt.name))
    // Every AMRAP has a score of its own, but for one with a "max", which is scored by those reps.
    const blank = part.clock.mode === 'amrap'
      ? Array.from({ length: scoresIn(part) }, (_, i) => [lines[p]![i % lines[p]!.length] || [], res[p]?.scores?.[i]] as const)
        .some(([block, s]) => !hasMax(block) && block.some(l => !l.off && l.counts) && s?.rounds == null && s?.extra == null)
      : part.clock.mode === 'fortime' ? res[p]?.done == null && !res[p]?.sec : all.length > max.length && !all.some(l => l.rows.length)
    if (blank) out.result.push(p)
  })
  return out
}

/** The height of a box: "75 cm", or "24″" on a board in inches. */
export const heightText = (o: Opt, which: 0 | 1 = 0): string => (o.h ? (o.h[which] >= 40 ? `${o.h[which]} cm` : `${o.h[which]}″`) : '')
