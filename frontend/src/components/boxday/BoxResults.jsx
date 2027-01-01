// The words for a box's session (lib/boxday/): its clocks, its doses and its results. And what the
// history shows of one: the results, and the text as it was posted, a tap away.
import { t, tn } from '../../lib/i18n.js'
import { fmtNum } from '../../lib/format.ts'
import { fmtClock } from '../../lib/circuit-copy.js'
import { heightText, shownParts } from '../../lib/boxday/detail.ts'
import Icon from '../Icon.jsx'
import './boxday.css'

export const partName = k => ({ warm: t('Warm-up'), strength: t('Strength'), skill: t('Skill work'), wod: t('WOD'), cool: t('Cool-down') }[k] || t('WOD'))

/** "2 × AMRAP 4:00, 2:00 rest", "5 rounds, cap 13:00". */
export function clockText(c, turns = 1) {
  if (!c || c.mode === 'list') return ''
  const cap = c.cap && c.mode !== 'amrap' ? t('cap {0}', fmtClock(c.cap)) : ''
  const rest = c.rest ? t('{0} rest', (c.rests || [c.rest]).map(fmtClock).join(' / ')) : ''
  const rounds = n => (n > 1 ? tn('{0} round', '{0} rounds', n) : '')
  const say = {
    amrap: () => [c.caps ? 'AMRAP ' + c.caps.map(fmtClock).join(' / ') : (c.sets * turns > 1 ? c.sets * turns + ' × ' : '') + 'AMRAP' + (c.cap ? ' ' + fmtClock(c.cap) : ''), rest],
    fortime: () => [t('For time'), c.ladder ? t('1, then 2-1, up to {0}', c.ladder) : c.scheme ? c.scheme.join('-') : rounds(c.rounds), cap],
    every: () => [t('Every {0}', fmtClock(c.every)), c.turns ? fmtClock(c.turns * c.every) : rounds(c.rounds), cap],
    onoff: () => [t('{0} work, {1} rest', fmtClock(c.on), fmtClock(c.off)), c.turns ? fmtClock(c.turns * (c.on + c.off)) : rounds(c.rounds), c.rest ? t('{0} between rounds', fmtClock(c.rest)) : '', cap],
    sets: () => [tn('{0} set', '{0} sets', c.rounds), rest, cap],
  }[c.mode]
  return say ? say().filter(Boolean).join(' · ') : ''
}

/** The lines by when they are done: the cash-in, the rounds, the cash-out. One lot with no name when all are in the rounds. */
export function stages(lines, c, leadOf) {
  if (!lines.some(leadOf)) return [{ head: '', lines }]
  const main = c.mode !== 'fortime' ? clockText(c) : c.scheme ? c.scheme.join('-') : tn('{0} round', '{0} rounds', c.ladder || c.rounds)
  const out = []
  for (const l of lines) {
    const head = leadOf(l) || main
    if (out.at(-1)?.head === head) out.at(-1).lines.push(l); else out.push({ head, lines: [l] })
  }
  return out
}

/** What a line asks for: "20", "8-12", "700 m", "Max". `which`: the first or the second figure. */
export function doseText(o, which = 0) {
  if (o.max) return t('Max')
  if (o.seq) return o.seq.join('-')
  if (o.range) return o.range.join('-')
  if (!o.n) return ''
  const n = fmtNum(o.n[which])
  if (o.unit === 'sec') return fmtClock(o.n[which])
  return (o.sets ? o.sets + '×' : '') + n + (o.unit === 'm' ? ' m' : o.unit === 'cal' ? ' cal' : '')
}

const scoreText = (s, c) => {
  const n = s?.rounds, x = s?.extra
  if (n == null && x == null) return ''
  const base = c.ladder ? t('day {0}', n || 0) : tn('{0} round', '{0} rounds', n || 0)
  return base + (x ? ' + ' + x : '')
}
/** A part's result in one line, or ''. */
export function resultText(p) {
  const r = p.res || {}, c = p.clock || {}
  const scores = (r.scores || []).map((s, i) => { const text = scoreText(s, c); const label = p.blocks?.length > 1 ? p.blocks[i % p.blocks.length] : ''; return text && (label ? label + ': ' : '') + text }).filter(Boolean).join(' · ')
  if (c.mode === 'fortime') return r.done === false ? [t('Time cap'), scores].filter(Boolean).join(' · ') : r.sec ? fmtClock(r.sec) : r.done ? t('Finished') : ''
  return c.mode === 'amrap' ? scores : r.rounds != null && r.rounds !== c.rounds ? tn('{0} round', '{0} rounds', r.rounds) : ''
}

/** A block as the board has it: "50 D.U. + Max T2B", "12 High Box Jump Over (75 cm)". */
const boardText = (lines, which) => lines.map(l => [doseText(l.opt, which), l.opt.name, l.opt.h ? `(${heightText(l.opt, which)})` : ''].filter(Boolean).join(' ')).join(' + ')

const headOf = p => [partName(p.kind), p.title, clockText(p.clock, Math.max(1, p.blocks?.length || 1))].filter(Boolean).join(' · ')
const linesOfBoard = (p, which) => p.blocks.flatMap((label, k) => { const ls = p.lines.filter(l => l.b === k); return ls.length ? stages(ls, p.clock, l => l.lead).map(x => ({ label: [label, x.head].filter(Boolean).join(' · '), text: boardText(x.lines, which) })) : [] })
const blankText = p => (p.blank.length ? t('Reps not noted: {0}', p.blank.join(', ')) : '')

/** For "Copy as text": what goes before the first exercise of each part, by its place in the workout. */
export const boxHeads = w => Object.fromEntries((shownParts(w) || []).filter(p => p.items.length).map(p => [p.items[0],
  [headOf(p), resultText(p), ...linesOfBoard(p, w.box.which).map(x => (x.label ? x.label + ') ' : '') + x.text), blankText(p), p.res?.note].filter(Boolean).join('\n')]))

/** `rows(items)` draws the workout's exercises: each part has its own under it. Without parts, all of them. */
export default function BoxResults({ w, rows, all }) {
  const b = w?.box
  if (!b || typeof b !== 'object') return all
  const shown = shownParts(w)
  if (!shown) return all
  return <div className="bday-hist" data-box-results>
    {shown.map((p, i) => {
      const line = resultText(p)
      return <section key={i} data-box-part={p.kind}><div className="bday-res">
        <div className="bday-res-h"><Icon name="stopwatch" /><span>{headOf(p)}</span></div>
        {line && <div className="bday-res-v">{line}</div>}
        {linesOfBoard(p, b.which).map((x, k) => <div key={k} className="bday-res-b">{x.label && <b>{x.label}</b>}<span>{x.text}</span></div>)}
        {p.blank.length > 0 && <div className="bday-res-n">{blankText(p)}</div>}
        {p.res?.note && <div className="small dim">{p.res.note}</div>}
      </div>{rows(p.items)}</section>
    })}
    {b.text && <details className="bday-text"><summary>{t('What the box posted')}<Icon name="chevronDown" /></summary><pre>{b.text}</pre></details>}
  </div>
}
