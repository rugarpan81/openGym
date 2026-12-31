// Days away from the box (lib/wod/away.ts): noting them, a session for today with what there is,
// and the advice on the return.
import { useState } from 'react'
import { useStore } from '../../store/useStore.js'
import { useUI } from '../../store/useUI.js'
import { t, tn } from '../../lib/i18n.js'
import { fmtDate, todayISO } from '../../lib/format.ts'
import { DAY_NOTE_LABEL } from '../../lib/day-notes.js'
import { startFlow } from '../../sheets.jsx'
import { wodOf } from '../../lib/wod/cycle.ts'
import { AWAY_MINUTES, AWAY_WHY, awayCtx, awayRoutineId, awaySession, backAdvice, endAway, makeAwaySession, setAway } from '../../lib/wod/away.ts'
import { sessionMin } from '../../lib/wod/engine.ts'
import { lvl } from '../../lib/wod/moves.ts'
import CardHead from '../CardHead.jsx'
import DateField from '../DateField.jsx'
import Icon from '../Icon.jsx'
import { Button, Row, Section } from '../ui.jsx'
import { kitLabel, kitTodaySheet } from './KitEditor.jsx'
import { Chips } from './parts.jsx'
import { SessionBody } from './SessionSheet.jsx'
import './wod.css'

const update = f => useStore.getState().update(f)
const busy = () => useUI.getState().toast(t('Finish the current workout first.'))
const comeBack = () => { let ok = false; update(s => { ok = endAway(s) }); if (!ok) busy(); return ok }

/* ---------- when ---------- */

function AwaySheet({ iso, close }) {
  const a = wodOf(useStore(s => s.S)).away
  const [from, setFrom] = useState(a?.from || iso || todayISO())
  const [back, setBack] = useState(a?.back || null)
  const [why, setWhy] = useState(a?.why || null)
  const wrong = !!back && back <= from
  return <>
    <h3>{t('Away from the box')}</h3>
    <p className="small muted" style={{ margin: '0 0 14px' }}>{t('Those days hold no box and no plan: your weights and your WOD cycle wait, and no session is lost. Home offers a session each day, with whatever you have.')}</p>
    <h4 className="sec">{t('First day away')}</h4>
    {a?.on ? <p style={{ margin: '0 0 14px' }}>{fmtDate(a.from)}</p> : <DateField value={from} onChange={setFrom} label={t('First day away')} />}
    <h4 className="sec">{t('First day back')}</h4>
    <DateField value={back} min={from} onChange={setBack} label={t('First day back')} />
    {back ? <Button size="sm" variant="ghost" onClick={() => setBack(null)}>{t('I don’t know yet')}</Button>
      : <p className="small dim" style={{ margin: '8px 0 0' }}>{t('Leave it empty if you don’t know yet.')}</p>}
    {wrong && <p className="small" role="alert" style={{ color: 'var(--red)', margin: '8px 0 0' }}>{t('The day back has to come after the first day away.')}</p>}
    <h4 className="sec">{t('Why (optional)')}</h4>
    <Chips label={t('Why (optional)')} options={AWAY_WHY.map(k => ({ value: k, label: t(DAY_NOTE_LABEL[k]) }))} value={k => why === k} onPick={k => setWhy(why === k ? null : k)} />
    <div className="wod-acts">
      <Button variant="primary" disabled={wrong} onClick={() => { update(s => { setAway(s, { from, back, why }) }); close() }}>{t('Save')}</Button>
      {a && <Button onClick={() => { if (comeBack()) close() }}>{a.on ? t('I am back') : t('I am not going away')}</Button>}
    </div>
  </>
}
export const awaySheet = iso => useUI.getState().openSheet(close => <AwaySheet iso={iso} close={close} />)

const when = a => (a.back ? t('Away from {0} to {1}', fmtDate(a.from), fmtDate(a.back)) : t('From {0}, no day back yet', fmtDate(a.from)))
/** Its row on Plan and on "My plans". */
export function AwayRow() {
  const a = wodOf(useStore(s => s.S)).away
  return <Section>
    <Row icon="globe" title={t('Away from the box')} subtitle={a ? when(a) : t('A trip, an illness: your plans wait for you.')} accessory="chevron" onClick={() => awaySheet()} />
  </Section>
}

/* ---------- a session for today ---------- */

function SessionToday({ close }) {
  const S = useStore(s => s.S)
  const w = wodOf(S)
  const x = awaySession(S)
  const [minutes, setMinutes] = useState(x?.minutes || w.away?.now?.minutes || 45)
  // Nothing until said: what there is changes from one day to the next.
  const [kit, setKit] = useState(x?.kit || { items: ['wall'], u: w.kit.u })
  if (!w.away) return null
  const make = ask => {
    let ok = false
    update(s => { ok = makeAwaySession(s, ask) })
    if (!ok) useUI.getState().toast(t('Nothing else fits your kit and your limits.'))
  }
  // With a session on screen, another time or kit writes it again.
  const pick = p => { const ask = { minutes, kit, ...p }; setMinutes(ask.minutes); setKit(ask.kit); if (x) make(ask) }
  const ctx = x && awayCtx(S, x.kit)
  const about = x && Math.round(sessionMin(x.session, x.minutes, lvl(w.athlete.level)))
  return <>
    <h3 style={{ marginBottom: 2 }}>{t('A session for today')}</h3>
    <p className="small muted" style={{ margin: '0 0 12px' }}>{x ? t('about {0} min', about) : t('Say how long and what you have, and it is written for you.')}</p>
    <Chips label={t('Minutes')} options={AWAY_MINUTES.map(n => ({ value: n, label: t('{0} min', n) }))} value={n => n === minutes} onPick={n => pick({ minutes: n })} />
    <button type="button" className={'wod-kit' + (kit.items.some(k => k !== 'wall') ? ' on' : '')} style={{ marginTop: 12 }} aria-haspopup="dialog" onClick={() => kitTodaySheet(kit, k => pick({ kit: k }), t('Only for today’s session.'))}>
      <Icon name="dumbbell" /><span>{t('Today I have:')} <b>{kitLabel(S, kit)}</b></span><Icon name="chevronDown" className="wod-kit-c" />
    </button>
    {x && ctx.ease > 0 && <p className="wod-note"><Icon name="info" /><span>{t('Softer after your break: {0}% less load and volume.', Math.round(ctx.ease * 100))}</span></p>}
    {x && <SessionBody S={S} session={x.session} ctx={ctx} />}
    <div className="wod-acts">
      {x ? <>
        <Button variant="primary" icon="play" disabled={!!S.active} onClick={() => { close(); startFlow([awayRoutineId(S)]) }}>{t('Start session')}</Button>
        <Button variant="tinted" icon="repeat" disabled={!!S.active} onClick={() => make({ minutes, kit })}>{t('Give me another one')}</Button>
      </> : <Button variant="primary" onClick={() => make({ minutes, kit })}>{t('Make the session')}</Button>}
    </div>
  </>
}
const sessionToday = () => useUI.getState().openSheet(close => <SessionToday close={close} />)

/* ---------- on Home ---------- */

const adviceText = b => ({
  normal: t('Go on as usual.'),
  easy: t('First day: move well and don’t chase records.'),
  week: t('For a week, take {0}% off the weights and slow down.', b.ease),
  weeks: b.ease === 15 ? t('Second week: take 15% off the weights. The next one, as usual.') : t('Take 30% off the weights this week, and 15% off the next one.'),
  health: t('Come back little by little, by how you feel. If you are still unwell or it hurts, see a doctor before training hard.'),
}[b.kind])

export default function AwayCard() {
  const S = useStore(s => s.S)
  if (S.active) return null
  const { away: a, cycle } = wodOf(S)
  if (a?.on) {
    const done = S.workouts.some(w => w.d === todayISO())
    return <div className="card" data-away-card>
      <CardHead icon="globe" title={t('Away from the box')} sub={a.back ? t('Back on {0}. Your plans wait.', fmtDate(a.back)) : t('No day back yet. Your plans wait.')} />
      {done ? <p className="small muted" style={{ margin: '12px 0 0' }}>{t('Trained today. Nice work.')}</p> : <p className="small muted" style={{ margin: '12px 0 0' }}>{t('Resting is fine too.')}</p>}
      <div className="wod-acts">
        <Button variant={done ? 'tinted' : 'primary'} icon="kettlebell" onClick={sessionToday}>{done ? t('Do another session') : t('Do a session')}</Button>
        <div className="wod-duo"><Button onClick={comeBack}>{t('I am back')}</Button><Button onClick={() => awaySheet()}>{t('Change the dates')}</Button></div>
      </div>
    </div>
  }
  const b = backAdvice(S)
  if (!b) return null
  return <div className="card" data-back-card>
    <CardHead icon="flag" title={t('Welcome back')} sub={[tn('{0} day away', '{0} days away', b.away), b.days ? tn('trained on {0} day', 'trained on {0} days', b.days) : t('no training')].join(' · ')} />
    <p style={{ margin: '12px 0 6px' }}>{adviceText(b)}</p>
    <p className="small muted" style={{ margin: 0 }}>{[
      b.kind !== 'health' && b.gap > 0 && tn('Why: you went {0} day without training.', 'Why: you went {0} days without training.', b.gap),
      b.ease > 0 && cycle && !cycle.paused && t('Your WOD cycle already does it.'),
      b.kind !== 'normal' && t('At the box, your coach decides.'),
    ].filter(Boolean).join(' ')}</p>
    <div className="wod-acts"><Button onClick={() => update(s => { s.wod = { ...s.wod, back: null } })}>{t('Got it')}</Button></div>
  </div>
}
