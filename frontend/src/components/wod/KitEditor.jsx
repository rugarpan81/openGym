// What there is to train with, as chips, and the weights that matter: the bells and the bar. Used
// for the usual kit (views/Wod.jsx) and for "I have this today" (KitTodaySheet).
import { useState } from 'react'
import { t, tn } from '../../lib/i18n.js'
import { useUI } from '../../store/useUI.js'
import { useStore } from '../../store/useStore.js'
import { KIT_KEYS, kitFromEquipment } from '../../lib/wod/moves.ts'
import { kitName } from '../../lib/wod/names.ts'
import { wodOf } from '../../lib/wod/cycle.ts'
import { gymsOf } from '../../lib/gym-inventory.ts'
import { profileEquipment } from '../../lib/equipment.js'
import { Button, NumberField, TextField } from '../ui.jsx'

const WEIGHT_MAX = 300
/** "8, 12 16;20,5" read as weights: commas between numbers, or as the decimal sign of one. */
export function parseWeights(text) {
  const s = String(text || '').replace(/(\d),(\d)(?!\d)/g, (m, a, b, i, all) => (/[;\s]/.test(all) && !/,\s/.test(all) ? `${a}.${b}` : m))
  const out = s.split(/[,;\s]+/).map(Number).filter(n => Number.isFinite(n) && n > 0 && n <= WEIGHT_MAX)
  return [...new Set(out)].sort((a, b) => a - b).slice(0, 40)
}

function Weights({ id, label, hint, value, onChange }) {
  const [text, setText] = useState((value || []).join('  '))
  return <div className="wod-kitw">
    <label htmlFor={id}>{label}<small>{hint}</small></label>
    <TextField id={id} inputMode="decimal" placeholder="8  12  16" value={text}
      onChange={e => { setText(e.target.value); onChange(parseWeights(e.target.value)) }} onBlur={() => setText(parseWeights(text).join('  '))} />
  </div>
}

export default function KitEditor({ kit, onChange, idBase = 'kit' }) {
  const has = k => kit.items.includes(k)
  const toggle = k => onChange({ ...kit, items: has(k) ? kit.items.filter(x => x !== k) : [...kit.items, k] })
  const set = p => onChange({ ...kit, ...p })
  return <>
    <div className="wod-chips">{KIT_KEYS.map(k => <button key={k} type="button" className={'chip nocap' + (has(k) ? ' on' : '')} aria-pressed={has(k)} onClick={() => toggle(k)}>{kitName(k)}</button>)}</div>
    {has('barbell') && <>
      <div className="wod-kitw"><label htmlFor={idBase + '-bar'}>{t('Empty bar')}<small>{kit.u}</small></label>
        <NumberField className="field" id={idBase + '-bar'} value={kit.bar ?? null} nullable placeholder={kit.u === 'lb' ? '45' : '20'} onChange={v => set({ bar: v || undefined })} /></div>
      <div className="wod-kitw"><label htmlFor={idBase + '-max'}>{t('Most you can load')}<small>{t('Bar and all your plates, {0}', kit.u)}</small></label>
        <NumberField className="field" id={idBase + '-max'} value={kit.barMax ?? null} nullable placeholder={t('No limit')} onChange={v => set({ barMax: v || undefined })} /></div>
    </>}
    {has('dumbbell') && <Weights key={'db' + idBase} id={idBase + '-db'} label={t('Dumbbells')} hint={t('Weight of each, {0}. Empty: any', kit.u)} value={kit.db} onChange={v => set({ db: v })} />}
    {has('kettlebell') && <Weights key={'kb' + idBase} id={idBase + '-kb'} label={t('Kettlebells')} hint={t('Weight of each, {0}. Empty: any', kit.u)} value={kit.kb} onChange={v => set({ kb: v })} />}
  </>
}

/** The kits one tap away: the usual one, saved ones, and openGym's gyms. */
export function kitPresets(S) {
  const w = wodOf(S)
  return [
    { id: 'usual', name: t('The usual'), kit: w.kit },
    ...w.kits,
    ...gymsOf(S).filter(g => g.name).map(g => ({ id: 'gym-' + g.id, name: g.name, kit: kitFromEquipment(profileEquipment(g), w.kit.u) })),
    { id: 'none', name: t('Nothing, just me'), kit: { items: ['wall'], u: w.kit.u } },
  ]
}

/** A kit in two words: the name of the one it is, or how much there is in it. */
const itemsKey = kit => JSON.stringify(kit.items.slice().sort())
export const kitLabel = (S, kit) => kitPresets(S).find(p => itemsKey(p.kit) === itemsKey(kit))?.name || (kit.items.length ? tn('{0} item', '{0} items', kit.items.length) : t('Nothing, just me'))

function KitToday({ start, onDone, note, close }) {
  const S = useStore(s => s.S)
  const update = useStore(s => s.update)
  const [kit, setKit] = useState(start)
  const [ver, setVer] = useState(0)
  const [name, setName] = useState('')
  const presets = kitPresets(S)
  const same = itemsKey(kit)
  const save = () => {
    update(s => { const w = wodOf(s); s.wod = { ...(s.wod || {}), kits: [...w.kits, { id: 'k' + Date.now().toString(36), name: name.trim().slice(0, 30), kit }].slice(-12) } })
    setName('')
    useUI.getState().toast(t('Saved'))
  }
  return <>
    <h3>{t('What do you have today?')}</h3>
    <p className="small muted" style={{ margin: '0 0 12px' }}>{note || t('Only this session changes. The rest of the cycle stays as it is.')}</p>
    <div className="chips fit" style={{ marginBottom: 12 }}>{presets.map(p => <button key={p.id} type="button" className={'chip nocap' + (itemsKey(p.kit) === same ? ' on' : '')}
      onClick={() => { setKit(p.kit); setVer(v => v + 1) }}>{p.name}</button>)}</div>
    <div className="sect-b"><KitEditor key={ver} kit={kit} onChange={setKit} idBase="today" /></div>
    <div className="row" style={{ gap: 8, margin: '12px 0 0' }}>
      <TextField className="grow" value={name} maxLength={30} placeholder={t('Save this kit as… (Box, home, trip)')} aria-label={t('Name for this kit')} onChange={e => setName(e.target.value)} />
      <Button size="sm" variant="tinted" disabled={!name.trim()} onClick={save}>{t('Save')}</Button>
    </div>
    <div className="wod-acts"><Button variant="primary" onClick={() => { close(); onDone(kit) }}>{t('Use this today')}</Button></div>
  </>
}
export const kitTodaySheet = (start, onDone, note) => useUI.getState().openSheet(close => <KitToday start={start} onDone={onDone} note={note} close={close} />)
