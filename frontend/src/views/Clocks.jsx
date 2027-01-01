// The clocks on their own (/clocks): pick one, set it, start it. The screen that counts is the one of a
// box's session (components/boxday/BoxDayClock.jsx); what they are made of, lib/clocks.ts.
import { useEffect, useState } from 'react'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t } from '../lib/i18n.js'
import { fmtClock } from '../lib/circuit-copy.js'
import { FIELDS, KINDS, keepClocks, loadClocks, partOf, settingsOf } from '../lib/clocks.ts'
import { lengthOf } from '../lib/boxday/read.ts'
import { loadDraft } from '../lib/boxday/save.ts'
import { Button, Row, Section, Stepper } from '../components/ui.jsx'
import { Chips, Head } from '../components/wod/parts.jsx'
import { clockText } from '../components/boxday/BoxResults.jsx'
import BoxDayClock, { useBoxRun } from '../components/boxday/BoxDayClock.jsx'
import '../components/wod/wod.css'

const nameOf = k => ({ amrap: 'AMRAP', fortime: t('For time'), emom: 'EMOM', onoff: t('Work and rest'), tabata: 'Tabata', countdown: t('Countdown') }[k])
const whatOf = k => ({
  amrap: t('As many rounds as you can before the time runs out.'),
  fortime: t('The time goes up until you finish. With 0 there is no limit.'),
  emom: t('A beep starts each turn. What is left of it is your rest.'),
  onoff: t('Work and rest take turns, each with its own length.'),
  tabata: t('20 seconds of work and 10 of rest, 8 times.'),
  countdown: t('Down to zero, and it beeps.'),
}[k])

export default function Clocks() {
  const toast = useUI(s => s.toast)
  const [st, setSt] = useState(loadClocks)
  useEffect(() => { keepClocks(st) }, [st])
  const parts = KINDS.map(k => partOf(k, st.cfg))
  const clock = useBoxRun(st, setSt, parts, KINDS.map(nameOf))
  const on = clock.kept, p = on ? on.p : KINDS.indexOf(st.kind), kind = KINDS[p], part = parts[p]
  const values = settingsOf(kind, st.cfg), total = lengthOf(part)
  const set = (id, v) => setSt(d => ({ ...d, cfg: { ...d.cfg, [kind]: { ...values, [id]: v } } }))
  const start = () => {
    // They share the phone's alarm, so only one counts at a time.
    if (useStore.getState().S.active) toast(t('Finish the current workout first.'))
    else if (loadDraft()?.run) toast(t('The clock of your box’s WOD is on. Finish it first.'))
    else { setSt(d => ({ ...d, res: {} })); clock.start(p, part) }
  }
  const setScore = (i, x) => setSt(d => { const old = d.res[p]?.scores || []; return { ...d, res: { ...d.res, [p]: { scores: Array.from({ length: Math.max(i + 1, old.length) }, (_, k) => (k === i ? { ...old[k], ...x } : old[k] || {})) } } } })
  return <div className="narrow">
    <Head title={t('Clocks')} sub={t('To use them on their own. Nothing is saved to your history.')} back="/home" />
    {!on && <Section><Chips label={t('Clocks')} options={KINDS.map(k => ({ value: k, label: nameOf(k) }))} value={k => k === kind} onPick={k => setSt(d => ({ ...d, kind: k }))} /></Section>}
    <Section title={nameOf(kind)} footer={whatOf(kind)}>
      {!on && FIELDS[kind].filter(f => !f.needs || values[f.needs] > 1).map(f => <Row key={f.id} title={t(f.label)}>
        <Stepper value={values[f.id]} min={f.min} max={f.max} step={f.step} decimal={false} display={f.clock ? fmtClock(values[f.id]) : undefined} ariaLabel={t(f.label)} onChange={v => set(f.id, v)} /></Row>)}
      {(on || kind !== 'countdown') && <Row title={kind === 'countdown' ? t('Time') : clockText(part.clock, part.blocks.length)} value={total ? t('{0} in all', fmtClock(total)) : null} />}
    </Section>
    <div className="wod-acts"><Button variant="primary" icon="stopwatch" onClick={() => (on ? clock.setOpen(true) : start())}>{on ? t('Back to the clock') : t('Start the clock')}</Button>
      {on && <Button onClick={clock.clear}>{t('Stop the clock')}</Button>}</div>
    {on && <BoxDayClock clock={clock} part={part} lines={[]} res={st.res[p] || {}} setScore={setScore} scored={kind === 'amrap'} name={kind === 'countdown' ? nameOf(kind) : ''} plain />}
  </div>
}
