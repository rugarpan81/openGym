// Home, once a gym plan has run its eight weeks: again, another one, or back to the plan from before.
// While it runs, openGym's own chip on the day's card says where it stands.
import { useNavigate } from 'react-router-dom'
import { useStore } from '../../store/useStore.js'
import { t } from '../../lib/i18n.js'
import { gymNow } from '../../lib/gym/plan.ts'
import { endProgramme, repeatProgramme } from '../../lib/programmes.js'
import Icon from '../Icon.jsx'
import { Button } from '../ui.jsx'
import '../wod/wod.css'

export default function GymCard() {
  const nav = useNavigate()
  const S = useStore(s => s.S)
  const update = useStore(s => s.update)
  const now = gymNow(S)
  if (!now?.done || S.active) return null
  return <div className="card" data-gym-card>
    <div className="card-head"><span className="card-head-g" aria-hidden="true"><Icon name="dumbbell" /></span>
      <div className="card-head-t"><span className="card-head-title">{t('Gym plan finished')}</span>
        <span className="card-head-sub">{t('8 weeks done. A new plan with other exercises is a good next step.')}</span></div></div>
    <div className="wod-acts"><Button variant="primary" onClick={() => nav('/plan/gym/new')}>{t('Make the next one')}</Button>
      <div className="wod-duo"><Button size="sm" variant="tinted" onClick={() => update(s => { repeatProgramme(s) })}>{t('Run it again')}</Button>
        <Button size="sm" onClick={() => update(s => { endProgramme(s) })}>{t('Back to my plan')}</Button></div></div>
  </div>
}
