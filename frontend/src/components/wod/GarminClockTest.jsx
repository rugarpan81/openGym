// Settings → Garmin: the first try of our own clock on the wrist (garmin-wod/). Sends two minutes to it and says what
// Garmin Connect answered.
import { useState } from 'react'
import { t } from '../../lib/i18n.js'
import { Section, Row } from '../ui.jsx'

const WAIT = 20000
export default function GarminClockTest({ api, wait = WAIT }) {
  const [said, setSaid] = useState('')
  const go = async () => {
    setSaid(t('Sending…'))
    const clock = { from: Date.now(), title: 'openGym WOD', s: [120], k: [1], n: [0], names: [''] }
    const answer = await Promise.race([api('garminClock', { json: JSON.stringify(clock) }), new Promise(r => setTimeout(() => r({ status: 'NO_ANSWER' }), wait))])
    setSaid(answer?.status === 'SUCCESS' ? t('Sent. Look at your watch.') : t('It did not get there: {0}', answer?.status || 'NO_LINK'))
  }
  return <Section title={t('WOD clock on the watch (trial)')} footer={said || t('With the openGym WOD app open on your Garmin, this starts a two-minute countdown on it.')}>
    <Row icon="timer" iconTint="var(--orange)" accessory="chevron" title={t('Send a countdown')} onClick={go} />
  </Section>
}
