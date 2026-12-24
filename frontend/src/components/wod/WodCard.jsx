// The cycle on Home: where it stands, today's session, and the two moments that need a word (a
// week finished early, a cycle finished). Without a cycle, one line that offers to make one.
import { useNavigate } from 'react-router-dom'
import { useStore } from '../../store/useStore.js'
import { t, tn } from '../../lib/i18n.js'
import { fmtDate, todayISO } from '../../lib/format.ts'
import { queueOf } from '../../lib/queue.ts'
import Icon from '../Icon.jsx'
import { Button } from '../ui.jsx'
import { wodOf, openSlots, progressOf, startWeekNow, cycleCtx, resumeCycle } from '../../lib/wod/cycle.ts'
import { goalName, sessionTitle } from '../../lib/wod/names.ts'
import { wodToday } from '../../lib/wod/routine.ts'
import { wodSessionSheet } from './SessionSheet.jsx'
import { WodAsks } from './Feel.jsx'
import { whyText } from './Next.jsx'
import { nextCycle } from '../../lib/wod/next.ts'
import { gymNow } from '../../lib/gym/plan.ts'
import './wod.css'

export default function WodCard() {
  const nav = useNavigate()
  const S = useStore(s => s.S)
  const update = useStore(s => s.update)
  const w = wodOf(S)
  const c = w.cycle
  const today = todayISO()
  if (!c) {
    const last = w.past[0]
    const fresh = last && last.endedOn >= today
    // Following a gym plan: no offer to swap it for something else on every visit.
    if (!fresh && gymNow(S)) return null
    const say = fresh ? nextCycle(S, w, today) : null
    return <div className="card" data-wod-card>
      <div className="card-head"><span className="card-head-g" aria-hidden="true"><Icon name="kettlebell" /></span>
        <div className="card-head-t"><span className="card-head-title">{fresh && last.done === last.total ? t('Cycle finished') : t('WOD cycle')}</span>
          <span className="card-head-sub">{fresh ? t('{0} of {1} sessions done. Your own plan is back.', last.done, last.total) : t('4 to 12 weeks written for your kit, your level and your time.')}</span></div></div>
      {say && <p className="wod-note" style={{ margin: '12px 0 0' }}><Icon name="lightbulb" /><span>{say.why.map(whyText).join(' ')}</span></p>}
      <div className="wod-acts"><Button variant="tinted" onClick={() => nav('/plan/wod/new')}>{fresh ? t('Make the next one') : t('Make my cycle')}</Button></div>
    </div>
  }
  const open = openSlots(c)
  const next = open[0]
  // By the name its routine has below: a WOD trimmed today is called by what is left of it.
  const titleOf = s => sessionTitle({ ...s, wod: wodToday(s, cycleCtx(S, w, s.kit || w.kit)) })
  const p = progressOf(c)
  const waits = (queueOf(S)?.startsOn || today) > today
  return <div className="card" data-wod-card>
    <button type="button" className="card-head card-head-main card-head-toggle" onClick={() => nav('/plan/wod')}>
      <span className="card-head-g" aria-hidden="true"><Icon name="kettlebell" /></span>
      <span className="card-head-t"><span className="card-head-title">{goalName(c.goal)} · {t('Week {0} of {1}', c.w + 1, c.weeks)}</span>
        <span className="card-head-sub">{c.paused ? t('Paused since {0}', fmtDate(c.paused)) : waits ? t('Last week is done. The next one starts on Monday or when you say.') : tn('{0} session left this week', '{0} sessions left this week', open.length)}</span></span>
      <Icon name="chevronRight" className="chev" />
    </button>
    <div className="wod-bar" role="img" aria-label={t('{0} of {1} sessions done', p.done, p.total)}><i style={{ width: `${(p.done / p.total) * 100}%` }} /></div>
    {!S.active && <WodAsks />}
    {!S.active && next != null && <div className="wod-acts">
      {c.paused ? <Button variant="tinted" icon="play" onClick={() => update(s => { resumeCycle(s) })}>{t('Go on with the cycle')}</Button>
        : waits ? <Button variant="tinted" onClick={() => update(s => { startWeekNow(s) })}>{t('Start the next week now')}</Button>
        : <Button variant="primary" icon="play" onClick={() => wodSessionSheet(next)}>{titleOf(c.plan[c.w][next])}</Button>}
    </div>}
  </div>
}
