// A session of the athlete's own box (/plan/box): its text pasted in, what the app read of it to put
// right, how it went, and into the history. The reading and the saving are lib/boxday/.
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t } from '../lib/i18n.js'
import { exerciseNameText, fmtNum, todayISO } from '../lib/format.ts'
import { exOr, isCardio } from '../lib/exercises.ts'
import { appendLoggedWorkout, findDuplicate } from '../lib/log-workout.ts'
import { MAX_DURATION_MIN } from '../lib/workout-date.ts'
import { readBoxText, TEXT_MAX } from '../lib/boxday/read.ts'
import { clipboardText } from '../lib/boxday/paste.ts'
import { buildBoxWorkout, emptyDraft, hasMax, keepDraft, linesOf, loadDraft, nameOf, recall, scoresIn } from '../lib/boxday/save.ts'
import { confirmSheet, exercisePicker } from '../sheets.jsx'
import Icon from '../components/Icon.jsx'
import DateField from '../components/DateField.jsx'
import { Button, NumberField, Row, Section, Segmented, Stepper, TextArea, TextField } from '../components/ui.jsx'
import { Head } from '../components/wod/parts.jsx'
import { heightText, isLoaded, missingIn } from '../lib/boxday/detail.ts'
import { clockText, doseText, partName } from '../components/boxday/BoxResults.jsx'
import BoxDayClock, { useBoxRun } from '../components/boxday/BoxDayClock.jsx'
import { clockFits } from '../lib/boxday/clock.ts'
import { dropClock } from '../lib/clocks.ts'
import '../components/wod/wod.css'
import '../components/boxday/boxday.css'

const exName = id => exerciseNameText(exOr(id))
const useful = k => k !== 'warm' && k !== 'cool'

/** What is theirs of a line: their share of it, or what they typed. */
const mine = l => (l.opt.max || !l.reps.length || !(l.typed || l.move.half) ? l.opt
  : { ...l.opt, range: undefined, sets: l.typed ? undefined : l.opt.sets, seq: l.reps.length > 1 ? l.reps : undefined, n: [l.reps[0], l.reps[0]] })

/** One line of the board: what will be filed. A tap opens what can be put right in it; a field is only
 *  in sight when it holds something nobody else knows. */
function Line({ l, part, unit, which, edit }) {
  const [open, setOpen] = useState(false)
  const { move, opt } = l
  const typed = edit.of(l.key), c = part.clock
  const strength = part.kind === 'strength' || part.kind === 'skill'
  const kg = l.kg.length ? l.kg.map(n => fmtNum(n)).join('-') + ' ' + unit : ''
  const pickEx = () => { const picker = exercisePicker(ex => { picker.close(); edit({ id: ex.id, opt: l.at }) }, { title: opt.name, like: l.id || undefined, actionIcon: 'check' }) }
  const asks = useful(part.kind) && !l.off && l.counts
  // The time ran out before the cash-out.
  const missed = asks && c.mode === 'fortime' && !!move.last && !opt.max && !l.rows.length
  // Done between two: only they know how many were theirs.
  const shared = move.notes.some(n => /share|compart|parej|partner/i.test(n))
  // A complex shares its first weight, so it is asked once.
  const canKg = asks && opt.unit !== 'sec' && opt.unit !== 'cal' && !move.plus && ((strength && !isCardio(l.id)) || opt.w || isLoaded(l.id))
  const askKg = canKg && (open || part.kind === 'strength')
  const askReps = asks && (open || opt.max || shared || (!opt.n && !opt.range && !opt.seq && !(c.mode === 'fortime' && (c.scheme || c.ladder))))
  const say = !l.id ? t('Saved in the text only. Tap to pick an exercise.')
    : missed ? t('The time ran out before it. Tap if you did some of it.')
    : [l.near && t('Closest: {0}', exName(l.id)), heightText(opt, which), kg].filter(Boolean).join(' · ')
  const dose = missed ? '' : doseText(mine(l), which)
  const pick = x => edit({ id: undefined, kg: undefined, ...x })
  return <div className={'bday-line' + (l.off ? ' off' : '')} data-box-line={l.id || 'none'}>
    <button type="button" className="bday-main" aria-expanded={open} onClick={() => setOpen(!open)}>
      {(move.plus || dose) && <span className="bday-n">{move.plus ? '+ ' : ''}{dose}</span>}
      <span className="bday-t">{opt.name}{say && <small className={l.id ? undefined : 'ask'}>{say}</small>}{move.notes.length > 0 && <small>{move.notes.join('. ')}</small>}</span>
      <Icon name="chevronDown" />
    </button>
    {open && !l.split && move.opts.length > 1 && <div className="bday-opts" role="group" aria-label={t('Which one did you do?')}>
      {move.split && <button type="button" className={'chip nocap' + (l.split === 0 ? ' on' : '')} aria-pressed={l.split === 0} onClick={() => pick({ split: true, opt: undefined, reps: undefined })}>{t('Half with each')}</button>}
      {move.opts.map((o, i) => { const on = i === l.at && l.split == null; return <button key={i} type="button" className={'chip nocap' + (on ? ' on' : '')} aria-pressed={on} onClick={() => pick({ opt: i, ...(move.split ? { split: false, reps: undefined } : {}) })}>{o.name}</button> })}
    </div>}
    {(askKg || askReps) && <div className="bday-in">
      {askKg && <label>{strength ? t('{0} per set', unit) : unit}
        <TextField inputMode="text" autoComplete="off" value={typed.kg ?? l.kg.map(n => fmtNum(n)).join(' ')} placeholder={strength ? t('e.g. {0}', '60 65 70') : '0'} onChange={e => edit({ kg: e.target.value.slice(0, 80) })} /></label>}
      {askReps && <label>{opt.unit === 'm' ? t('Metres') : opt.unit === 'cal' ? t('Calories') : opt.unit === 'sec' ? t('Seconds') : opt.max ? t('Reps you got') : t('Reps per set')}
        <TextField inputMode="text" autoComplete="off" value={typed.reps ?? l.reps.join(' ')} placeholder={t('e.g. {0}', opt.unit === 'm' ? '400 400' : '12 10 9')} onChange={e => edit({ reps: e.target.value.slice(0, 80) })} /></label>}
    </div>}
    {open && <>
      {l.others.length > 0 && <div className="bday-opts">{l.others.map(id => <button key={id} type="button" className="chip nocap" onClick={() => edit({ id, opt: l.at })}>{exName(id)}</button>)}</div>}
      {l.id && <p className="wod-hint">{t('In your history: {0}', exName(l.id))}</p>}
      <div className="wod-duo">
        <Button icon="magnifier" onClick={pickEx}>{l.id ? t('Change exercise') : t('Pick from the library')}</Button>
        {useful(part.kind) && <Button icon={l.off ? 'check' : 'xmark'} onClick={() => edit({ off: !l.off })}>{l.off ? t('I did it') : t('I did not do it')}</Button>}
      </div>
    </>}
  </div>
}

const Num = ({ label, value, onChange, max = 999 }) => <label>{label}
  <NumberField className="field" nullable decimal={false} value={value ?? null} aria-label={label} onChange={v => onChange(v == null ? null : Math.max(0, Math.min(max, Math.round(v))))} /></label>

function Scores({ part, lines, res, set, count }) {
  const scores = res.scores || []
  const put = (i, x) => set({ scores: Array.from({ length: Math.max(count, scores.length) }, (_, k) => (k === i ? { ...scores[k], ...x } : scores[k] || {})) })
  const turns = Math.max(1, part.blocks.length)
  return Array.from({ length: count }, (_, i) => {
    // A block with a "max" is scored by those reps, asked on its line.
    const block = lines[i % turns] || []
    if (!block.length || hasMax(block)) return null
    const label = part.blocks[i % turns]?.label
    const name = count > 1 ? [label, count > turns ? t('Round {0}', Math.floor(i / turns) + 1) : ''].filter(Boolean).join(' · ') : ''
    return <div key={i}>{name && <p className="wod-lab" style={{ marginTop: i ? 12 : 0 }}>{name}</p>}
      <div className="bday-in">
        <Num label={part.clock.ladder ? t('Last whole day') : t('Whole rounds')} value={scores[i]?.rounds} onChange={rounds => put(i, { rounds })} />
        <Num label={t('And reps')} value={scores[i]?.extra} onChange={extra => put(i, { extra })} />
      </div></div>
  })
}

/** How a part went: a time, or how far it got. */
function Ask({ part, lines, res, set }) {
  const c = part.clock
  const timed = c.mode === 'fortime'
  const cut = res.done === false
  const sec = res.sec ?? null
  const time = (m, s) => set({ done: true, sec: m == null && s == null ? null : (m || 0) * 60 + (s || 0) })
  const scored = c.mode === 'amrap' && lines.some(b => b.length && !hasMax(b))
  const counted = 'rounds' in c && !timed && c.rounds > 1
  return <div className="bday-ask" data-box-ask={c.mode}>
    {counted && <div className="bday-in"><Num label={c.mode === 'sets' ? t('Sets you did') : t('Rounds you did')} max={100} value={res.rounds === undefined ? c.rounds : res.rounds} onChange={rounds => set({ rounds })} /></div>}
    {(timed || scored) && <b>{t('How it went')}</b>}
    {timed && <Segmented value={cut ? 'cut' : 'done'} onChange={v => set({ done: v === 'done' })} options={[{ value: 'done', label: t('Finished') }, { value: 'cut', label: t('Time ran out') }]} />}
    {timed && !cut && <div className="bday-in">
      <Num label={t('Minutes')} value={sec == null ? null : Math.floor(sec / 60)} onChange={m => time(m, sec == null ? null : sec % 60)} />
      <Num label={t('Seconds')} max={59} value={sec == null ? null : sec % 60} onChange={s => time(sec == null ? null : Math.floor(sec / 60), s)} />
    </div>}
    {(timed ? cut : scored) && <Scores part={part} lines={lines} res={res} set={set} count={timed ? 1 : scoresIn(part)} />}
    <div className="bday-in"><label>{t('How it went, in your own words')}
      <TextField value={res.note || ''} maxLength={200} onChange={e => set({ note: e.target.value })} /></label></div>
  </div>
}

export default function BoxDay() {
  const nav = useNavigate()
  const S = useStore(s => s.S)
  const update = useStore(s => s.update)
  const toast = useUI(s => s.toast)
  const [draft, setDraft] = useState(() => loadDraft() || emptyDraft(recall(useStore.getState().S).which))
  const [writing, setWriting] = useState(() => !draft.text.trim())
  useEffect(() => { keepDraft(draft) }, [draft])
  const day = useMemo(() => readBoxText(draft.text), [draft.text])
  const clock = useBoxRun(draft, setDraft, day.parts)
  const mem = useMemo(() => recall(S), [S])
  const today = todayISO()
  const date = draft.d || today
  const min = draft.min ?? 60
  const unit = S.unit === 'lb' ? 'lb' : 'kg'
  const put = p => setDraft(d => ({ ...d, ...p }))
  const setRes = (p, x) => setDraft(d => ({ ...d, res: { ...d.res, [p]: { ...d.res[p], ...x } } }))
  const setScore = p => (i, x) => setDraft(d => { const old = d.res[p]?.scores || []; return { ...d, res: { ...d.res, [p]: { ...d.res[p], scores: Array.from({ length: Math.max(i + 1, old.length) }, (_, k) => (k === i ? { ...old[k], ...x } : old[k] || {})) } } } })
  const startClock = p => { if (useStore.getState().S.active) toast(t('Finish the current workout first.')); else { dropClock(); clock.start(p, day.parts[p]) } }
  const editor = key => Object.assign(x => setDraft(d => ({ ...d, edits: { ...d.edits, [key]: { ...d.edits[key], ...x } } })), { of: k => draft.edits[k] || {} })
  // "60/40", "700/600 m": one of the pairs of today, to ask which side is theirs.
  const two = day.parts.flatMap(p => p.blocks.flatMap(b => b.moves.flatMap(m => m.opts.flatMap(o => [o.w, o.h, o.n])))).find(x => x && x[0] !== x[1])

  const drop = () => confirmSheet({ title: t('Delete this note?'), message: t('What you pasted and noted here goes. Your history stays as it is.'), confirmText: t('Delete'), danger: true, onConfirm: () => { clock.clear(); setDraft(emptyDraft(draft.which)); setWriting(true) } })
  // What was copied in the box's app, pasted and read in one tap. Another session: nothing noted on
  // the one before stays on it.
  const paste = async () => {
    const text = await clipboardText()
    if (!text.trim()) { toast(t('Nothing to paste. Hold your finger on the box and choose Paste.')); return }
    if (text !== draft.text) clock.clear()
    setDraft(d => (d.text === text ? d : { ...emptyDraft(d.which), text }))
    setWriting(false)
    window.scrollTo(0, 0)
  }
  const save = () => {
    const st = useStore.getState().S
    if (st.active) { toast(t('Finish the current workout first.')); return }
    if (date > today) { toast(t('Pick a day up to today')); return }
    if (!(min >= 1) || min > MAX_DURATION_MIN) { toast(t('Enter how long it took (at least 1 minute).')); return }
    // Nothing is lost without a word: what is still blank is said before it is saved.
    const gaps = missingIn(day.parts, day.parts.map((part, p) => linesOf(st, part, p, draft, mem)), draft.res)
    const say = [gaps.none.length && t('No exercise: {0}', gaps.none.join(', ')), gaps.reps.length && t('Reps: {0}', gaps.reps.join(', ')), gaps.kg.length && t('Weight: {0}', gaps.kg.join(', ')), gaps.result.length && t('Result: {0}', gaps.result.map(p => partName(day.parts[p].kind)).join(', '))].filter(Boolean)
    if (say.length) confirmSheet({ title: t('Some of it is blank'), message: say.join('. ') + '. ' + t('Without it, your history will not have it. The text is kept.'), confirmText: t('Save as it is'), onConfirm: () => file(st) })
    else file(st)
  }
  const file = st => {
    const now = Date.now()
    const built = buildBoxWorkout(st, draft, { name: nameOf(day) || t('Box WOD'), d: date, min, now })
    if (findDuplicate({ ...st, workouts: (st.workouts || []).filter(w => w?.id === built.workout.id) }, built.workout)) { toast(t('That workout is already in your history.')); return }
    update(s => { appendLoggedWorkout(s, built, { now, allowDuplicate: true }) })
    clock.clear()
    keepDraft(null)
    toast(t('Workout saved'))
    nav('/history')
  }

  if (writing) return <div className="narrow">
    <Head title={t('My box’s WOD')} back="/home" />
    <p className="wod-note"><Icon name="clipboard" /><span>{t('Copy the session from your box’s app and paste it here as it is. The app reads it and you put right what it got wrong.')}</span></p>
    <div className="wod-acts" style={{ margin: '0 0 12px' }}><Button variant={draft.text.trim() ? 'tinted' : 'primary'} icon="clipboard" onClick={paste}>{t('Paste and read')}</Button></div>
    <TextArea className="bday-area" value={draft.text} maxLength={TEXT_MAX} aria-label={t('The text of the session')} spellCheck={false} autoCorrect="off"
      placeholder={'Strength: 5 sets\n5 Front Squat\n\nWOD: AMRAP 12\n10 Wall Ball (9/6)\n10 Burpees'} onChange={e => { clock.clear(); put({ text: e.target.value }) }} />
    <div className="wod-acts"><Button variant={draft.text.trim() ? 'primary' : 'tinted'} disabled={!draft.text.trim()} onClick={() => { setWriting(false); window.scrollTo(0, 0) }}>{t('Read it')}</Button></div>
  </div>

  return <div className="narrow">
    <Head title={t('My box’s WOD')} sub={day.title} back="/home" />
    {!day.parts.length && <p className="wod-note"><Icon name="warning" /><span>{t('I found no exercises in it. You can save it as it is, or edit the text.')}</span></p>}
    {two && <Section title={t('Which figure is yours?')}>
      <div className="wod-pad"><Segmented value={draft.which} onChange={which => put({ which })} options={[0, 1].map(i => ({ value: i, label: `${i ? t('The second') : t('The first')} (${fmtNum(two[i])})` }))} /></div>
    </Section>}
    {day.parts.map((part, p) => {
      const lines = linesOf(S, part, p, draft, mem)
      return <Section key={p} title={[partName(part.kind), part.title].filter(Boolean).join(' · ')}>
        <span className="bday-sub">{clockText(part.clock, Math.max(1, part.blocks.length)) || t('No clock in the text')}</span>
        {useful(part.kind) && lines.flat().some(l => l.move.half) && <span className="bday-sub">{t('In a pair, what you share counts half. Tap a line to change it.')}</span>}
        {clockFits(part) && (!clock.kept || clock.kept.p === p) && <div className="wod-pad"><Button variant="tinted" icon="stopwatch" onClick={() => (clock.kept ? clock.setOpen(true) : startClock(p))}>{clock.kept ? t('Back to the clock') : t('Start the clock')}</Button></div>}
        {clock.kept?.p === p && <BoxDayClock clock={clock} part={part} lines={lines} res={draft.res[p] || {}} setRes={x => setRes(p, x)} setScore={setScore(p)} scored={useful(part.kind)} which={draft.which} unit={unit} />}
        {lines.map((block, b) => <div key={b}>
          {part.blocks[b].label && <div className="bday-turn">{part.blocks[b].label}</div>}
          {part.blocks[b].notes.map((n, i) => <span key={i} className="bday-sub">{n}</span>)}
          {part.blocks[b].rest && <div className="bday-line"><span className="bday-sub" style={{ padding: '10px 0 0' }}>{t('Rest')}</span></div>}
          {block.map(l => <Line key={l.key} l={l} part={part} unit={unit} which={draft.which} edit={editor(l.key)} />)}
        </div>)}
        {part.notes.map((n, i) => <p key={'n' + i} className="wod-hint" style={{ paddingTop: 8 }}>{n}</p>)}
        {part.mixed && <div className="bday-ask"><p className="wod-note" style={{ margin: 0 }}><Icon name="warning" /><span>{t('This mixes lines like "21-15-9" with others that do not say how many rounds they are done. I counted those once. If they go in every round, write it in the text, for example "3 rounds".')}</span></p></div>}
        {part.unread.length > 0 && <div className="bday-ask"><p className="wod-note" style={{ margin: 0 }}><Icon name="warning" /><span>{t('I could not read this. It stays in the text: {0}', part.unread.join(' · '))}</span></p></div>}
        {useful(part.kind) && <Ask part={part} lines={lines} res={draft.res[p] || {}} set={x => setRes(p, x)} />}
      </Section>
    })}
    <Section title={t('When')} footer={t('Your sets, reps, metres, calories and weights go to your history. What nobody counted stays in the text, which is always kept.')}>
      <Row icon="calendar" title={t('Date')}><DateField compact value={date} max={today} onChange={d => put({ d })} label={t('Date')} /></Row>
      <div className="wod-pad"><Stepper label={t('Duration')} unit={t('min')} value={min} step={5} min={0} decimal={false} onChange={v => put({ min: Math.round(v) })} /></div>
    </Section>
    <div className="wod-acts">
      <Button variant="primary" icon="check" onClick={save}>{t('Save workout')}</Button>
      <div className="wod-duo"><Button icon="pencil" onClick={() => setWriting(true)}>{t('Edit the text')}</Button><Button icon="trash" onClick={drop}>{t('Delete')}</Button></div>
      <p className="wod-hint" style={{ textAlign: 'center' }}>{t('You can leave and come back: this note waits on this phone until you save it.')}</p>
    </div>
  </div>
}
