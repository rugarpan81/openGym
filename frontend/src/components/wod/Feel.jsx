// "How did it go?" after a session of a WOD cycle, one tap and never required, and what the app
// proposes from the answers. What each answer moves is in lib/wod/adapt.ts.
import { useStore } from '../../store/useStore.js'
import { t, tn } from '../../lib/i18n.js'
import { fmtNum } from '../../lib/format.ts'
import Icon from '../Icon.jsx'
import { Button } from '../ui.jsx'
import { wodOf, adaptNow, answerAsk, saveFeel, slotKey } from '../../lib/wod/cycle.ts'
import { STEP } from '../../lib/wod/adapt.ts'
import { liftName, pick } from '../../lib/wod/names.ts'
import { BENCH, attemptOf, attempts, beforeOf, gain } from '../../lib/wod/bench.ts'
import { fmtClock } from '../../lib/circuit-copy.js'
import './wod.css'

const feels = () => [
  { v: 1, label: t('Easy'), hint: t('Plenty left. The next one can ask for more.') },
  { v: 2, label: t('About right'), hint: t('Hard work, as it should be.') },
  { v: 3, label: t('Tough'), hint: t('Harder than it should have been.') },
  { v: 4, label: t('Too much'), hint: t('You could not keep up with it, or had to cut it short.') },
]

/** The four answers for workout `wid`. Tapping the one that is on takes it back. */
export function FeelPicker({ wid }) {
  const S = useStore(s => s.S)
  const update = useStore(s => s.update)
  const cur = wodOf(S).feels[String(wid)] ?? null
  const list = feels()
  return <div className="wod-feel" data-wod-feel>
    <h4 className="sec" id={'feel-' + wid}>{t('How did it go?')}</h4>
    <div className="wod-feels" role="group" aria-labelledby={'feel-' + wid}>
      {list.map(f => <button key={f.v} type="button" className={'chip nocap' + (cur === f.v ? ' on' : '')} aria-pressed={cur === f.v}
        onClick={() => update(s => { saveFeel(s, wid, cur === f.v ? null : f.v) })}>{f.label}</button>)}
    </div>
    <p className="small muted" aria-live="polite">{list.find(f => f.v === cur)?.hint || t('Optional. The next weights and WODs follow it.')}</p>
  </div>
}

/** A benchmark's result: "12 rounds + 7", "9:42", "Time cap, 80% done". */
export const scoreText = x => (x.mode === 'amrap' ? tn('{0} round', '{0} rounds', x.rounds) + (x.extra > 0 ? ' + ' + x.extra : '')
  : x.sec != null ? fmtClock(x.sec) : t('Time cap, {0}% done', Math.floor(x.share * 100)))
/** Against the same one before (lib/wod/bench.ts gain). */
export function gainText(g) {
  if (g.by === 0) return t('the same as last time')
  if (g.in === 'way') return g.by > 0 ? t('better than last time') : t('less than last time')
  const n = Math.abs(g.by)
  return g.in === 'sec' ? (g.by > 0 ? t('{0} faster than last time', fmtClock(n)) : t('{0} slower than last time', fmtClock(n)))
    : g.by > 0 ? tn('{0} rep more than last time', '{0} reps more than last time', n) : tn('{0} rep less than last time', '{0} reps less than last time', n)
}
/** A benchmark just finished, against the time before. The result alone is on the summary already. */
function TestResult({ w }) {
  const S = useStore(s => s.S)
  const { tests } = wodOf(S)
  const x = attemptOf(w, tests)
  if (!x) return null
  const was = beforeOf(attempts(S, tests), x)
  if (!was) return null
  return <p className="wod-note" data-wod-test><Icon name="flag" /><span><b>{pick(BENCH[x.k])}: {scoreText(x)}</b> · {gainText(gain(x, was))}</span></p>
}
/** The same on the summary of a workout just finished, when it was a cycle's. */
export function WodFeel({ w }) {
  if (!w) return null
  return <><TestResult w={w} /><AskFeel w={w} /></>
}
function AskFeel({ w }) {
  const ours = [].concat(w?.routineIds ?? w?.routineId ?? []).some(id => String(id).startsWith('wod-'))
  return ours && w.id != null ? <FeelPicker wid={w.id} /> : null
}

/** What the app would change but does not without a yes: a light week, a lift past its 5 %. */
export function WodAsks() {
  const S = useStore(s => s.S)
  const update = useStore(s => s.update)
  const w = wodOf(S)
  const c = w.cycle
  if (!c || c.paused) return null
  const begun = c.plan[c.w].some((_, i) => c.state[slotKey(c.w, i)])
  return adaptNow(S, w).asks.map(a => {
    const light = a.kind === 'light'
    const text = light ? (begun ? t('Two of your last three sessions were too much. Make the rest of this week light?') : t('Two of your last three sessions were too much. Make this week a light one?'))
      : a.dir > 0 ? t('{0} is still easy. Add another {1}%?', liftName(a.k), fmtNum(STEP)) : t('{0} is still too much. Take off another {1}%?', liftName(a.k), fmtNum(STEP))
    const say = yes => update(s => { answerAsk(s, a.id, yes) })
    return <div className="wod-ask" key={a.id} data-wod-ask={a.kind}>
      <p className="wod-note"><Icon name={light ? 'bed' : 'barbell'} /><span>{text}</span></p>
      <div className="wod-duo">
        <Button size="sm" variant="tinted" onClick={() => say(true)}>{light ? t('Make it light') : a.dir > 0 ? t('Add it') : t('Take it off')}</Button>
        <Button size="sm" variant="ghost" onClick={() => say(false)}>{light ? t('Keep it as it is') : t('Stay here')}</Button>
      </div>
    </div>
  })
}
