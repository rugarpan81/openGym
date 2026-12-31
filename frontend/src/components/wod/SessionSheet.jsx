// One session of the running cycle, before it starts: what it holds with today's weights, what kit
// there is today, another WOD, another movement, or leaving it out. Start opens openGym's own
// workout screen on the routine behind it (lib/wod/routine.ts).
import { useStore } from '../../store/useStore.js'
import { useUI } from '../../store/useUI.js'
import { t } from '../../lib/i18n.js'
import { fmtNum } from '../../lib/format.ts'
import { menuSheet, confirmSheet, startFlow } from '../../sheets.jsx'
import Icon from '../Icon.jsx'
import { Button } from '../ui.jsx'
import { wodOf, routineIdOf, slotKey, setTodayKit, changeWod, changeMove, skipSession, putFirst, liftElsewhere, cycleCtx } from '../../lib/wod/cycle.ts'
import { sessionMin, substitutes } from '../../lib/wod/engine.ts'
import { MOVE, LIFT, lvl } from '../../lib/wod/moves.ts'
import { strengthLoad } from '../../lib/wod/load.ts'
import { realDose, fixOf, wodToday } from '../../lib/wod/routine.ts'
import { moveName, liftName, anyName, drillName, typeName, wodTitle, sessionTitle, doseText, skillName, kitName } from '../../lib/wod/names.ts'
import { fmtClock } from '../../lib/circuit-copy.js'
import { kitTodaySheet, kitLabel } from './KitEditor.jsx'
import { goOnCycle } from '../PlanNow.jsx'
import { startPickerSheet } from '../StartSheets.jsx'
import { FeelPicker } from './Feel.jsx'
import { ExName, paceText, termsOf, wodHelpSheet } from './Help.jsx'
import './wod.css'

const S0 = () => useStore.getState().S
const update = f => useStore.getState().update(f)
const kg = (S, w) => `${fmtNum(w)} ${S.unit || 'kg'}`

// Done with a single dumbbell: everything else on dumbbells takes a pair.
const ONE_BELL = new Set(['dbsnatch', 'gobletdb', 'swingdb'])
/** What a weight means beside a movement: a pair of bells says the weight of one. */
const loadText = (S, k, w) => {
  const l = MOVE[k]?.load
  if (!l || !(w > 0)) return ''
  return l.on === 'db' && !ONE_BELL.has(k) ? t('{0} each', kg(S, w)) : kg(S, w)
}

/** The WOD as the whiteboard has it. `onSwap(i)` puts a swap button on every movement. */
export function Whiteboard({ S, session, ctx, onSwap }) {
  const w = wodToday(session, ctx)
  const fixed = !!w.scheme || w.mode === 'intervals'
  const sub = w.mode === 'fortime' ? t('As fast as you can. Time cap {0}', fmtClock(w.cap))
    : w.mode === 'amrap' ? t('As many rounds as you can')
    : w.mode === 'emom' ? (w.moves.length > 1 ? t('A new movement every minute, in turn') : t('Every minute on the minute'))
    : t('{0} s work, {1} s rest, in turn, {2} rounds', w.work, w.rest, w.rounds)
  return <div className="wod-board">
    <div className="wod-top"><h4>{wodTitle(w)}</h4>
      <button type="button" className="iconbtn" aria-label={t('What the words mean')} aria-haspopup="dialog" onClick={() => wodHelpSheet(termsOf(w))}><Icon name="help" /></button></div>
    <p className="sub">{sub}. {paceText(w)}</p>
    {w.moves.map((d, i) => {
      const r = realDose(ctx, d, fixed || !!w.bench, fixOf(ctx, w, i))
      const load = loadText(S, d.k, r.w)
      const n = w.mode === 'intervals' ? '' : w.scheme && MOVE[d.k].u === 'reps' ? w.scheme.join('-') : doseText({ k: d.k, n: r.n })
      return <div className="wod-line" key={d.k + i} style={n && n.length <= 7 ? undefined : { gridTemplateColumns: '1fr auto' }}>
        {n && n.length <= 7 && <span className="wod-n">{n}</span>}
        <span><ExName id={MOVE[d.k].id}>{moveName(d.k)}</ExName>{load && <span className="wod-w">{load}{r.guess ? ' · ' + t('to start with') : ''}</span>}</span>
        {onSwap ? <button type="button" className="iconbtn" aria-label={t('Change {0}', moveName(d.k))} onClick={() => onSwap(i)}><Icon name="swap" /></button> : <span />}
      </div>
    })}
  </div>
}

export const strengthText = (S, session, ctx) => {
  const st = strengthLoad(ctx, session.strength)
  return `${liftName(session.strength.k)}: ${st.sets} × ${st.reps}${st.w > 0 ? ' · ' + kg(S, st.w) : ''}${st.how === 'pct' ? ` (${st.pct}%)` : ` · RPE ${st.how === 'start' ? Math.min(7, session.strength.rpe) : session.strength.rpe}`}`
}

/** Today's kit for session `i`: asked, checked against the strength of the day, applied. */
function askKit(i, open) {
  const w = wodOf(S0())
  const cur = w.cycle.plan[w.cycle.w][i]
  kitTodaySheet(cur.kit || w.kit, kit => {
    const st = S0()
    const same = JSON.stringify(kit) === JSON.stringify(wodOf(st).kit)
    const apply = at => {
      update(s => { if (at !== i) putFirst(s, at); setTodayKit(s, at, same ? null : kit) })
      if (at !== i) open(at)
    }
    const e = liftElsewhere(st, i, kit)
    const pref = w.prefs.noLift
    if (e.fits || pref === 'adapt' || (pref === 'offer' && !e.others.length)) { apply(i); return }
    const lift = liftName((cur.base || cur).strength.k)
    menuSheet({
      title: t('{0} needs kit you don’t have today', lift),
      subtitle: e.others.length ? t('Another session of this week works with what you have. The order changes, nothing is lost.') : t('No other session of this week has a lift you can do today.'),
      items: [
        ...e.others.slice(0, 3).map(j => ({ icon: 'swap', label: sessionTitle(w.cycle.plan[w.cycle.w][j]), sub: t('Do this one today'), onClick: () => apply(j) })),
        { icon: 'dumbbell', label: t('Adapt this session'), sub: t('A similar lift with what you have'), onClick: () => apply(i) },
      ],
    })
  })
}

function swapSheet(i, at) {
  const st = S0()
  const w = wodOf(st)
  const c = w.cycle
  const s = c.plan[c.w][i]
  const kit = s.kit || w.kit
  const d = s.wod.moves[at]
  const taken = [...s.wod.moves, ...(s.skill?.moves || [])].map(x => x.k)
  const liftId = s.strength ? LIFT[s.strength.k].id : null
  const list = substitutes(d.k, w.athlete, kit, taken, { sch: !!s.wod.scheme }).filter(m => m.id !== liftId).slice(0, 8)
  if (!list.length) { useUI.getState().toast(t('Nothing else fits your kit and your limits.')); return }
  menuSheet({
    title: t('Instead of {0}', moveName(d.k)), subtitle: t('The closest first. The reps adjust to about the same work.'),
    items: list.map(m => ({ icon: 'swap', label: moveName(m.k), sub: m.need.length ? m.need.map(kitName).join(', ') : t('No kit'), onClick: () => update(x => { changeMove(x, i, at, m.k) }) })),
  })
}

const Drills = ({ ids }) => ids.map(id => <span className="wod-drill" key={id}><ExName id={id}>{drillName(id)}</ExName></span>)

/** What a session holds: its WOD, and the blocks around it. */
export const SessionBody = ({ S, session, ctx, onSwap }) => <>
  <Whiteboard S={S} session={session} ctx={ctx} onSwap={onSwap} />
  <div className="sect-b">
    <div className="wod-blk"><b>{t('Warm-up')}</b><span><Drills ids={session.warm} /><small>{t('Wakes up the joints and muscles you are about to use.')}</small></span></div>
    {session.strength && <div className="wod-blk"><b>{t('Strength')}</b><span><ExName id={LIFT[session.strength.k].id}>{strengthText(S, session, ctx)}</ExName><small>{t('What makes you stronger. Rest well between sets and stop if your form goes.')}</small></span></div>}
    {session.skill && <div className="wod-blk"><b>{session.skill.sk ? t('Technique') : t('Accessory')}</b><span>{session.skill.sk && skillName(session.skill.sk) + '. '}
      {session.skill.sets} × {session.skill.moves.map((d, i) => { const r = realDose(ctx, d, false); return <span key={d.k + i}>{i > 0 && ' + '}{doseText({ k: d.k, n: r.n })} <ExName id={MOVE[d.k].id}>{moveName(d.k)}</ExName>{r.w > 0 && ` (${kg(S, r.w)})`}</span> })}
      <small>{session.skill.sk ? t('Practice before you are tired. Clean reps count, not speed.') : t('Work the WOD does not cover, to keep the body even.')}</small></span></div>}
    <div className="wod-blk"><b>{t('Cool-down')}</b><span>{session.cool.length ? <Drills ids={session.cool} /> : t('Easy walk and breathe')}<small>{t('Brings your pulse down and loosens what you worked.')}</small></span></div>
  </div>
</>

function SessionSheet({ i: first, close, open }) {
  const S = useStore(s => s.S)
  const w = wodOf(S)
  const c = w.cycle
  const session = c?.plan[c.w]?.[first]
  if (!session) return <div className="empty">{t('This session is over.')}</div>
  const kit = session.kit || w.kit
  const ctx = cycleCtx(S, w, kit)
  const state = c.state[slotKey(c.w, first)]
  const at = c.order.indexOf(first)
  const level = lvl(w.athlete.level)
  const min = Math.round(sessionMin(session, c.minutes, level))
  // Training one of its sessions ends a pause.
  const start = () => { close(); goOnCycle(() => startFlow([routineIdOf(c, c.w, first)])) }
  const skip = () => confirmSheet({
    title: t('Leave this session out?'), message: t('It is not made up for later. The cycle goes on with the next one.'), confirmText: t('Leave it out'), danger: true,
    onConfirm: () => { close(); update(s => { skipSession(s, first) }) },
  })
  return <>
    <h3 style={{ marginBottom: 2 }}>{typeName(session.type)}</h3>
    <p className="small muted" style={{ margin: '0 0 12px' }}>{[t('Week {0}, day {1}', c.w + 1, at + 1), t('about {0} min', min), session.deload ? t('light') : ''].filter(Boolean).join(' · ')}</p>
    {(c.ease || 0) > 0 && !state && <p className="wod-note"><Icon name="info" /><span>{t('Softer week after your break: {0}% less load and volume.', c.ease)}</span></p>}
    {!(c.ease > 0) && !session.deload && !state && ctx.cut > 0 && <p className="wod-note"><Icon name="info" /><span>{t('Your last sessions were hard: {0}% less WOD.', ctx.cut)}</span></p>}
    {!state && <button type="button" className={'wod-kit' + (session.kit ? ' on' : '')} aria-haspopup="dialog" onClick={() => askKit(first, j => { close(); open(j) })}>
      <Icon name="dumbbell" /><span>{t('Today I have:')} <b>{kitLabel(S, kit)}</b></span><Icon name="chevronDown" className="wod-kit-c" />
    </button>}
    {session.kit && session.swaps?.length > 0 && <p className="wod-note"><Icon name="swap" /><span>{session.swaps.map(x => `${anyName(x.from)} → ${anyName(x.to)}`).join(' · ')}</span></p>}
    {!state && wodToday(session, ctx).bench && <p className="wod-note"><Icon name="flag" /><span>{c.w === 0 ? t('Benchmark: you do it again in the last week, exactly the same, to see what changed. Change anything in it and it is not compared.') : t('Benchmark: exactly as you did it before. Change anything in it and it is not compared.')}</span></p>}
    <SessionBody S={S} session={session} ctx={ctx} onSwap={state ? null : k => swapSheet(first, k)} />
    {!state ? <div className="wod-acts">
      <Button variant="primary" icon="play" disabled={!!S.active} onClick={start}>{t('Start session')}</Button>
      {S.active && <p className="small muted" style={{ textAlign: 'center' }}>{t('Finish the current workout first.')}</p>}
      {c.paused && <p className="small muted" style={{ textAlign: 'center' }}>{t('The cycle is paused. Starting this session goes on with it.')}</p>}
      <div className="wod-duo">
        <Button variant="tinted" icon="repeat" onClick={() => { let ok = false; update(s => { ok = changeWod(s, first) }); if (!ok) useUI.getState().toast(t('Nothing else fits your kit and your limits.')) }}>{t('Change WOD')}</Button>
        <Button variant="tinted" icon="skipForward" onClick={skip}>{t('Leave out')}</Button>
      </div>
      {session.kit && <Button variant="ghost" className="dim" onClick={() => update(s => { setTodayKit(s, first, null) })}>{t('Back to the planned session')}</Button>}
      {!S.active && <Button variant="ghost" className="dim" icon="swap" onClick={() => { close(); startPickerSheet() }}>{t('Choose a different workout')}</Button>}
    </div> : <div className="wod-acts">{state.st === 'done' && state.wid != null && <FeelPicker wid={state.wid} />}<p className="small muted" style={{ textAlign: 'center' }}>{state.st === 'done' ? t('Done. Nice work.') : t('Left out.')}</p></div>}
  </>
}
export const wodSessionSheet = i => {
  useUI.getState().openSheet(close => <SessionSheet i={i} close={close} open={wodSessionSheet} />)
}
