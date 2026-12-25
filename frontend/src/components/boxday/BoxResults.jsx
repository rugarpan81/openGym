// The words for a box's session (lib/boxday/): its clocks, its doses and its results. And what the
// history shows of one: the results, and the text as it was posted, a tap away.
import { t, tn } from '../../lib/i18n.js'
import { fmtNum } from '../../lib/format.ts'
import { fmtClock } from '../../lib/circuit-copy.js'
import Icon from '../Icon.jsx'
import './boxday.css'

export const partName = k => ({ warm: t('Warm-up'), strength: t('Strength'), skill: t('Skill work'), wod: t('WOD'), cool: t('Cool-down') }[k] || t('WOD'))

/** "2 × AMRAP 4:00, 2:00 rest", "5 rounds, cap 13:00". */
export function clockText(c, turns = 1) {
  if (!c || c.mode === 'list') return ''
  const cap = c.cap && c.mode !== 'amrap' ? t('cap {0}', fmtClock(c.cap)) : ''
  const rest = c.rest ? t('{0} rest', fmtClock(c.rest)) : ''
  const rounds = n => (n > 1 ? tn('{0} round', '{0} rounds', n) : '')
  const say = {
    amrap: () => [(c.sets * turns > 1 ? c.sets * turns + ' × ' : '') + 'AMRAP ' + fmtClock(c.cap), rest],
    fortime: () => [t('For time'), c.ladder ? t('1, then 2-1, up to {0}', c.ladder) : c.scheme ? c.scheme.join('-') : rounds(c.rounds), cap],
    every: () => [t('Every {0}', fmtClock(c.every)), rounds(c.rounds), cap],
    onoff: () => [t('{0} work, {1} rest', fmtClock(c.on), fmtClock(c.off)), rounds(c.rounds), cap],
    sets: () => [tn('{0} set', '{0} sets', c.rounds), rest, cap],
  }[c.mode]
  return say ? say().filter(Boolean).join(' · ') : ''
}

/** What a line asks for: "20", "8-12", "700 m", "Max". `which`: the first or the second figure. */
export function doseText(o, which = 0) {
  if (o.max) return t('Max')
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

export default function BoxResults({ w }) {
  const b = w?.box
  if (!b || typeof b !== 'object') return null
  const shown = (Array.isArray(b.parts) ? b.parts : []).filter(p => p && (p.kind !== 'warm' && p.kind !== 'cool'))
  return <div className="bday-res" data-box-results>
    {shown.map((p, i) => {
      const line = resultText(p)
      return <div key={i} className="bday-res-i">
        <div className="bday-res-h"><Icon name="stopwatch" /><span>{[partName(p.kind), p.title, clockText(p.clock, Math.max(1, p.blocks?.length || 1))].filter(Boolean).join(' · ')}</span></div>
        {line && <div className="bday-res-v">{line}</div>}
        {p.res?.note && <div className="small dim">{p.res.note}</div>}
      </div>
    })}
    {b.text && <details className="bday-text"><summary>{t('What the box posted')}<Icon name="chevronDown" /></summary><pre>{b.text}</pre></details>}
  </div>
}
