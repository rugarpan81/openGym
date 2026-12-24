// The two pieces the WOD screens and the gym wizard are both made of.
import { useNavigate } from 'react-router-dom'
import { t } from '../../lib/i18n.js'
import Icon from '../Icon.jsx'
import './wod.css'

/** The header of a screen: its way back, its name, a line under it. `onBack` stays on the page. */
export function Head({ title, sub, back, onBack, right }) {
  const nav = useNavigate()
  return <div className="hdr">
    <button className="iconbtn" data-back={onBack ? undefined : back} onClick={onBack || (() => nav(back))} aria-label={t('Back')}><Icon name="chevronLeft" /></button>
    <div style={{ flex: 1, margin: '0 12px', minWidth: 0 }}><h1>{title}</h1>{sub && <div className="sub">{sub}</div>}</div>
    {right}
  </div>
}
export const Chips = ({ options, value, onPick, label }) => <div className="wod-chips" role="group" aria-label={label}>
  {options.map(o => <button key={o.value} type="button" className={'chip nocap' + (value(o.value) ? ' on' : '')} aria-pressed={value(o.value)} onClick={() => onPick(o.value)}>{o.label}</button>)}
</div>
