// What the words of a WOD mean, for somebody who has never been to a box: one sheet with every term,
// opened on the ones that were asked about. And what each block of a session is for, in a line.
import { useUI } from '../../store/useUI.js'
import { t } from '../../lib/i18n.js'
import { EXIDX } from '../../lib/exercises.ts'
import { exerciseDetailSheet } from '../../sheets.jsx'
import Icon from '../Icon.jsx'
import './wod.css'

const TERMS = [
  ['clock', () => t('The kinds of WOD'), [
    ['wod', () => 'WOD', () => t('Workout of the day: the short, hard part of the session. The clock is part of it.')],
    ['amrap', () => 'AMRAP', () => t('As many rounds as possible: repeat the list until the time runs out. Pick a pace you can hold to the end. Your result is the rounds and reps.')],
    ['fortime', () => 'For Time', () => t('All the work in the least time, up to the time cap. Break it into small sets before you have to stop. Your result is the time.')],
    ['scheme', () => '21-15-9', () => t('Rounds that get shorter: 21 reps of every movement, then 15, then 9. The numbers change, the idea does not.')],
    ['emom', () => 'EMOM', () => t('Every minute on the minute: do the reps when each minute starts and rest what is left of it. With less than 10 seconds of rest, do fewer reps.')],
    ['intervals', () => t('Intervals'), () => t('So many seconds of work, so many of rest, changing movement in turn. Try to do the same in every round.')],
    ['tabata', () => 'Tabata', () => t('Intervals of 20 seconds of work and 10 of rest.')],
    ['cap', () => t('Time cap'), () => t('Where a For Time ends even if there is work left. It is not a failure: what you did is saved.')],
    ['bench', () => t('Benchmark'), () => t('A WOD you do again weeks later, exactly the same, to see what changed.')],
  ]],
  ['load', () => t('Weights and effort'), [
    ['rm', () => '1RM', () => t('The most you can lift once with good form. The weights of the bar are a percentage of it. You do not have to test it: the app estimates it from your sets.')],
    ['rpe', () => 'RPE', () => t('How hard a set was, from 1 to 10. RPE 10: not one more rep. RPE 8: you had about 2 left. RPE 7: about 3.')],
    ['deload', () => t('Light week'), () => t('A week with fewer sets and less weight, so your body takes in the work. It is part of the plan, not a step back.')],
  ]],
  ['level', () => t('Level'), [
    ['scaled', () => t('Scaled'), () => t('The same WOD with less weight, fewer reps or an easier movement. It should cost you the same as it costs anybody else.')],
    ['rx', () => 'Rx', () => t('The WOD as it is written, with its weights and its full movements.')],
    ['skill', () => t('Learning'), () => t('A movement you practise apart, without hurry. It does not go into a WOD until you mark it as a yes.')],
  ]],
]

/** The terms behind one WOD, for the sheet to open on. */
export const termsOf = w => [w.mode === 'intervals' && w.work === 20 && w.rest === 10 ? 'tabata' : w.mode, w.scheme && 'scheme', w.bench && 'bench'].filter(Boolean)

function HelpSheet({ focus }) {
  return <>
    <h3 style={{ marginBottom: 12 }}>{t('What the words mean')}</h3>
    {TERMS.map(([id, title, list]) => <section key={id}>
      <h4 className="sec">{title()}</h4>
      <div className="sect-b">{list.map(([k, name, text]) => <details className="wod-week" key={k} open={focus.includes(k)}>
        <summary><span>{name()}</span><Icon name="chevronDown" /></summary>
        <p className="wod-term">{text()}</p>
      </details>)}</div>
    </section>)}
  </>
}
export const wodHelpSheet = (focus = []) => useUI.getState().openSheet(() => <HelpSheet focus={focus} />)

/** A movement's name that opens openGym's own page for it: the animation and the steps. */
export const ExName = ({ id, children }) => (EXIDX[id]
  ? <button type="button" className="wod-ex" aria-haspopup="dialog" onClick={() => exerciseDetailSheet(EXIDX[id])}>{children}</button>
  : <span>{children}</span>)

/** How to go about a WOD, by its clock. */
export const paceText = w => ({
  amrap: t('Start calmer than you feel like and keep the same pace to the end.'),
  fortime: t('Split the reps into small sets from the start, so you never have to stop for long.'),
  emom: t('What is left of each minute is your rest. Keep at least 10 seconds.'),
  intervals: t('Look for the same number of reps in every round.'),
}[w.mode])
