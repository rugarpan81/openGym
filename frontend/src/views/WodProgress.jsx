// openGym WOD: what changed since the start (/plan/wod/progress). Benchmarks, estimated 1RMs, how hard
// the weeks were and the sessions done. Everything is worked out in lib/wod/progress.ts and bench.ts.
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { t, tn } from '../lib/i18n.js'
import { fmtDate, fmtNum } from '../lib/format.ts'
import { confirmSheet, menuSheet, startFlow } from '../sheets.jsx'
import Icon from '../components/Icon.jsx'
import LineChart from '../components/LineChart.jsx'
import { Row, Section } from '../components/ui.jsx'
import { wodOf, progressOf, benchNow, benchRoutine } from '../lib/wod/cycle.ts'
import { BENCHES } from '../lib/wod/bench.ts'
import { liftRows, testRows, weekRows } from '../lib/wod/progress.ts'
import { benchName, clockTitle, goalName, liftName, moveName, pick, doseText } from '../lib/wod/names.ts'
import { BENCH } from '../lib/wod/bench.ts'
import { gainText, scoreText } from '../components/wod/Feel.jsx'
import '../components/wod/wod.css'

const feelName = f => [t('Easy'), t('About right'), t('Tough'), t('Too much')][Math.max(1, Math.min(4, Math.round(f))) - 1]
const movesText = w => w.moves.map((d, i) => {
  const kg = w.fix?.w[i]
  return `${w.scheme ? '' : doseText(d) + ' '}${moveName(d.k)}${kg > 0 ? ` (${fmtNum(kg)} ${w.fix.u})` : ''}`
}).join(', ')

/** A benchmark by hand: what it is, then its routine, started like any other. */
function startBench(k) {
  const go = anew => {
    let id = null
    useStore.getState().update(s => { id = benchRoutine(s, k, anew) })
    if (id) startFlow([id])
  }
  const S = useStore.getState().S
  const same = benchNow(S, k), now = benchNow(S, k, true)
  if (!same || !now) return
  const ask = anew => {
    const w = anew ? now : same
    const big = BENCH[k].hand ? t('This one is long and leaves you sore for days. Only do it rested and used to this many reps.') + ' ' : ''
    confirmSheet({ title: benchName(w), message: `${big}${clockTitle(w)}: ${movesText(w)}.`, confirmText: t('Start session'), onConfirm: () => go(anew) })
  }
  if (movesText(same) === movesText(now) && clockTitle(same) === clockTitle(now)) { ask(false); return }
  menuSheet({ title: benchName(same), items: [
    { icon: 'repeat', label: t('The same as last time'), sub: movesText(same), onClick: () => ask(false) },
    { icon: 'dumbbell', label: t('For what I can do now'), sub: movesText(now), onClick: () => ask(true) },
  ] })
}

function Lifts({ S }) {
  const rows = useMemo(() => liftRows(S), [S])
  const [k, setK] = useState(null)
  const cur = rows.find(r => r.k === k) || [...rows].sort((a, b) => b.points.length - a.points.length)[0]
  const points = useMemo(() => cur?.points.map(p => ({ t: p.t, y: p.y, d: p.d })) || [], [cur])
  if (!cur) return <Section title={t('Your estimated 1RMs')}><p className="wod-hint" style={{ paddingTop: 12 }}>{t('They show up when you have logged a lift with the bar.')}</p></Section>
  const by = cur.to - cur.from
  const unit = S.unit || 'kg'
  return <Section title={t('Your estimated 1RMs')} footer={t('Estimated from your sets of the last six months, the best of each day.')}>
    {rows.length > 1 && <div className="wod-chips" role="group" aria-label={t('Your estimated 1RMs')}>{rows.map(r => <button key={r.k} type="button" className={'chip nocap' + (r === cur ? ' on' : '')} aria-pressed={r === cur} onClick={() => setK(r.k)}>{liftName(r.k)}</button>)}</div>}
    <div className="wod-pad"><p className="wod-big"><b>{fmtNum(Math.round(cur.to * 10) / 10)} {unit}</b>
      {cur.points.length > 1 && <span>{by === 0 ? t('the same as on {0}', fmtDate(cur.points[0].d)) : t('{0} since {1}', `${by > 0 ? '+' : '−'}${fmtNum(Math.round(Math.abs(by) * 10) / 10)} ${unit}`, fmtDate(cur.points[0].d))}</span>}</p>
      {cur.points.length > 1 && <div className="chart"><LineChart points={points} h={150} unit={unit} ariaLabel={`${liftName(cur.k)}: ${t('Your estimated 1RMs')}`} /></div>}</div>
  </Section>
}

export default function WodProgress() {
  const nav = useNavigate()
  const S = useStore(s => s.S)
  const w = wodOf(S)
  const tests = useMemo(() => testRows(S, wodOf(S)), [S])
  const weeks = useMemo(() => weekRows(S, wodOf(S)), [S])
  const c = w.cycle
  const p = c && progressOf(c)
  const can = BENCHES.filter(b => benchNow(S, b.k))
  return <div className="narrow">
    <div className="hdr">
      <button className="iconbtn" data-back="/plan/wod" onClick={() => nav('/plan/wod')} aria-label={t('Back')}><Icon name="chevronLeft" /></button>
      <div style={{ flex: 1, margin: '0 12px', minWidth: 0 }}><h1>{t('My progress')}</h1></div>
    </div>
    {tests.length > 0 ? tests.map(r => <Section key={r.k} title={pick(BENCH[r.k])}>{r.list.slice(0, 6).map(({ x, was, gain }) => <Row key={x.wid} icon={gain && gain.by > 0 ? 'chartLine' : 'timer'} iconTint={gain && gain.by > 0 ? 'var(--green)' : undefined}
      title={scoreText(x)} subtitle={[fmtDate(x.d), was ? gainText(gain) : r.list.some(y => y.x.at < x.at) ? t('not the same as before, not compared') : t('first time')].join(' · ')} />)}</Section>)
      : <Section title={t('Benchmarks')}><p className="wod-hint" style={{ paddingTop: 12 }}>{t('A new cycle has one in its first week and the same one in the last. The results show up here.')}</p></Section>}
    <Lifts S={S} />
    <Section title={t('How hard the weeks were')} footer={weeks.length > 0 ? t('From what you answer after each session.') : undefined}>
      {weeks.length > 0 ? weeks.map(x => <div className="wod-wk" key={x.week}>
        <span><b>{t('Week of {0}', fmtDate(x.week))}</b><small>{tn('{0} session', '{0} sessions', x.feels.length)}{x.mean != null ? ' · ' + feelName(x.mean) : ''}</small></span>
        <span className="wod-dots" aria-hidden="true">{x.feels.map((f, i) => <i key={i} className={f == null ? 'none' : ''} style={f == null ? undefined : { height: `${f * 25}%` }} />)}</span>
      </div>) : <p className="wod-hint" style={{ paddingTop: 12 }}>{t('No sessions of a cycle yet.')}</p>}
    </Section>
    {(c || w.past.length > 0) && <Section title={t('Sessions done')}>
      {c && <Row icon="kettlebell" title={goalName(c.goal)} subtitle={`${t('Week {0} of {1}', c.w + 1, c.weeks)} · ${t('{0} of {1} sessions done', p.done, p.total)}`} />}
      {w.past.slice(0, 10).map(x => <Row key={x.id} icon={x.done === x.total ? 'checkCircle' : 'flag'} title={goalName(x.goal)} subtitle={`${fmtDate(x.startedOn)} – ${fmtDate(x.endedOn)} · ${t('{0} of {1} sessions done', x.done, x.total)}`} />)}
    </Section>}
    {can.length > 0 && <Section title={t('Do a benchmark now')} footer={t('Apart from your cycle: it does not count as one of its sessions.')}>
      {can.map(b => { const x = benchNow(S, b.k); return <Row key={b.k} icon="play" title={benchName(x)} subtitle={`${clockTitle(x)}: ${movesText(x)}`} accessory="chevron" disabled={!!S.active} onClick={() => startBench(b.k)} /> })}
    </Section>}
  </div>
}
