// The gym wizard (/plan/gym/new): a few questions, the eight weeks they give, and what can be changed
// before starting. The rules are in lib/gym/plan.ts; this only asks and shows.
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t, tn } from '../lib/i18n.js'
import { DAYN, DAYS as DAY3, exerciseNameText, fmtDate, todayISO, weekOrder, weekStartOf } from '../lib/format.ts'
import { exOr } from '../lib/exercises.ts'
import { exerciseDetailSheet, menuSheet, confirmSheet } from '../sheets.jsx'
import Icon from '../components/Icon.jsx'
import { Button, Section, Segmented } from '../components/ui.jsx'
import { Head, Chips } from '../components/wod/parts.jsx'
import { zoneName } from '../lib/wod/names.ts'
import { wodOf } from '../lib/wod/cycle.ts'
import { GOALS, LEVELS, MINUTES, PLACES, ZONES, FOCUSES, askOf, daysFor, draftPlan, dropItem, gymNow, optionsFor, startPlan, swapItem } from '../lib/gym/plan.ts'
import { GYM_KIT } from '../lib/gym/pool.ts'
import { focusName, goalHint, goalName, gymKitName, itemText, levelName, placeName, planWords, restText, sessionName, whyPlan } from '../lib/gym/names.ts'
import '../components/gym/gym.css'

const flip = (list, v) => (list.includes(v) ? list.filter(x => x !== v) : [...list, v])
const nameOf = id => exerciseNameText(exOr(id))

function Ask({ ask, set, S }) {
  const week = weekOrder(weekStartOf(S))
  const toggleDay = d => {
    const days = flip(ask.days, d)
    if (days.length >= 2 && days.length <= 6) set({ days: [1, 2, 3, 4, 5, 6, 0].filter(x => days.includes(x)) })
    else useUI.getState().toast(t('Between 2 and 6 days a week.'))
  }
  return <>
    <Section title={t('What for')}>
      <Chips label={t('What for')} options={GOALS.map(g => ({ value: g, label: goalName(g) }))} value={g => ask.goal === g} onPick={goal => set({ goal })} />
      <p className="wod-hint">{goalHint(ask.goal)}</p>
    </Section>
    <Section title={t('Where you are now')}>
      <Chips label={t('Where you are now')} options={LEVELS.map(l => ({ value: l, label: levelName(l) }))} value={l => ask.level === l} onPick={level => set({ level })} />
    </Section>
    <Section title={t('How long and how often')}>
      <div className="wod-pad"><p className="wod-lab" id="gym-d">{t('Days a week')}</p><Segmented ariaLabelledby="gym-d" value={ask.days.length} onChange={n => set({ days: daysFor(n) })} options={[2, 3, 4, 5, 6].map(v => ({ value: v, label: String(v) }))} /></div>
      <div className="gym-days" role="group" aria-label={t('Which days')}>{week.map(d => <button key={d} type="button" className={'chip nocap' + (ask.days.includes(d) ? ' on' : '')}
        aria-pressed={ask.days.includes(d)} aria-label={t(DAYN[d])} onClick={() => toggleDay(d)}>{t(DAY3[d])}</button>)}</div>
      <div className="wod-pad"><p className="wod-lab" id="gym-m">{t('Minutes per session')}</p><Segmented ariaLabelledby="gym-m" value={ask.minutes} onChange={minutes => set({ minutes })} options={MINUTES.map(v => ({ value: v, label: String(v) }))} /></div>
    </Section>
    <Section title={t('What you usually have')}>
      <Chips label={t('What you usually have')} options={PLACES.map(p => ({ value: p, label: placeName(p) }))} value={p => ask.place === p} onPick={place => set({ place })} />
      {ask.place === 'own' && <><p className="wod-hint">{t('Tick all you can use:')}</p>
        <Chips label={t('Tick all you can use:')} options={GYM_KIT.map(k => ({ value: k, label: gymKitName(k) }))} value={k => ask.kit.includes(k)} onPick={k => set({ kit: flip(ask.kit, k) })} /></>}
    </Section>
    <Section title={t('To be careful with')} footer={t('A sore spot takes out the exercises that load it. This is not medical advice: if something hurts, stop and have it looked at.')}>
      <Chips label={t('To be careful with')} options={ZONES.map(z => ({ value: z, label: zoneName(z) }))} value={z => ask.zones.includes(z)} onPick={z => set({ zones: flip(ask.zones, z) })} />
    </Section>
    <Section title={t('What you want most (optional)')} footer={t('It gets more sets and comes earlier in the session.')}>
      <Chips label={t('What you want most (optional)')} options={FOCUSES.map(f => ({ value: f, label: focusName(f) }))} value={f => ask.focus === f} onPick={f => set({ focus: ask.focus === f ? null : f })} />
    </Section>
  </>
}

function Preview({ draft, setDraft }) {
  const change = (s, i) => {
    const session = draft.sessions[s]
    const id = session.items[i].id
    menuSheet({
      title: nameOf(id), subtitle: t('Put in its place:'),
      sections: [
        { items: optionsFor(draft, s, i).slice(0, 8).map(e => ({ icon: 'swap', label: nameOf(e.id), onClick: () => setDraft(swapItem(draft, s, i, e.id)) })) },
        { items: session.items.length > 1 ? [{ icon: 'trash', label: t('Take it out'), danger: true, onClick: () => setDraft(dropItem(draft, s, i)) }] : [] },
      ],
    })
  }
  return <>
    <div className="gym-why">{whyPlan(draft).map(x => <p className="wod-note" key={x}><Icon name="check" /><span>{x}</span></p>)}</div>
    {draft.sessions.map((s, k) => <Section key={k} title={`${t(DAYN[s.day])}: ${sessionName(s.key, k)}`} footer={t('About {0} minutes', s.min)}>
      {s.items.map((x, i) => <div className="gym-line" key={x.id}>
        <button type="button" className="gym-ex" onClick={() => exerciseDetailSheet(exOr(x.id))}><b>{nameOf(x.id)}</b><small>{itemText(x)} · {restText(x.rest)}</small></button>
        <button type="button" className="iconbtn" aria-label={t('Swap {0}', nameOf(x.id))} onClick={() => change(k, i)}><Icon name="swap" /></button>
      </div>)}
    </Section>)}
  </>
}

export default function GymNew() {
  const nav = useNavigate()
  const S = useStore(s => s.S)
  const update = useStore(s => s.update)
  const [ask, setAsk] = useState(() => askOf(S.gym?.last))
  const [draft, setDraft] = useState(null)
  const make = (seed = 0) => {
    if (ask.place === 'own' && !ask.kit.length) { useUI.getState().toast(t('Tick what you have, or choose “Nothing, just me”.')); return }
    const d = draftPlan(ask, seed)
    if (!d) { useUI.getState().toast(t('With these limits there is too little left to train. Free up a zone or add something to train with.')); return }
    setDraft(d)
    window.scrollTo?.(0, 0)
  }
  const start = () => {
    if (S.active) { useUI.getState().toast(t('Finish the current workout first.')); return }
    const go = () => {
      let ok = false
      update(s => { ok = startPlan(s, draft, planWords(draft, fmtDate(todayISO()))) })
      if (!ok) return
      useUI.getState().toast(t('Your plan is ready. Have fun!'))
      nav('/home')
    }
    const cycle = wodOf(S).cycle
    const mine = S.programme || S.queue || Object.values(S.week || {}).some(x => [].concat(x || []).length)
    if (!mine && !(cycle && !cycle.paused)) { go(); return }
    confirmSheet({
      title: t('Change to this plan?'), confirmText: t('Start this plan'), onConfirm: go,
      message: cycle && !cycle.paused ? t('Your WOD cycle is paused and waits for you. Everything you logged stays.')
        : gymNow(S) ? t('The gym plan you have now ends here. Its routines and everything you logged stay.')
        : t('The plan you have now is put aside and comes back when this one ends. Everything you logged stays.'),
    })
  }
  if (draft) return <div className="narrow">
    <Head title={t('Your gym plan')} onBack={() => setDraft(null)} sub={[goalName(draft.ask.goal), tn('{0} day a week', '{0} days a week', draft.ask.days.length), t('{0} min', draft.ask.minutes)].join(' · ')} />
    <Preview draft={draft} setDraft={setDraft} />
    <p className="wod-note"><Icon name="info" /><span>{t('The first time, pick a weight that leaves you about 3 more reps. After that the app tells you when to go up. You can edit the routines whenever you like.')}</span></p>
    <div className="wod-acts" style={{ marginBottom: 24 }}><Button variant="primary" icon="play" onClick={start}>{t('Start this plan')}</Button>
      <Button variant="tinted" icon="repeat" onClick={() => make(1 + Math.floor(Math.random() * 1e6))}>{t('Show me another one')}</Button></div>
  </div>
  return <div className="narrow">
    <Head title={t('Gym plan made for you')} sub={t('Everything can be changed later.')} back={(S.routines || []).length ? '/plan' : '/home'} />
    <Ask ask={ask} S={S} set={p => setAsk(x => ({ ...x, ...p }))} />
    <div className="wod-acts" style={{ marginBottom: 24 }}><Button variant="primary" onClick={() => make()}>{t('Write my plan')}</Button></div>
  </div>
}
