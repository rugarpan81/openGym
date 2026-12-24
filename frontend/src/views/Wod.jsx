// openGym WOD: the running cycle (/plan/wod), the wizard that writes one (/plan/wod/new) and what
// the athlete told it (/plan/wod/me). The rules live in lib/wod/; this only asks and shows.
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t, tn } from '../lib/i18n.js'
import { fmtDate, fmtNum, todayISO } from '../lib/format.ts'
import { queueOf } from '../lib/queue.ts'
import { menuSheet, confirmSheet } from '../sheets.jsx'
import Icon from '../components/Icon.jsx'
import { Button, MultiSelectRow, NumberField, Row, Section, Segmented, SelectRow, Stepper, Switch } from '../components/ui.jsx'
import { wodOf, saveWod, draftCycle, startCycle, endCycle, openSlots, progressOf, slotKey, startWeekNow, lightWeek, replan, adaptNow, cycleCtx, pauseCycle, resumeCycle } from '../lib/wod/cycle.ts'
import { WEEKS, DAYS, MINUTES } from '../lib/wod/engine.ts'
import { MOVES, SKILLS, LEVELS } from '../lib/wod/moves.ts'
import { MARKS } from '../lib/wod/load.ts'
import { goalName, levelName, zoneName, moveName, markName, sessionTitle, typeName, pick, anyName, liftName } from '../lib/wod/names.ts'
import { wodToday } from '../lib/wod/routine.ts'
import { nextCycle } from '../lib/wod/next.ts'
import { whyText } from '../components/wod/Next.jsx'
import KitEditor from '../components/wod/KitEditor.jsx'
import { wodSessionSheet } from '../components/wod/SessionSheet.jsx'
import { WodAsks } from '../components/wod/Feel.jsx'
import { wodHelpSheet } from '../components/wod/Help.jsx'
import '../components/wod/wod.css'

const GOALS = ['general', 'strength', 'endurance', 'gymnastics']
const ZONES = ['shoulder', 'wrist', 'back', 'hip', 'knee', 'ankle']
const goalHint = g => ({
  general: t('A bit of everything: strength, skills, lifts and endurance.'),
  strength: t('More heavy days. The WODs get shorter.'),
  endurance: t('Longer WODs, with enough strength to keep what you have.'),
  gymnastics: t('Pull-ups, handstands, toes-to-bar: skill work most days.'),
}[g])

const HelpRow = ({ focus }) => <Row icon="help" title={t('What the words mean')} subtitle="AMRAP, EMOM, RPE, 1RM, Rx…" accessory="chevron" onClick={() => wodHelpSheet(focus)} />

function Head({ title, sub, back, right }) {
  const nav = useNavigate()
  return <div className="hdr">
    <button className="iconbtn" data-back={back} onClick={() => nav(back)} aria-label={t('Back')}><Icon name="chevronLeft" /></button>
    <div style={{ flex: 1, margin: '0 12px', minWidth: 0 }}><h1>{title}</h1>{sub && <div className="sub">{sub}</div>}</div>
    {right}
  </div>
}
const Chips = ({ options, value, onPick, label }) => <div className="wod-chips" role="group" aria-label={label}>
  {options.map(o => <button key={o.value} type="button" className={'chip nocap' + (value(o.value) ? ' on' : '')} aria-pressed={value(o.value)} onClick={() => onPick(o.value)}>{o.label}</button>)}
</div>

/* ---------- the parts the wizard and the profile share ---------- */

function PlanAsk({ ask, set, length = true }) {
  return <>
    <Section title={t('What for')}>
      <Chips label={t('What for')} options={GOALS.map(g => ({ value: g, label: goalName(g) }))} value={g => ask.goal === g} onPick={goal => set({ goal })} />
      <p className="wod-hint">{goalHint(ask.goal)}</p>
    </Section>
    <Section title={t('How long and how often')}>
      {length && <div className="wod-pad"><p className="wod-lab" id="wod-w">{t('Weeks')}</p><Segmented ariaLabelledby="wod-w" value={ask.weeks} onChange={weeks => set({ weeks })} options={WEEKS.map(v => ({ value: v, label: String(v) }))} /></div>}
      <div className="wod-pad"><p className="wod-lab" id="wod-d">{t('Days a week')}</p><Segmented ariaLabelledby="wod-d" value={ask.days} onChange={days => set({ days })} options={DAYS.map(v => ({ value: v, label: String(v) }))} /></div>
      <div className="wod-pad"><p className="wod-lab" id="wod-m">{t('Minutes per session')}</p><Segmented ariaLabelledby="wod-m" value={ask.minutes} onChange={minutes => set({ minutes })} options={MINUTES.map(v => ({ value: v, label: String(v) }))} /></div>
      {ask.minutes === 30 && <p className="wod-hint">{t('30 minutes leave room for a warm-up and a WOD, not for a strength block.')}</p>}
    </Section>
  </>
}

function AthleteAsk({ w, update }) {
  const [all, setAll] = useState(false)
  const a = w.athlete
  const setA = p => update(s => { saveWod(s, { athlete: { ...wodOf(s).athlete, ...p } }) })
  const flip = (list, v) => (list.includes(v) ? list.filter(x => x !== v) : [...list, v])
  const shown = all ? SKILLS : SKILLS.slice(0, 5)
  return <>
    <Section title={t('Your level')} footer={t('Sets the reps and the weights. What you can do is asked movement by movement below.')}>
      <div className="wod-pad"><Segmented value={a.level} onChange={level => setA({ level })} options={LEVELS.map(v => ({ value: v, label: levelName(v) }))} /></div>
      <HelpRow focus={['scaled', 'rx']} />
    </Section>
    <Section title={t('What you can do')} footer={t('A movement you do not have is never in a WOD. What you are learning gets its own practice time.')}>
      {shown.map(s => <div className="wod-skill" key={s.sk}><span id={'sk-' + s.sk}>{pick(s)}</span>
        <Segmented ariaLabelledby={'sk-' + s.sk} value={a.skills[s.sk] || 'no'} onChange={v => setA({ skills: { ...a.skills, [s.sk]: v } })}
          options={[{ value: 'no', label: t('No') }, { value: 'learning', label: t('Learning') }, { value: 'ok', label: t('Yes') }]} /></div>)}
      {!all && <Row title={tn('{0} more movement', '{0} more movements', SKILLS.length - 5)} accessory="chevron" onClick={() => setAll(true)} />}
    </Section>
    <Section title={t('To be careful with')} footer={t('A sore spot takes out every movement that loads it. This is not medical advice: if something hurts, stop and have it looked at.')}>
      <Chips label={t('To be careful with')} options={ZONES.map(z => ({ value: z, label: zoneName(z) }))} value={z => a.zones.includes(z)} onPick={z => setA({ zones: flip(a.zones, z) })} />
      <MultiSelectRow icon="xmark" title={t('Movements you never want')} noneLabel={t('None')} summary={tn('{0} movement', '{0} movements', a.avoid.length)} values={a.avoid}
        options={MOVES.map(m => ({ value: m.k, label: moveName(m.k) }))} doneLabel={t('Done')} onToggle={k => setA({ avoid: flip(wodOf(useStore.getState().S).athlete.avoid, k) })}
        search={{ match: (o, q) => o.label.toLowerCase().includes(q.trim().toLowerCase()), placeholder: t('Search'), emptyLabel: t('Nothing found') }} />
    </Section>
  </>
}

function KitAsk({ w, update }) {
  return <Section title={t('What you usually have')} footer={t('The cycle is written for this. Every session asks what you have that day, so a trip or a full gym only changes that one.')}>
    <KitEditor kit={w.kit} idBase="usual" onChange={kit => update(s => { saveWod(s, { kit }) })} />
  </Section>
}

function MarksAsk({ S, w, update }) {
  const [open, setOpen] = useState(false)
  if (!w.kit.items.includes('barbell')) return null
  const unit = S.unit === 'lb' ? 'lb' : 'kg'
  const set = (k, v) => update(s => {
    const a = wodOf(s).athlete
    const marks = { ...a.marks }
    if (v > 0) marks[k] = { w: v, u: unit, d: todayISO() }; else delete marks[k]
    saveWod(s, { athlete: { ...a, marks } })
  })
  return <Section title={t('Your 1RMs, if you know them')} footer={t('Without one, the first session starts with the empty bar and finds it. What you log updates it by itself.')}>
    {!open ? <Row icon="barbell" title={t('Type in my 1RMs')} subtitle={t('Optional')} accessory="chevron" onClick={() => setOpen(true)} />
      : MARKS.map(k => <div className="wod-kitw" key={k}><label htmlFor={'mk-' + k}>{markName(k)}</label>
        <NumberField className="field" id={'mk-' + k} nullable placeholder={unit} value={w.athlete.marks[k] ? w.athlete.marks[k].w : null} onChange={v => set(k, v)} /></div>)}
  </Section>
}

function WeekList({ plan, from = 0, light }) {
  return <div className="sect-b">{plan.map((week, i) => <details className="wod-week" key={i} open={light && i === 0}>
    <summary><span>{t('Week {0}', from + i + 1)}{week.some(s => s.deload) ? ' · ' + t('light') : ''}</span><Icon name="chevronDown" /></summary>
    <ol>{week.map((s, j) => <li key={j}><b>{typeName(s.type)}: {sessionTitle(s)}</b>{s.wod.moves.map(d => moveName(d.k)).join(', ')}</li>)}</ol>
  </details>)}</div>
}

/* ---------- the wizard ---------- */

/** What the last cycle says about this one, until it is taken or turned down. */
function NextAsk({ next, ask, set }) {
  const [no, setNo] = useState(false)
  const same = !Object.keys(next.change).length
  if (no || (!same && Object.entries(next.change).every(([k, v]) => ask[k] === v))) return null
  return <div className="wod-ask" data-wod-next>
    {next.why.map(x => <p className="wod-note" key={x.k}><Icon name="lightbulb" /><span>{whyText(x)}</span></p>)}
    {!same && <div className="wod-duo"><Button size="sm" variant="tinted" onClick={() => set(next.change)}>{t('Change it')}</Button>
      <Button size="sm" variant="ghost" onClick={() => setNo(true)}>{t('Keep it the same')}</Button></div>}
  </div>
}

export function WodNew() {
  const nav = useNavigate()
  const S = useStore(s => s.S)
  const update = useStore(s => s.update)
  const w = wodOf(S)
  const [ask, setAsk] = useState(() => {
    const p = w.cycle ? null : w.past[0]
    // As the last one ended: its days or its minutes may have changed on the way.
    return { goal: 'general', weeks: 6, days: 3, minutes: 60, ...w.last, ...(p && { goal: p.goal, weeks: p.weeks, days: p.days }), ...(p?.minutes && { minutes: p.minutes }) }
  })
  const next = nextCycle(S, w, todayISO())
  const [draft, setDraft] = useState(null)
  const make = () => {
    const d = draftCycle(wodOf(useStore.getState().S), ask)
    if (!d) { useUI.getState().toast(t('With these limits there is nothing left to program. Free up a zone or a movement.')); return }
    setDraft(d)
    window.scrollTo?.(0, 0)
  }
  const start = () => {
    const go = () => { update(s => { startCycle(s, draft) }); useUI.getState().toast(t('Week 1 starts now. Have fun!')); nav('/home') }
    if (!w.cycle) { go(); return }
    confirmSheet({ title: t('Replace the running cycle?'), message: t('What you logged stays in your history. The cycle you have now ends here.'), confirmText: t('Replace it'), danger: true, onConfirm: go })
  }
  if (draft) return <div className="narrow">
    <div className="hdr"><button className="iconbtn" onClick={() => setDraft(null)} aria-label={t('Back')}><Icon name="chevronLeft" /></button>
      <div style={{ flex: 1, margin: '0 12px', minWidth: 0 }}><h1>{t('Your cycle')}</h1><div className="sub">{[goalName(draft.goal), tn('{0} week', '{0} weeks', draft.weeks), tn('{0} day a week', '{0} days a week', draft.days), t('{0} min', draft.minutes)].join(' · ')}</div></div></div>
    <WeekList plan={draft.plan} light />
    <p className="wod-note" style={{ marginTop: 14 }}><Icon name="info" /><span>{t('Your own plan is put aside while the cycle runs and comes back when it ends. A missed session is dropped, never piled up.')}</span></p>
    <div className="wod-acts"><Button variant="primary" icon="play" onClick={start}>{t('Start this cycle')}</Button>
      <Button variant="tinted" icon="repeat" onClick={make}>{t('Show me another one')}</Button></div>
  </div>
  return <div className="narrow">
    <Head title={t('New WOD cycle')} sub={t('Everything can be changed later.')} back={w.cycle ? '/plan/wod' : '/home'} />
    {next && <NextAsk next={next} ask={ask} set={p => setAsk(x => ({ ...x, ...p }))} />}
    <PlanAsk ask={ask} set={p => setAsk(x => ({ ...x, ...p }))} />
    <KitAsk w={w} update={update} />
    <AthleteAsk w={w} update={update} />
    <MarksAsk S={S} w={w} update={update} />
    <div className="wod-acts" style={{ marginBottom: 24 }}><Button variant="primary" onClick={make}>{t('Write my cycle')}</Button></div>
  </div>
}

/* ---------- what it was told, and the settings ---------- */

export function WodMe() {
  const nav = useNavigate()
  const S = useStore(s => s.S)
  const update = useStore(s => s.update)
  const w = wodOf(S)
  const c = w.cycle
  const [ask, setAsk] = useState(() => (c ? { goal: c.goal, days: c.days, minutes: c.minutes } : null))
  const setP = p => update(s => { saveWod(s, { prefs: { ...wodOf(s).prefs, ...p } }) })
  const apply = () => {
    let ok = false
    update(s => { ok = replan(s, ask) })
    useUI.getState().toast(ok ? t('Done. What is left of the cycle was written again.') : t('With these limits there is nothing left to program. Free up a zone or a movement.'))
    if (ok) nav('/plan/wod')
  }
  return <div className="narrow">
    <Head title={t('My WOD profile')} back={c ? '/plan/wod' : '/plan'} />
    {c && <PlanAsk ask={ask} set={p => setAsk(x => ({ ...x, ...p }))} length={false} />}
    <KitAsk w={w} update={update} />
    <AthleteAsk w={w} update={update} />
    <MarksAsk S={S} w={w} update={update} />
    <Section title={t('How the cycle behaves')}>
      <SelectRow icon="swap" title={t('No kit for the lift of the day')} value={w.prefs.noLift} onChange={noLift => setP({ noLift })} options={[
        { value: 'offer', label: t('Offer another session'), subtitle: t('One of this week that works with what you have. If there is none, adapt.') },
        { value: 'adapt', label: t('Always adapt'), subtitle: t('A similar lift with what you have, without asking.') },
        { value: 'ask', label: t('Ask every time') }]} />
      <Row icon="bed" title={t('Light week at the latest after')} subtitle={t('weeks')}><Stepper value={w.prefs.maxHard} min={3} max={8} decimal={false} ariaLabel={t('Weeks without a light one')} onChange={maxHard => setP({ maxHard })} /></Row>
      <Row icon="calendar" title={t('A softer return after')} subtitle={t('days without training')}><Stepper value={w.prefs.backDays} min={7} max={21} decimal={false} ariaLabel={t('Days without training')} onChange={backDays => setP({ backDays })} /></Row>
      <Row icon="chartLine" title={t('How much softer')} subtitle="%"><Stepper value={w.prefs.backEase} min={10} max={30} step={5} decimal={false} ariaLabel={t('How much softer')} onChange={backEase => setP({ backEase })} /></Row>
      <Row icon="flag" title={t('Benchmarks in the cycle')} subtitle={t('The same WOD in the first and the last week, to see what changed. For cycles written from now on.')}><Switch checked={w.prefs.tests} onChange={tests => setP({ tests })} /></Row>
      <Row icon="dumbbell" title={t('Show the session before it starts')} subtitle={t('To say what you have today. Off: Start begins at once.')}><Switch checked={w.prefs.askKit} onChange={askKit => setP({ askKit })} /></Row>
    </Section>
    {c && <div className="wod-acts" style={{ marginBottom: 24 }}><Button variant="primary" onClick={apply}>{t('Apply to what is left')}</Button>
      <p className="small muted" style={{ textAlign: 'center' }}>{t('Sessions you did stay as they are.')}</p></div>}
  </div>
}

/* ---------- the running cycle ---------- */

const LOG_TEXT = {
  kit: r => t('Day {0} adapted to the kit of the day', r.s + 1), wod: r => t('Day {0}: another WOD', r.s + 1), move: r => t('Day {0}: {1} put in', r.s + 1, anyName(r.t)),
  ease: r => t('Softer week, {0}% less', r.t), deload: () => t('Light week by hand'), skip: r => t('Day {0} left out', r.s + 1), miss: r => t('Day {0} lost', r.s + 1), replan: () => t('Cycle written again'), order: () => t('Order changed'),
  load: r => { const [k, n] = String(r.t).split(':'); return Number(n) ? t('{0}: {1}% on the plan', liftName(k), signed(n)) : t('{0}: back to the plan', liftName(k)) },
  vol: r => { const n = Number(String(r.t).split(':')[1]); return n ? t('WODs {0}% shorter', n) : t('WODs back to the whole of it') },
  light: () => t('Light week, after sessions that were too much'),
  pause: () => t('Cycle paused'), resume: r => tn('Back after a pause of {0} day', 'Back after a pause of {0} days', Number(r.t)),
}
const signed = n => (Number(n) > 0 ? '+' : '−') + fmtNum(Math.abs(Number(n)))

export default function WodCycle() {
  const nav = useNavigate()
  const S = useStore(s => s.S)
  const update = useStore(s => s.update)
  const w = wodOf(S)
  const c = w.cycle
  const past = w.past.length > 0 && <Section title={t('Past cycles')}>{w.past.slice(0, 5).map(p => <Row key={p.id} icon={p.done === p.total ? 'checkCircle' : 'flag'}
    title={`${goalName(p.goal)}, ${tn('{0} week', '{0} weeks', p.weeks)}`} subtitle={`${fmtDate(p.startedOn)} – ${fmtDate(p.endedOn)} · ${t('{0} of {1} sessions done', p.done, p.total)}`} />)}</Section>
  if (!c) return <div className="narrow">
    <Head title="WOD" sub={t('Cycles written for your kit, your level and your time.')} back="/plan" />
    <div className="wod-acts" style={{ marginBottom: 22 }}><Button variant="primary" onClick={() => nav('/plan/wod/new')}>{t('Make my cycle')}</Button></div>
    <Section><Row icon="chartLine" title={t('My progress')} subtitle={t('Benchmarks, 1RMs and how the weeks went')} accessory="chevron" onClick={() => nav('/plan/wod/progress')} />
      <Row icon="gear" title={t('My WOD profile')} subtitle={t('Kit, level, limits and settings')} accessory="chevron" onClick={() => nav('/plan/wod/me')} />
      <HelpRow /></Section>
    {past}
  </div>
  const p = progressOf(c)
  const open = openSlots(c)
  const learnt = adaptNow(S, w)
  const moved = Object.entries(learnt.tune)
  const ctx = cycleCtx(S, w, w.kit, todayISO(), learnt)
  const waits = (queueOf(S)?.startsOn || '') > todayISO()
  const menu = () => menuSheet({
    title: t('WOD cycle'),
    items: [
      { icon: 'gear', label: t('Change days, kit or limits'), sub: t('What is left of the cycle is written again'), onClick: () => nav('/plan/wod/me') },
      { icon: 'bed', label: t('Make this week a light one'), sub: t('Fewer sets, lighter, shorter WODs'), disabled: !open.length || open.every(i => c.plan[c.w][i].deload), onClick: () => update(s => { lightWeek(s) }) },
      c.paused ? { icon: 'play', label: t('Go on with the cycle'), onClick: () => update(s => { resumeCycle(s) }) }
        : { icon: 'pause', label: t('Pause the cycle'), sub: S.active ? t('Finish the current workout first.') : t('For a trip or an illness. It waits for you and no session is lost.'), disabled: !!S.active, onClick: () => update(s => { pauseCycle(s) }) },
      { icon: 'plus', label: t('New cycle'), onClick: () => nav('/plan/wod/new') },
      { icon: 'flag', label: t('End the cycle'), danger: true, onClick: () => confirmSheet({
        title: t('End the cycle?'), message: t('What you logged stays. Your plan from before comes back.'), confirmText: t('End the cycle'), danger: true, onConfirm: () => { update(s => { endCycle(s) }); nav('/plan/wod') } }) },
    ],
  })
  return <div className="narrow">
    <Head title={goalName(c.goal)} sub={`${t('Week {0} of {1}', c.w + 1, c.weeks)} · ${t('{0} of {1} sessions done', p.done, p.total)}`} back="/plan"
      right={<button className="iconbtn" onClick={menu} aria-label={t('Cycle options')}><Icon name="more" /></button>} />
    <div className="wod-bar" style={{ margin: '-6px 0 20px' }} aria-hidden="true"><i style={{ width: `${(p.done / p.total) * 100}%` }} /></div>
    {c.paused && <div className="wod-ask" data-wod-paused>
      <p className="wod-note"><Icon name="pause" /><span>{t('Paused since {0}. You go on in this same week, with the sessions you had left. After more than {1} days without training it starts softer.', fmtDate(c.paused), w.prefs.backDays)}</span></p>
      <Button size="sm" variant="tinted" icon="play" onClick={() => update(s => { resumeCycle(s) })}>{t('Go on with the cycle')}</Button></div>}
    {waits && <p className="wod-note"><Icon name="info" /><span>{t('Last week is done. The next one starts on Monday or when you say.')} <Button size="sm" variant="tinted" onClick={() => update(s => { startWeekNow(s) })}>{t('Start the next week now')}</Button></span></p>}
    {(c.ease || 0) > 0 && <p className="wod-note"><Icon name="info" /><span>{t('Softer week after your break: {0}% less load and volume.', c.ease)}</span></p>}
    <WodAsks />
    {(moved.length > 0 || learnt.cut > 0) && <p className="wod-note"><Icon name="chartLine" /><span>{t('From how it has gone:')} {[
      ...moved.map(([k, n]) => `${liftName(k)} ${signed(n)}%`), learnt.cut > 0 && t('WODs {0}% shorter', learnt.cut)].filter(Boolean).join(', ')}</span></p>}
    <Section title={t('This week')}>{c.order.map((i, at) => {
      const s = c.plan[c.w][i]
      const st = c.state[slotKey(c.w, i)]?.st
      return <Row key={i} icon={st === 'done' ? 'checkCircle' : st ? 'skipForward' : s.strength || s.type === 'oly' ? 'barbell' : s.type === 'engine' ? 'figureRun' : 'kettlebell'} iconTint={st === 'done' ? 'var(--green)' : st ? 'var(--label-dim)' : undefined}
        title={sessionTitle(st ? s : { ...s, wod: wodToday(s, ctx) })} subtitle={[t('Day {0}', at + 1), typeName(s.type), st === 'done' ? t('done') : st ? t('left out') : s.wod.moves.map(d => moveName(d.k)).join(', ')].join(' · ')} accessory="chevron" onClick={() => wodSessionSheet(i)} />
    })}</Section>
    <Section><Row icon="chartLine" title={t('My progress')} subtitle={t('Benchmarks, 1RMs and how the weeks went')} accessory="chevron" onClick={() => nav('/plan/wod/progress')} /><HelpRow /></Section>
    {c.w + 1 < c.weeks && <Section title={t('Coming up')} footer={t('The weights are set when each week starts, from what you have lifted by then.')}><WeekList plan={c.plan.slice(c.w + 1)} from={c.w + 1} /></Section>}
    {c.log.length > 0 && <Section title={t('What changed')}><details className="wod-week"><summary><span>{tn('{0} change', '{0} changes', c.log.length)}</span><Icon name="chevronDown" /></summary>
      <ol>{[...c.log].reverse().map((r, i) => <li key={i}>{fmtDate(r.d)} · {t('Week {0}', r.w + 1)}: {LOG_TEXT[r.k]?.(r)}</li>)}</ol></details></Section>}
    {past}
  </div>
}
