// The fixed ways in from Home: the box's session, the clocks and, once there is a plan, another one.
// The first two say so when there is something noted, or a clock on.
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { t } from '../../lib/i18n.js'
import { loadDraft } from '../../lib/boxday/save.ts'
import { loadClocks } from '../../lib/clocks.ts'
import { Row } from '../ui.jsx'
import { createPlanSheet } from '../CreatePlan.jsx'

export default function BoxLink({ plans }) {
  const nav = useNavigate()
  const [waiting] = useState(() => !!loadDraft())
  const [on] = useState(() => !!loadClocks().run)
  return <div className="sect-b" style={{ marginBottom: 12 }} data-box-link>
    <Row icon="clipboard" title={t('My box’s WOD')} subtitle={waiting ? t('Noted. Add how it went when you finish.') : t('Paste it and note how it went.')} accessory="chevron" onClick={() => nav('/plan/box')} />
    <Row icon="stopwatch" title={t('Clocks')} subtitle={on ? t('There is one on. Tap to go back to it.') : t('AMRAP, EMOM, for time, Tabata and more.')} accessory="chevron" onClick={() => nav('/clocks')} />
    {plans && <Row icon="calendar" title={t('Create plan')} subtitle={t('Gym, WOD, your own or a programme.')} accessory="chevron" onClick={createPlanSheet} />}
  </div>
}
