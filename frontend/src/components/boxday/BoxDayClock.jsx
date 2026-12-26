// The clock of a pasted part, the whole screen (lib/boxday/clock.ts decides the times). An AMRAP, an
// EMOM or work and rest show a block at a time with its own list and what comes next; a "for time", all of it and the
// time going up. What it notes is the part's result, the same the page asks for: nothing is written twice.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { t, tn } from '../../lib/i18n.js'
import { fmtNum } from '../../lib/format.ts'
import { fmtClock } from '../../lib/circuit-copy.js'
import { elapsedOf, leftOf, nextWorkAfter, pauseRun, resumeRun, runStep, skipStep, stopRun, tickRun } from '../../lib/circuit.js'
import { boxDone, boxReopen } from '../../lib/box.js'
import { REST_TURN, hasEnd, resultOf, startBoxRun, turnAt, turnsReached } from '../../lib/boxday/clock.ts'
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
import { howTo } from '../wod/BoxClock.jsx'
import { clockText, doseText } from './BoxResults.jsx'
import '../wod/box.css'
import './boxday.css'

// With no letter it is told by its place: a station each in an AMRAP, a round each in an EMOM.
const nameAt = (label, s) => label || t('Round {0}', s.r + s.m + 1)
const words = { work: (nm, s) => (nm === REST_TURN ? t('Rest') : t('Go! {0}', nameAt(nm, s))), rest: (nm, s) => (nm === REST_TURN ? t('Rest') : t('Rest. {0} is next', nameAt(nm, s))), end: () => t('Time!') }
const same = id => id

// With no time that runs out there is nothing for a sleeping phone to ring.
const book = run => (hasEnd(run) || runStep(run)?.k === 'prep' ? bookLock(run, words, same) : disarmRestAlert())

/** The clock kept with the note: `draft.run`, of one of `parts`. It counts while the page is open; asleep, the phone rings. */
export function useBoxRun(draft, setDraft, parts) {
  const live = useRef(draft.run)
  live.current = draft.run
  const [open, setOpen] = useState(!!draft.run)
  const put = (p, run, res) => { live.current = run ? { p, run } : undefined; const kept = live.current; setDraft(d => ({ ...d, run: kept, ...(res ? { res: { ...d.res, [p]: { ...d.res[p], ...res } } } : {}) })) }
  const apply = ({ run, events }, now) => {
    if (!events.length) return
    const { p } = live.current
    put(p, run, parts[p] && resultOf(parts[p], run))
    feedback(run, events, now, words, same)
    if (run.ended) { disarmRestAlert(); setOpen(true) } else book(run)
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
    start(p, part) { unlock(!!useStore.getState().S?.sound); const run = startBoxRun(part); put(p, run); setOpen(true); book(run) },
    pause() { put(live.current.p, pauseRun(live.current.run)); disarmRestAlert() },
    resume() { const run = resumeRun(live.current.run); put(live.current.p, run); book(run) },
    skip() { const now = Date.now(); apply(skipStep(live.current.run, now), now) },
    finish() { const now = Date.now(); apply(boxDone(live.current.run, now), now) },
    // "Finished" tapped by mistake: it was running all along.
    reopen() { const run = boxReopen(live.current.run); put(live.current.p, run, { done: undefined, sec: null }); book(run) },
    // Stopped before the first one began: there is nothing to say of it.
    stop() { const now = Date.now(), r = stopRun(live.current.run, now); if (turnsReached(r.run)) apply(r, now); else clear() },
  }
}

const List = ({ lines, which, unit, title }) => <section className="bx-list" aria-label={title || undefined}>
  {title && <p className="bx-how">{title}</p>}
  <ol className="cp-stations">{lines.filter(l => !l.off).map(l => {
    const dose = [l.move.once ? l.move.notes[0] : '', doseText(l.opt, which), l.kg.length ? l.kg.map(n => fmtNum(n)).join('-') + ' ' + unit : ''].filter(Boolean).join(' · ')
    return <li key={l.key} className="cp-st">{l.id && <Thumb ex={EXIDX[l.id] || { id: l.id, n: l.id }} />}
      <span className="cp-st-m"><span className="cp-st-n">{l.opt.name}</span>{dose && <span className="bx-dose">{dose}</span>}</span></li>
  })}</ol>
</section>

const Score = ({ name, score, set, whole = t('Full rounds') }) => <>
  <p className="bx-how">{name}</p>
  <div className="bx-ask"><span>{whole}</span><Stepper value={score?.rounds ?? 0} min={0} max={200} decimal={false} ariaLabel={whole} onChange={rounds => set({ rounds })} /></div>
  <div className="bx-ask"><span>{t('Reps of the next round')}<small>{t('If you left it halfway')}</small></span><Stepper value={score?.extra ?? 0} min={0} max={999} decimal={false} ariaLabel={t('Reps of the next round')} onChange={extra => set({ extra })} /></div>
</>

/** `plain`: a clock on its own (views/Clocks.jsx), with no list and nothing to ask; `name`, what it is called.
 *  `lines`: linesOf the part. `res`: its result. `scored`: false in a warm-up. `setScore(turn, {rounds, extra})`. */
export default function BoxDayClock({ clock, part, lines, res, setRes, setScore, scored, which, unit, plain, name = '' }) {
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
  const c = part.clock, onoff = c.mode === 'onoff', emom = c.mode === 'every' || onoff, timed = c.mode === 'fortime'
  const scores = res.scores || []
  const n = part.blocks.length
  const block = i => lines[i % n] || []
  const many = !timed && n * c.sets > 1
  const title = i => [part.blocks[i % n].label, part.clock.sets > 1 ? t('Round {0}', Math.floor(i / n) + 1) : ''].filter(Boolean).join(' · ')
  // A block with a "max" is scored by those reps, asked on its line of the page.
  const asks = i => scored && !hasMax(block(i))
  const told = i => scores[i]?.rounds > 0 && <p key={i} className="bx-how">{[many ? title(i) : '', tn('{0} round', '{0} rounds', scores[i].rounds)].filter(Boolean).join(' · ')}</p>
  const score = i => plain ? told(i) : <Score key={i} name={many ? title(i) : timed ? t('How far did you get?') : t('How many did you do?')} whole={c.ladder ? t('Last whole day') : undefined} score={scores[i]} set={x => setScore(i, x)} />
  const step = runStep(run)
  let body
  if (run.ended === 'done' && timed) body = <div className="cp-body cp-ask">
    <h2 className="cp-ready-h">{t('Finished!')}</h2>
    <div className="cp-ask-n">{fmtClock(Math.floor((run.endedAt - run.workFrom) / 1000))}</div>
    <p className="cp-ready-s">{t('Your time')}</p>
    <Button variant="primary" onClick={clock.clear}>{t('Done')}</Button>
    <Button variant="ghost" onClick={clock.reopen}>{t('Not finished yet: keep the clock going')}</Button>
  </div>
  else if (run.ended) body = <div className="cp-body bx-score bday-end">
    <h2 className="cp-ready-h">{run.ended === 'stopped' ? t('Clock stopped') : t('Time!')}</h2>
    {emom ? scored && c.rounds > 1 && <div className="bx-ask"><span>{t('Rounds you did')}</span><Stepper value={res.rounds ?? c.rounds} min={0} max={100} decimal={false} ariaLabel={t('Rounds you did')} onChange={rounds => setRes({ rounds })} /></div>
      : Array.from({ length: timed ? 1 : turnsReached(run) }, (_, i) => i).filter(asks).map(score)}
    <Button variant="primary" onClick={clock.clear}>{t('Done')}</Button>
  </div>
  else if (step) {
    const here = run.stations[step.m], prep = step.k === 'prep', paused = run.paused != null
    // A rest of its own, or a turn of an EMOM to rest in: either way the list is what comes next.
    const rest = step.k === 'rest' || (!prep && !!here.rest), work = !prep && !rest
    const next = emom ? nextWorkAfter(run.cfg, run.stations, run.i) : null
    const i = emom ? here.b : turnAt(part, run)
    const show = !rest ? i : emom ? next && run.stations[next.m].b : i + 1
    const laps = scores[i]?.rounds || 0
    const at = onoff ? step.m + (step.k === 'rest' ? 0 : 1) : run.i, of = onoff ? run.stations.length : run.cfg.count
    const counts = !emom && !timed && asks(i)
    const word = rest ? t('Rest') : prep ? t('Get ready') : timed ? t('For time') : emom ? part.blocks[i].label || (onoff ? t('Work') : 'EMOM') : title(i) || name || 'AMRAP'
    const up = timed && work, ends = hasEnd(run)
    const total = up ? run.cfg.cap : step.sec
    const how = c.ladder ? t('1, then 2-1, up to {0}', c.ladder) : howTo({ mode: 'fortime', scheme: c.scheme, rounds: c.rounds })
    const upNext = b => [t('Up next'), emom ? part.blocks[b].label : title(b), c.caps && fmtClock(c.caps[b])].filter(Boolean).join(' · ')
    const list = (b, head, key) => !plain && <List key={key} lines={block(b)} which={which} unit={unit} title={head} />
    body = <div className={'cp-body cp-run bx bday-clock is-' + (rest ? 'rest' : step.k) + (plain && !counts ? ' is-wide' : '')}>
      <div className="cp-top">
        <button type="button" className="iconbtn" aria-label={t('Close')} onClick={() => setOpen(false)}><Icon name="chevronDown" /></button>
        <span className="cp-top-t">{name || clockText(part.clock, n)}</span>
        <VoiceToggle />
      </div>
      <div className="cp-clock" role="timer" aria-live="off">
        <Ring frac={ends || prep ? ((up ? run.capEndsAt : run.at + total * 1000) - (run.paused ?? now)) / (total * 1000) : 1} phase={rest ? 'rest' : step.k} />
        <div className="cp-clock-in">
          <span className="cp-word">{paused ? t('Paused') : word}</span>
          <span className="cp-time cp-num">{fmtClock(up ? elapsedOf(run, now) : leftOf(run, now))}</span>
          {up && ends && <span className="cp-cap">{t('{0} left on the clock', fmtClock(leftOf(run, now)))}</span>}
          {emom && !prep && <span className="cp-cap">{t('Interval {0} of {1}', at, of)}</span>}
        </div>
      </div>
      <span className="vh" aria-live="polite">{emom && work ? t('Interval {0} of {1}', at, of) : word}</span>
      <div className="bday-side" key={run.i}>
        {rest && counts && score(i)}
        {timed ? part.blocks.map((x, b) => list(b, [x.label, ...x.notes, b ? '' : how].filter(Boolean).join(' · '), b))
          : show != null && list(show, work ? (emom ? t('Now') : t('Repeat until the time is up')) : upNext(show))}
        {emom && work && next && run.stations[next.m].b !== i && (run.stations[next.m].rest ? <p className="bx-how">{t('Up next')} · {t('Rest')}</p> : list(run.stations[next.m].b, upNext(run.stations[next.m].b), 'next'))}
        {work && counts && <div className="bx-laps"><span className="cp-num" aria-live="polite">{laps ? tn('{0} round', '{0} rounds', laps) : t('Counting rounds here is optional')}</span>
        {laps > 0 && <button type="button" className="bx-undo" onClick={() => setScore(i, { rounds: laps - 1 || null })}><Icon name="undo" />{t('Undo')}</button>}</div>}
      </div>
      <div className="cp-ctrl bx-ctrl">
        {paused ? <button type="button" className="cp-side" onClick={clock.resume}><Icon name="play" /><span>{t('Resume')}</span></button>
          : <button type="button" className="cp-side" onClick={clock.pause}><Icon name="pause" /><span>{t('Pause')}</span></button>}
        {up ? <button type="button" className="cp-main" disabled={paused} onClick={clock.finish}><Icon name="check" /><span>{t('Finished')}</span></button>
          : work || (rest && emom) ? work && counts && <button type="button" className="cp-main" disabled={paused} onClick={() => { vibrate(40); setScore(i, { rounds: laps + 1 }) }}><span>{t('+1 round')}</span></button>
          : <button type="button" className="cp-main" disabled={paused} onClick={clock.skip}><Icon name="skipForward" /><span>{t('Go now')}</span></button>}
      </div>
      <button type="button" className="cp-stop" onClick={clock.stop}>{t('Stop the clock')}</button>
    </div>
  }
  return createPortal(<div ref={box} className="cp-screen" role="dialog" aria-modal="true" aria-label={t('Circuit timer')} tabIndex={-1} data-box-clock>{body}</div>, document.body)
}
