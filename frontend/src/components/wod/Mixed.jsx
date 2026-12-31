// The mixed week (lib/wod/mixed.ts): the question on Home, a day's own answer, and its settings.
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../../store/useStore.js'
import { useUI } from '../../store/useUI.js'
import { t } from '../../lib/i18n.js'
import { DAYS, DAYN, fmtDate, isoOf, todayISO, weekOrder, weekStartOf } from '../../lib/format.ts'
import { programmeStatus } from '../../lib/programmes.js'
import { deriveSessionName } from '../../lib/session-merge.js'
import { musclesOfRange } from '../../lib/report.js'
import { cycleCtx, wodOf } from '../../lib/wod/cycle.ts'
import { endMixed, isBoxDay, nextGym, nextWod, pickToday, setMixDay, setMixed } from '../../lib/wod/mixed.ts'
import { awayOn } from '../../lib/wod/away-days.ts'
import { sessionTitle } from '../../lib/wod/names.ts'
import { wodToday } from '../../lib/wod/routine.ts'
import { dayOverrideSheet, menuSheet } from '../../sheets.jsx'
import CardHead from '../CardHead.jsx'
import { goOnCycle } from '../PlanNow.jsx'
import { startOrPreview, startPickerSheet } from '../StartSheets.jsx'
import { Button, Row, Section } from '../ui.jsx'
import { awaySheet } from './Away.jsx'
import { WodAsks } from './Feel.jsx'
import { Chips } from './parts.jsx'
import './wod.css'

const update = f => useStore.getState().update(f)

/** "Yesterday: Legs A · Quads, Glutes", or null after a day without training. */
function yesterdayLine(S) {
  const d = new Date(); d.setDate(d.getDate() - 1)
  const list = S.workouts.filter(w => w.d === isoOf(d))
  if (!list.length) return null
  const muscles = musclesOfRange(list).worked.slice(0, 2).map(m => t(m.name)).join(', ')
  return t('Yesterday: {0}', [list.map(w => w.name || t('Workout')).join(' + '), muscles].filter(Boolean).join(' · '))
}

export default function MixedCard() {
  const nav = useNavigate()
  const S = useStore(s => s.S)
  const w = wodOf(S), m = w.mix, c = w.cycle, today = todayISO()
  if (!m || S.active) return null
  const asks = c && !c.paused && <WodAsks />
  // Trained already: the week's card says what, and nothing more is asked of the day.
  if (S.workouts.some(x => x.d === today)) return asks || null
  if (awayOn(S, today)) return asks || null
  if (isBoxDay(m, today)) return <>{asks}<div className="card" data-mixed-card>
    <CardHead icon="clipboard" title={t('Box day')} sub={yesterdayLine(S)} />
    <div className="wod-acts"><Button variant="primary" icon="clipboard" onClick={() => nav('/plan/box')}>{t('Paste the WOD')}</Button>
      <Button onClick={() => update(s => { setMixDay(s, today, 'free') })}>{t('I am not going today')}</Button></div>
  </div></>

  const gym = nextGym(S), slot = nextWod(S), st = programmeStatus(S)
  const picked = S.dayPlan?.[today]
  const session = slot != null && c.plan[c.w][slot]
  const name = ids => deriveSessionName(ids.map(id => S.routines.find(r => r.id === id).name))
  const go = what => { let ids; update(s => { ids = pickToday(s, what) }); if (ids.length) startOrPreview(ids) }
  const mark = on => (on ? 'check' : 'chevron')
  return <>{asks}<div className="card" data-mixed-card>
    <CardHead icon="calendar" title={t('What are you doing today?')} sub={yesterdayLine(S)} />
    <div className="list menu-list">
      {gym ? <Row icon="dumbbell" title={t('Weights')} accessory={mark(picked === gym[0])} onClick={() => go('gym')}
        subtitle={[name(gym), st && !st.done && !st.paused && t('Week {0} of {1}', st.week, st.weeks)].filter(Boolean).join(' · ')} />
        : <Row icon="dumbbell" title={t('Weights')} subtitle={t('Create plan')} accessory="chevron" onClick={() => nav('/plan/gym/new', { state: { from: '/home' } })} />}
      {session ? <Row icon="kettlebell" title={t('WOD')} accessory={mark(String(picked).startsWith(`wod-${c.id}-`))} onClick={() => go('wod')}
        subtitle={[sessionTitle({ ...session, wod: wodToday(session, cycleCtx(S, w, session.kit || w.kit)) }), t('Week {0} of {1}', c.w + 1, c.weeks)].join(' · ')} />
        : c ? <Row icon="kettlebell" title={t('WOD')} subtitle={t('Go on with the cycle')} accessory="chevron" onClick={() => goOnCycle()} />
        : <Row icon="kettlebell" title={t('WOD')} subtitle={t('Create plan')} accessory="chevron" onClick={() => nav('/plan/wod/new', { state: { from: '/home' } })} />}
      <Row icon="shuffle" title={t('Something else')} subtitle={t('Freestyle, a run, the box or a clock.')} accessory="chevron" onClick={startPickerSheet} />
      <Row icon="moon" title={t('Rest')} accessory={picked === 'rest' ? 'check' : 'none'} onClick={() => go('rest')} />
    </div>
  </div></>
}

/** A day of the week tapped on Home: box or not, just that day. */
export function mixDaySheet(iso) {
  if (awayOn(useStore.getState().S, iso)) { awaySheet(); return }
  const box = isBoxDay(wodOf(useStore.getState().S).mix, iso)
  const set = as => () => update(s => { setMixDay(s, iso, as) })
  menuSheet({
    title: `${t(DAYN[new Date(iso + 'T12:00:00').getDay()])}, ${fmtDate(iso)}`,
    items: [
      box ? { icon: 'calendar', label: t('Not going to the box'), sub: t('Only this day. You choose what to do.'), onClick: set('free') }
        : { icon: 'clipboard', label: t('Going to the box'), sub: t('Only this day.'), onClick: set('box') },
      { icon: 'globe', label: t('I’ll be away for some days'), sub: t('Your plans wait, and Home offers a session for each day.'), onClick: () => awaySheet(iso) },
      { icon: 'more', label: t('More options for this day'), onClick: () => dayOverrideSheet(iso) },
    ],
  })
}

function MixedSheet({ first, done, close }) {
  const S = useStore(s => s.S)
  const m = wodOf(S).mix
  const [box, setBox] = useState(m?.box || [])
  const run = f => { let ok = false; update(s => { ok = f(s) }); if (ok) (done ? done(close) : close()); else useUI.getState().toast(t('Finish the current workout first.')) }
  return <>
    <h3>{first ? t('I go to a box') : t('Mixed week')}</h3>
    <p className="small muted" style={{ margin: '0 0 14px' }}>{first ? t('Tick the days you go. On those, Home offers to paste the WOD. On the others you choose: weights, WOD, something else or rest.') : t('On box days Home reminds you to paste the WOD. On the others you choose: weights, WOD, something else or rest. Your gym plan and your WOD cycle run side by side, and each goes on only when you train it. A day without training is no failure.')}</p>
    <h4 className="sec">{t('My usual box days')}</h4>
    <Chips label={t('My usual box days')} options={weekOrder(weekStartOf(S)).map(d => ({ value: d, label: t(DAYS[d]) }))} value={d => box.includes(d)}
      onPick={d => setBox(b => (b.includes(d) ? b.filter(x => x !== d) : [...b, d]))} />
    <p className="small dim" style={{ margin: '10px 0 14px' }}>{t('To change a single day, tap it on the week on Home.')}</p>
    <Button variant="primary" onClick={() => run(s => setMixed(s, box))}>{m || first ? t('Save') : t('Use the mixed week')}</Button>
    {m && <><div style={{ height: 8 }} /><Button onClick={() => run(s => endMixed(s))}>{t('Turn it off')}</Button>
      <p className="small dim" style={{ marginTop: 8 }}>{t('The plan you followed before comes back, where you are now.')}</p></>}
  </>
}
const mixedSheet = () => useUI.getState().openSheet(close => <MixedSheet close={close} />)
/** "I go to a box", for who has not met the mixed week: the same days, said as what they are. `done(close)` closes it once saved. */
export const boxDaysSheet = done => useUI.getState().openSheet(close => <MixedSheet first={!wodOf(useStore.getState().S).mix} done={done} close={close} />)

/** Its row on "My plans", and on Plan while it is on. */
export function MixedRow() {
  const S = useStore(s => s.S)
  const m = wodOf(S).mix
  const days = m && weekOrder(weekStartOf(S)).filter(d => m.box.includes(d)).map(d => t(DAYS[d])).join(', ')
  return <Section footer={m ? t('You choose each day on Home. Nothing is planned ahead.') : undefined}>
    <Row icon="shuffle" title={t('Mixed week')} accessory="chevron" onClick={mixedSheet}
      subtitle={!m ? t('Box, weights and WOD in the same week.') : days ? t('On. Box: {0}', days) : t('On. No usual box days.')} />
  </Section>
}
