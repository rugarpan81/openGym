// One plan at a time (lib/wod/cycle.ts stepAside): the WOD cycle's card on "My plans", the plan it
// has on hold, and the question before one plan takes the place of another.
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t } from '../lib/i18n.js'
import { confirmSheet } from '../sheets.jsx'
import { programmeById, programmeStatus } from '../lib/programmes.js'
import { asideOf, pauseCycle, progressOf, resumeCycle, stepAside, wodOf } from '../lib/wod/cycle.ts'
import { goalName } from '../lib/wod/names.ts'
import { Button, Row } from './ui.jsx'

const S = () => useStore.getState().S
const update = f => useStore.getState().update(f)
export const cycleRuns = s => { const c = wodOf(s).cycle; return !!c && !c.paused }

/** Goes on with a paused cycle, then `then`. Asks first when a programme would be put on hold. */
export function goOnCycle(then) {
  const go = () => { if (wodOf(S()).cycle?.paused) update(s => { resumeCycle(s) }); then?.() }
  const st = wodOf(S()).cycle?.paused && !wodOf(S()).mix && programmeStatus(S())
  if (!st || st.done) { go(); return }
  confirmSheet({
    title: t('Go on with the cycle'), confirmText: t('Go on with the cycle'), onConfirm: go,
    message: t('“{0}” goes on hold and waits for you. Everything you logged stays.', st.programme.name || t('Programme')),
  })
}

/** Puts the cycle on hold, then `then` on the same draft. A workout in progress goes first. */
export function insteadOfCycle(then) {
  let ok = false
  update(s => { ok = stepAside(s); if (ok) then?.(s) })
  if (!ok) useUI.getState().toast(t('Finish the current workout first.'))
  return ok
}

export function CycleCard() {
  const nav = useNavigate()
  const doc = useStore(s => s.S)
  const c = wodOf(doc).cycle
  if (!c) return null
  const p = progressOf(c)
  return <div className="card prog-run" data-cycle-card>
    <div className="row between" style={{ gap: 8 }}>
      <div style={{ minWidth: 0 }}>
        <div className="lbl2">{c.paused ? t('Paused') : t('Running now')}</div>
        <div className="ttl prog-name">{t('WOD cycle')} · {goalName(c.goal)}</div>
      </div>
      <span className={'tag' + (c.paused ? '' : ' acc')}>{t('Week {0} of {1}', c.w + 1, c.weeks)}</span>
    </div>
    <div className="prog-bar" aria-hidden="true"><span style={{ width: `${(p.done / p.total) * 100}%` }} /></div>
    <div className="small dim" style={{ marginTop: 6 }}>{t('{0} of {1} sessions done', p.done, p.total)}</div>
    <div className="prog-actions">
      <Button size="sm" variant="tinted" icon="kettlebell" onClick={() => nav('/plan/wod')}>{t('Open the cycle')}</Button>
      {c.paused ? <Button size="sm" variant="tinted" icon="play" disabled={!!doc.active} onClick={() => goOnCycle()}>{t('Go on with the cycle')}</Button>
        : <Button size="sm" icon="pause" disabled={!!doc.active} onClick={() => update(s => { pauseCycle(s) })}>{t('Pause')}</Button>}
    </div>
  </div>
}

/** The plan the cycle put aside: a tap goes back to it, where it was. */
export function AsideRow() {
  const doc = useStore(s => s.S)
  const own = asideOf(doc)
  if (!own) return null
  const name = (own.programme && programmeById(doc, own.programme.id)?.name) || t('Your plan from before')
  return <Row icon="calendar" title={name} subtitle={t('On hold. Tap to go back to it.')} accessory="chevron" onClick={() => confirmSheet({
    title: t('Go back to “{0}”?', name), confirmText: t('Go back to this plan'),
    message: t('Your WOD cycle is paused and waits for you. Everything you logged stays.'), onConfirm: () => { insteadOfCycle() },
  })} />
}
