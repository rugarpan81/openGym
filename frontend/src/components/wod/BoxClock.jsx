// The clock the way a box runs it (lib/box.js): the time as large as it goes, the whole WOD under it,
// and one button. The result is asked for when it ends. CircuitPlayer.jsx shows these in its screen.
import { useState } from 'react'
import { useCircuit } from '../../store/useCircuit.js'
import { t, tn } from '../../lib/i18n.js'
import { fmtNum } from '../../lib/format.ts'
import { viewRow, exUnitOf } from '../../lib/ex-unit.js'
import { runStep, leftOf, elapsedOf } from '../../lib/circuit.js'
import { boxAsk, ranOut, repsMax, roundsMax, spread } from '../../lib/box.js'
import { circuitLine, fmtClock, modeName } from '../../lib/circuit-copy.js'
import { EXIDX } from '../../lib/exercises.ts'
import { Ring, VoiceToggle, nameOf, targetLine, useNow } from '../CircuitPlayer.jsx'
import { Thumb } from '../Media.jsx'
import Icon from '../Icon.jsx'
import { Button, Stepper } from '../ui.jsx'
import './box.css'

const sideOf = s => (s.side ? (s.side === 'L' ? t('Left') : t('Right')) : '')
/** How the list is to be done: "Repeat until the time is up", "5 rounds of", "21-15-9 of". */
export const howTo = cfg => (cfg.mode === 'amrap' ? t('Repeat until the time is up') : cfg.scheme ? t('{0} reps of', cfg.scheme.join('-')) : cfg.rounds > 1 ? t('{0} rounds of', cfg.rounds) : t('Once through, in this order'))

function List({ S, run }) {
  return <section className="bx-list" aria-label={t('The WOD')}>
    <p className="bx-how">{howTo(run.cfg)}</p>
    <ol className="cp-stations">{run.stations.map((s, m) => {
      const load = s.w > 0 ? `${fmtNum(viewRow(S, s.id, { w: s.w }).w)} ${exUnitOf(S, s.id)}` : ''
      // With a scheme the reps are in the line above, for every movement counted in reps.
      const dose = s.mode === 'reps' ? [run.cfg.scheme ? '' : tn('{0} rep', '{0} reps', s.reps), load].filter(Boolean).join(' · ') : [targetLine(S, s), sideOf(s)].filter(Boolean).join(' · ')
      return <li key={m} className="cp-st"><Thumb ex={EXIDX[s.id] || { id: s.id, n: s.id }} />
        <span className="cp-st-m"><span className="cp-st-n">{nameOf(s.id)}</span>{dose && <span className="bx-dose">{dose}</span>}</span></li>
    })}</ol>
  </section>
}

export function BoxRunning({ S, run, close }) {
  const now = useNow(run.paused == null)
  const c = useCircuit.getState()
  const step = runStep(run)
  if (!step) return null
  const prep = step.k === 'prep'
  const amrap = run.cfg.mode === 'amrap'
  const left = leftOf(run, now)
  const laps = run.laps?.length || 0
  const end = prep ? run.at + step.sec * 1000 : run.capEndsAt
  const frac = (end - (run.paused ?? now)) / ((prep ? step.sec : run.cfg.cap) * 1000)
  const paused = run.paused != null
  return <div className={'cp-body cp-run bx is-' + (prep ? 'prep' : 'work')}>
    <div className="cp-top">
      <button type="button" className="iconbtn" aria-label={t('Close')} onClick={close}><Icon name="chevronDown" /></button>
      <span className="cp-top-t">{circuitLine(run.cfg)}</span>
      <VoiceToggle />
    </div>
    <div className="cp-clock" role="timer" aria-live="off">
      <Ring frac={frac} phase={prep ? 'prep' : 'work'} />
      <div className="cp-clock-in">
        <span className="cp-word">{paused ? t('Paused') : prep ? t('Get ready') : modeName(run.cfg)}</span>
        <span className="cp-time cp-num">{fmtClock(prep || amrap ? left : elapsedOf(run, now))}</span>
        {!prep && !amrap && <span className="cp-cap">{t('{0} left on the clock', fmtClock(left))}</span>}
      </div>
    </div>
    <List S={S} run={run} />
    {!prep && amrap && <div className="bx-laps"><span className="cp-num" aria-live="polite">{laps ? tn('{0} round', '{0} rounds', laps) : t('Counting rounds here is optional')}</span>
      {laps > 0 && <button type="button" className="bx-undo" onClick={() => c.unlap()}><Icon name="undo" />{t('Undo')}</button>}</div>}
    <div className="cp-ctrl bx-ctrl">
      {paused ? <button type="button" className="cp-side" onClick={() => c.resume()}><Icon name="play" /><span>{t('Resume')}</span></button>
        : <button type="button" className="cp-side" onClick={() => c.pause()}><Icon name="pause" /><span>{t('Pause')}</span></button>}
      <button type="button" className="cp-main" disabled={paused} onClick={() => (prep || !amrap ? c.done() : c.lap())}>
        {(prep || !amrap) && <Icon name={prep ? 'skipForward' : 'check'} />}<span>{prep ? t('Go now') : amrap ? t('+1 round') : t('Finished')}</span></button>
    </div>
    <button type="button" className="cp-stop" onClick={() => c.stop()}>{t('Stop the clock')}</button>
  </div>
}

function Time({ run }) {
  const c = useCircuit.getState()
  return <div className="cp-body cp-ask">
    <h2 className="cp-ready-h">{t('Finished!')}</h2>
    <div className="cp-ask-n">{fmtClock((run.endedAt - run.workFrom) / 1000)}</div>
    <p className="cp-ready-s">{t('Your time')}</p>
    <Button variant="primary" onClick={() => c.answer()}>{t('Save')}</Button>
    <Button variant="ghost" onClick={() => c.reopen()}>{t('Not finished yet: keep the clock going')}</Button>
  </div>
}

function Score({ run }) {
  const most = roundsMax(run)
  const [rounds, setRounds] = useState(Math.min(most, run.laps?.length || 0))
  const [reps, setReps] = useState(0)
  const max = repsMax(run, rounds)
  const extra = Math.min(reps, max)
  const amrap = run.cfg.mode === 'amrap'
  const reach = spread(run, rounds, extra)
  // A tap on a movement counts the reps up to the end of it.
  const upTo = m => reach.slice(0, m + 1).reduce((n, x) => n + x.of, 0)
  return <div className="cp-body bx-score">
    <h2 className="cp-ready-h">{run.ended === 'cap' ? t('Time!') : t('Clock stopped')}</h2>
    <p className="cp-ready-s">{amrap ? t('How many did you do?') : t('How far did you get?')}</p>
    {most > 0 && <div className="bx-ask"><span>{t('Full rounds')}{!amrap && <small>{t('of {0}', run.cfg.rounds)}</small>}</span>
      <Stepper value={rounds} min={0} max={most} decimal={false} ariaLabel={t('Full rounds')} onChange={v => { setRounds(v); setReps(0) }} /></div>}
    {max > 0 && <div className="bx-ask"><span>{most > 0 ? t('Reps of the next round') : t('Reps')}<small>{t('If you left it halfway')}</small></span>
      <Stepper value={extra} min={0} max={max} decimal={false} ariaLabel={t('Reps of the next round')} onChange={setReps} /></div>}
    {max > 0 && <div className="bx-reach"><p className="bx-how">{t('Or tap the last movement you finished')}</p>
      <ol className="cp-stations">{reach.map(x => <li key={x.m}>
        <button type="button" className="cp-st" disabled={!x.of || upTo(x.m) > max} aria-pressed={x.full} onClick={() => setReps(upTo(x.m) === extra ? 0 : upTo(x.m))}>
          <span className="cp-st-n">{nameOf(run.stations[x.m].id)}</span>
          <span className={'cp-num bx-got' + (x.full ? ' on' : '')}>{x.of ? t('{0} of {1}', x.reps, x.of) : ''}{x.full && <Icon name="check" />}</span>
        </button></li>)}</ol></div>}
    <Button variant="primary" onClick={() => useCircuit.getState().answer({ rounds, reps: extra })}>{t('Save')}</Button>
  </div>
}

function Missed({ run }) {
  const [list, setList] = useState(null)
  const c = useCircuit.getState()
  if (!list) return <div className="cp-body cp-ask">
    <h2 className="cp-ready-h">{t('Did you get through every interval?')}</h2>
    <p className="cp-ready-s">{circuitLine(run.cfg)}</p>
    <Button variant="primary" onClick={() => c.answer()}>{t('Yes, all of them')}</Button>
    <Button variant="tinted" onClick={() => setList([])}>{t('No, I missed some')}</Button>
  </div>
  const flip = i => setList(l => (l.includes(i) ? l.filter(x => x !== i) : [...l, i]))
  return <div className="cp-body bx-score">
    <h2 className="cp-ready-h">{t('Which ones did you miss?')}</h2>
    <p className="cp-ready-s">{t('Tap the ones you did not complete.')}</p>
    <div className="bx-miss">{ranOut(run).map(x => <button key={x.i} type="button" className={list.includes(x.i) ? 'on' : ''} aria-pressed={list.includes(x.i)} onClick={() => flip(x.i)}>
      <b className="cp-num">{x.i}</b><span>{nameOf(run.stations[x.m]?.id)}</span></button>)}</div>
    <Button variant="primary" onClick={() => c.answer({ missed: list })}>{t('Save')}</Button>
  </div>
}

/** The result of a run that ended, whichever of the three it is. */
export function BoxAsk({ run }) {
  const kind = boxAsk(run)
  return kind === 'time' ? <Time run={run} /> : kind === 'score' ? <Score run={run} /> : kind === 'missed' ? <Missed run={run} /> : null
}
