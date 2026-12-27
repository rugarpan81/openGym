// The one screen every running clock has: a warm-up or circuit (CircuitPlayer.jsx), a WOD in box mode
// (BoxClock.jsx), a pasted part and a clock on its own (boxday/BoxDayClock.jsx). Each says what it counts;
// how large the time is, and where things go with the phone upright or on its side, is only here and in box.css.
import { t } from '../../lib/i18n.js'
import { Ring, VoiceToggle } from '../CircuitPlayer.jsx'
import Icon from '../Icon.jsx'
import './box.css'

/** `caps`: the small lines under the time. `side`: what goes with it (a list, a drawing). `say`: what a screen
 *  reader hears. `wide`: nothing beside it. `three`: two buttons besides Pause. `c`: {pause, resume, stop}. */
export default function ClockFace({ phase, title, close, frac, paused, word, time, caps = [], say = word, side, wide, three, c, children }) {
  return <div className={'cp-body cp-run bx is-' + phase + (wide ? ' is-wide' : '') + (time.length > 5 ? ' is-long' : '')}>
    <div className="cp-top">
      <button type="button" className="iconbtn" aria-label={t('Close')} onClick={close}><Icon name="chevronDown" /></button>
      <span className="cp-top-t">{title}</span>
      <VoiceToggle />
    </div>
    <div className="cp-clock" role="timer" aria-live="off">
      <Ring frac={frac} phase={phase} />
      <div className="cp-clock-in">
        <span className="cp-word">{paused ? t('Paused') : word}</span>
        <span className="cp-time cp-num">{time}</span>
        {caps.filter(Boolean).map((x, k) => <span key={k} className="cp-cap">{x}</span>)}
      </div>
    </div>
    {/* A screen reader hears the step change, not every second. */}
    <span className="vh" aria-live="polite">{say}</span>
    {side}
    <div className={'cp-ctrl' + (three ? '' : ' bx-ctrl')}>
      {paused ? <button type="button" className="cp-side" onClick={() => c.resume()}><Icon name="play" /><span>{t('Resume')}</span></button>
        : <button type="button" className="cp-side" onClick={() => c.pause()}><Icon name="pause" /><span>{t('Pause')}</span></button>}
      {children}
    </div>
    <button type="button" className="cp-stop" onClick={() => c.stop()}>{t('Stop the clock')}</button>
  </div>
}
