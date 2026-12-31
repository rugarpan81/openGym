// The first question of a new profile: a box, gym, WOD or a plan of one's own (lib/gym/plan.ts askStart). It
// stands in for the app until it is answered, once; every answer can be reached again from Plan.
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { t } from '../lib/i18n.js'
import { markAsked } from '../lib/gym/plan.ts'
import { boxDaysSheet } from '../components/wod/Mixed.jsx'
import BrandLogo from '../components/BrandLogo.jsx'
import Icon from '../components/Icon.jsx'
import { Button } from '../components/ui.jsx'
import '../components/gym/gym.css'

const PICKS = [
  ['box', 'clipboard', () => [t('I go to a box'), t('Paste the WOD of each day and, if you like, train on your own on the others.')]],
  ['/plan/gym/new', 'dumbbell', () => [t('Gym'), t('A plan of 8 weeks for your goal, your days and what you have to train with.')]],
  ['/plan/wod/new', 'kettlebell', () => [t('WOD'), t('Functional training by cycles: strength, skills and a workout of the day.')]],
  ['/plan', 'pencil', () => [t('My own plan'), t('Pick your exercises yourself, or load a plan that is already written.')]],
]

export default function StartAsk() {
  const nav = useNavigate()
  const update = useStore(s => s.update)
  const go = to => { nav(to, { replace: true }); update(s => { markAsked(s) }) }
  return <div className="narrow gym-start">
    <div style={{ display: 'flex', justifyContent: 'center' }}><BrandLogo size={30} /></div>
    <h1 className="t-large">{t('How do you want to train?')}</h1>
    <p>{t('You can change it whenever you like.')}</p>
    {PICKS.map(([to, icon, text]) => { const [title, sub] = text(); return <button key={to} type="button" className="gym-pick" onClick={() => (to === 'box' ? boxDaysSheet(close => { close(); update(s => { markAsked(s) }) }) : go(to))}>
      <Icon name={icon} /><span><b>{title}</b><small>{sub}</small></span><Icon name="chevronRight" className="chev" /></button> })}
    <Button variant="ghost" className="dim" onClick={() => go('/home')}>{t('Not now')}</Button>
  </div>
}
