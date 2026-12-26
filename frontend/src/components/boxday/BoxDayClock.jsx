// The clock of a pasted AMRAP, the whole screen (lib/boxday/clock.ts decides the times). A block at a
// time with its own list; in the rest, what comes next and how the last one went. The rounds are the
// part's scores, the same the page asks for, so nothing is written twice.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { t, tn } from '../../lib/i18n.js'
import { fmtNum } from '../../lib/format.ts'
import { fmtClock } from '../../lib/circuit-copy.js'
import { leftOf, pauseRun, resumeRun, runStep, skipStep, stopRun, tickRun } from '../../lib/circuit.js'
import { startBoxRun, turnAt, turnsReached } from '../../lib/boxday/clock.ts'
import { hasMax } from '../../lib/boxday/save.ts'
import { EXIDX } from '../../lib/exercises.ts'
import { unlock, vibrate } from '../../lib/sound.js'
import { disarmRestAlert } from '../../lib/rest-alert.js'
import { useWakeLock } from '../../lib/wakelock.js'
import { setOverlayBack } from '../../lib/back.js'
import { useStore } from '../../store/useStore.js'
import { bookLock, countDown, feedback } from '../../store/useCircuit.js'
import { Ring, VoiceToggle, useNow } from '../CircuitPlayer.jsx'
import { Thumb } from '../Media.jsx'
import Icon from '../Icon.jsx'
import { Button, Stepper } from '../ui.jsx'
import { clockText, doseText } from './BoxResults.jsx'
import '../wod/box.css'
import './boxday.css'

const nameAt = (label, r) => label || t('Round {0}', r + 1)
const words = { work: (nm, s) => t('Go! {0}', nameAt(nm, s.r)), rest: (nm, s) => t('Rest. {0} is next', nameAt(nm, s.r)), end: () => t('Time!') }
const same = id => id

/** The clock kept with the note: `draft.run`. It counts while the page is open; asleep, the phone rings. */
export function useBoxRun(draft, setDraft) {
  const live = useRef(draft.run)
  live.current = draft.run
  const [open, setOpen] = useState(!!draft.run)
  const put = (p, run) => { live.current = run ? { p, run } : undefined; setDraft(d => ({ ...d, run: live.current })) }
  const apply = ({ run, events }, now) => {
    if (!events.length) return
    put(live.current.p, run)
    feedback(run, events, now, words, same)
    if (run.ended) { disarmRestAlert(); setOpen(true) } else bookLock(run, words, same)
  }
  const running = !!draft.run && !draft.run.run.ended && draft.run.run.paused == null
  const tick = () => { const run = live.current?.run; if (!run || run.ended || run.paused != null) return; const now = Date.now(); countDown(run, now); apply(tickRun(run, now), now) }
  const beat = useRef(tick)
  beat.current = tick
  useEffect(() => {
    if (!running) return
    const id = setInterval(() => beat.current(), 200)
    return () => clearInterval(id)
  }, [running])
  const clear = () => { if (live.current) { disarmRestAlert(); put(0, null) } setOpen(false) }
  return {
    kept: draft.run, open, running, setOpen, clear,
    start(p, part) { unlock(!!useStore.getState().S?.sound); const run = startBoxRun(part); put(p, run); setOpen(true); bookLock(run, words, same) },
    pause() { put(live.current.p, pauseRun(live.current.run)); disarmRestAlert() },
    resume() { const run = resumeRun(live.current.run); put(live.current.p, run); bookLock(run, words, same) },
    skip() { const now = Date.now(); apply(skipStep(live.current.run, now), now) },
    // Stopped before the first one began: there is nothing to say of it.
    stop() { const now = Date.now(), r = stopRun(live.current.run, now); if (turnsReached(r.run)) apply(r, now); else clear() },
  }
}

const List = ({ lines, which, unit, title }) => <section className="bx-list" aria-label={title}>
  <p className="bx-how">{title}</p>
  <ol className="cp-stations">{lines.filter(l => !l.off).map(l => {
    const dose = [doseText(l.opt, which), l.kg.length ? l.kg.map(n => fmtNum(n)).join('-') + ' ' + unit : ''].filter(Boolean).join(' · ')
    return <li key={l.key} className="cp-st">{l.id && <Thumb ex={EXIDX[l.id] || { id: l.id, n: l.id }} />}
      <span className="cp-st-m"><span className="cp-st-n">{l.opt.name}</span>{dose && <span className="bx-dose">{dose}</span>}</span></li>
  })}</ol>
</section>

const Score = ({ name, score, set }) => <>
  <p className="bx-how">{name}</p>
  <div className="bx-ask"><span>{t('Full rounds')}</span><Stepper value={score?.rounds ?? 0} min={0} max={200} decimal={false} ariaLabel={t('Full rounds')} onChange={rounds => set({ rounds })} /></div>
  <div className="bx-ask"><span>{t('Reps of the next round')}<small>{t('If you left it halfway')}</small></span><Stepper value={score?.extra ?? 0} min={0} max={999} decimal={false} ariaLabel={t('Reps of the next round')} onChange={extra => set({ extra })} /></div>
</>

/** `lines`: linesOf the part. `scored`: false in a warm-up. `setScore(turn, {rounds, extra})`. */
export default function BoxDayClock({ clock, part, lines, scores = [], setScore, scored, which, unit }) {
  const { open, running, setOpen, kept: { run } } = clock
  const now = useNow(open && running)
  const box = useRef(null)
  useWakeLock(open && running)
  useEffect(() => {
    if (!open) return
    const close = () => { setOpen(false); return true }
    const onKey = e => { if (e.key === 'Escape') close() }
    window.addEventListener('keydown', onKey)
    setOverlayBack(close)
    box.current?.focus?.()
    return () => { window.removeEventListener('keydown', onKey); setOverlayBack(null) }
  }, [open, setOpen])
  // Each part starts at its top: scrolled down in A, the rest used to begin out of sight.
  useEffect(() => { if (box.current) box.current.scrollTop = 0 }, [run.i, run.ended])
  if (!open) return null
  const n = part.blocks.length
  const block = i => lines[i % n] || []
  const many = n * part.clock.sets > 1
  const title = i => [part.blocks[i % n].label, part.clock.sets > 1 ? t('Round {0}', Math.floor(i / n) + 1) : ''].filter(Boolean).join(' · ')
  // A block with a "max" is scored by those reps, asked on its line of the page.
  const asks = i => scored && !hasMax(block(i))
  const score = i => <Score key={i} name={many ? title(i) : t('How many did you do?')} score={scores[i]} set={x => setScore(i, x)} />
  const step = runStep(run)
  let body
  if (run.ended) body = <div className="cp-body bx-score bday-end">
    <h2 className="cp-ready-h">{run.ended === 'stopped' ? t('Clock stopped') : t('Time!')}</h2>
    {Array.from({ length: turnsReached(run) }, (_, i) => i).filter(asks).map(score)}
    <Button variant="primary" onClick={clock.clear}>{t('Done')}</Button>
  </div>
  else if (step) {
    const i = turnAt(part, run)
    const rest = step.k === 'rest', work = step.k === 'work', paused = run.paused != null
    const show = rest ? i + 1 : i
    const laps = scores[i]?.rounds || 0
    body = <div className={'cp-body cp-run bx bday-clock is-' + step.k}>
      <div className="cp-top">
        <button type="button" className="iconbtn" aria-label={t('Close')} onClick={() => setOpen(false)}><Icon name="chevronDown" /></button>
        <span className="cp-top-t">{clockText(part.clock, n)}</span>
        <VoiceToggle />
      </div>
      <div className="cp-clock" role="timer" aria-live="off">
        <Ring frac={(run.at + step.sec * 1000 - (run.paused ?? now)) / (step.sec * 1000)} phase={step.k} />
        <div className="cp-clock-in">
          <span className="cp-word">{paused ? t('Paused') : rest ? t('Rest') : work ? title(i) || 'AMRAP' : t('Get ready')}</span>
          <span className="cp-time cp-num">{fmtClock(leftOf(run, now))}</span>
        </div>
      </div>
      <span className="vh" aria-live="polite">{rest ? t('Rest') : work ? title(i) || 'AMRAP' : t('Get ready')}</span>
      <div className="bday-side" key={run.i}>
        {rest && asks(i) && score(i)}
        <List lines={block(show)} which={which} unit={unit} title={work ? t('Repeat until the time is up') : [t('Up next'), title(show)].filter(Boolean).join(' · ')} />
        {work && asks(i) && <div className="bx-laps"><span className="cp-num" aria-live="polite">{laps ? tn('{0} round', '{0} rounds', laps) : t('Counting rounds here is optional')}</span>
        {laps > 0 && <button type="button" className="bx-undo" onClick={() => setScore(i, { rounds: laps - 1 || null })}><Icon name="undo" />{t('Undo')}</button>}</div>}
      </div>
      <div className="cp-ctrl bx-ctrl">
        {paused ? <button type="button" className="cp-side" onClick={clock.resume}><Icon name="play" /><span>{t('Resume')}</span></button>
          : <button type="button" className="cp-side" onClick={clock.pause}><Icon name="pause" /><span>{t('Pause')}</span></button>}
        {work ? asks(i) && <button type="button" className="cp-main" disabled={paused} onClick={() => { vibrate(40); setScore(i, { rounds: laps + 1 }) }}><span>{t('+1 round')}</span></button>
          : <button type="button" className="cp-main" disabled={paused} onClick={clock.skip}><Icon name="skipForward" /><span>{t('Go now')}</span></button>}
      </div>
      <button type="button" className="cp-stop" onClick={clock.stop}>{t('Stop the clock')}</button>
    </div>
  }
  return createPortal(<div ref={box} className="cp-screen" role="dialog" aria-modal="true" aria-label={t('Circuit timer')} tabIndex={-1} data-box-clock>{body}</div>, document.body)
}
