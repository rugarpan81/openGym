// The way in from Home: one row, which says so when there is a session noted and not saved yet.
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { t } from '../../lib/i18n.js'
import { loadDraft } from '../../lib/boxday/save.ts'
import { Row } from '../ui.jsx'

export default function BoxLink() {
  const nav = useNavigate()
  const [waiting] = useState(() => !!loadDraft())
  return <div className="sect-b" style={{ marginBottom: 12 }} data-box-link>
    <Row icon="clipboard" title={t('My box’s WOD')} subtitle={waiting ? t('Noted. Add how it went when you finish.') : t('Paste it and note how it went.')} accessory="chevron" onClick={() => nav('/plan/box')} />
  </div>
}
