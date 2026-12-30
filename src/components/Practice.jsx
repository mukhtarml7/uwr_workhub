// Competition training: add one, mark who came, and read the attendance of a competition.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarPlus, ClipboardCheck, Trophy } from 'lucide-react'
import { Avatar, Badge, Modal, People } from './ui'
import { CardButton } from './ui/card'
import { LeaveFlag } from './Leave'
import { MoreTrainers } from './SessionDialogs'
import { useStore } from '../data/store'
import { fmtDate, fmtDay, toHm, toMin, today } from '../data/dates'
import { lengthText, lengthsWith } from '../data/classLength'
import { isTrainer, rankTrainers, takes } from '../data/training'
import { CAME, attended, cameText, groupIds, groupName, groupsFor, isUnmarked, studentsOf, trainable } from '../data/practices'

const LINK = 'font-medium text-brand-400 underline underline-offset-4'
const Problem = ({ children }) => (children ? <p role="alert" className="text-sm font-medium text-rose-400">{children}</p> : null)
const TONE = { Present: 'bg-emerald-500/15 text-emerald-400', Late: 'bg-amber-500/15 text-amber-400', Absent: 'bg-rose-500/10 text-rose-400' }
const useNames = () => { const { students } = useStore(); return (ids) => ids.map((id) => ({ id, name: students.find((s) => s.id === id)?.name ?? 'Student' })).sort((a, b) => a.name.localeCompare(b.name)) }

/** Present, Late or Absent for each student. */
function MarkList({ ids, value, onChange }) {
  const rows = useNames()(ids)
  if (!rows.length) return <p className="rounded-lg bg-zinc-800/60 p-3 text-sm text-zinc-400">No students in this group yet. Add them to the competition first.</p>
  return (
    <fieldset>
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2"><legend className="label float-left !mb-0">Attendance</legend><CardButton onClick={() => onChange(Object.fromEntries([...Object.entries(value), ...ids.map((id) => [id, value[id] || 'Present'])]))}>Mark the rest present</CardButton></div>
      <ul className="divide-y divide-zinc-700/70 rounded-lg bg-zinc-800/60 px-3">
        {rows.map(({ id, name }) => (
          <li key={id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 py-2"><span className="flex min-w-0 items-center gap-2.5 text-sm font-medium text-zinc-100"><Avatar name={name} />{name}</span>
            <span role="group" aria-label={`Attendance of ${name}`} className="flex gap-1">{CAME.map((v) => <button key={v} type="button" aria-pressed={value[id] === v} onClick={() => onChange({ ...value, [id]: v })} className={`min-h-7 rounded-md px-2.5 text-xs font-medium ${value[id] === v ? TONE[v] : 'bg-zinc-900 text-zinc-300'}`}>{v}</button>)}</span></li>
        ))}
      </ul>
    </fieldset>
  )
}

/** A new training, or another day, time, place or trainer for one that is booked. given: the competition, when it is clear from the page. */
export function PracticeForm({ practice, given, onClose, onDone }) {
  const store = useStore()
  const { competitions, entries, members, availability, leave, sessions, trials, practices, memberName, can, me, add, update } = store
  const runs = can('competitions'), open = practice ? competitions.filter((c) => c.id === practice.competitionId) : trainable(store)
  const [f, setF] = useState(() => {
    const c = practice?.competitionId || given || open[0]?.id || '', first = open.length && c ? groupsFor(competitions.find((x) => x.id === c), store)[0] : null
    return { competitionId: c, group: practice ? (practice.batchId ? `b:${practice.batchId}` : practice.teamId ? `t:${practice.teamId}` : '') : first?.key ?? '', date: today(), start: '16:00', minutes: 90, trainerIds: runs ? [] : [me], location: '', note: '', attendance: {}, ...practice, ...(practice && { minutes: toMin(practice.end) - toMin(practice.start) }) }
  })
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => { setProblem(''); setF({ ...f, [k]: e.target.value }) }
  const c = competitions.find((x) => x.id === f.competitionId), groups = c ? groupsFor(c, store) : [], group = groups.find((g) => g.key === f.group) || groups[0]
  const end = toHm(toMin(f.start || '0:00') + Number(f.minutes)), t0 = today(), past = f.date < t0, marks = !practice && f.date <= t0
  const ids = c && group ? groupIds({ competitionId: c.id, batchId: group.batchId, teamId: group.teamId }, entries) : []
  const ranked = rankTrainers(members.filter((m) => isTrainer(m) || f.trainerIds.includes(m.id) || m.id === c?.coachId), f.date || t0, f.start || '0:00', end, { availability, leave, sessions, trials, practices, ignoreId: practice?.id })
  const pickGroup = (key) => { const g = groups.find((x) => x.key === key); setProblem(''); setF({ ...f, group: key, attendance: {}, ...(runs && g?.batch && { trainerIds: [g.batch.trainerId, ...(g.batch.coTrainerIds || [])], start: g.batch.start, minutes: toMin(g.batch.end) - toMin(g.batch.start), location: g.batch.location }) }) }
  const save = async (e) => {
    e.preventDefault()
    const marked = ids.filter((id) => f.attendance[id])
    if (!f.trainerIds.length) { setProblem('Choose at least one trainer.'); return }
    if (toMin(end) >= 24 * 60) { setProblem('The training would end after midnight.'); return }
    if (marks && (past || marked.length) && (!ids.length || marked.length < ids.length)) { setProblem(ids.length ? 'Mark every student, or press Mark the rest present.' : 'There are no students in this group yet.'); return }
    const done = marks && marked.length > 0, clash = !done && ranked.find((r) => f.trainerIds.includes(r.m.id) && (r.st === 'busy' || (r.st === 'leave' && !(practice?.date === f.date && practice.trainerIds.includes(r.m.id)))))
    if (clash) { setProblem(`${clash.m.name} is ${clash.st === 'busy' ? 'already booked' : 'on leave'} then. Choose another time or trainer.`); return }
    const data = { date: f.date, start: f.start, end, location: f.location.trim(), trainerIds: f.trainerIds }
    setBusy(true)
    const ok = practice ? await update('practices', practice.id, data)
      : await add('practices', { ...data, competitionId: c.id, batchId: group?.batchId || '', teamId: group?.teamId || '', note: f.note.trim(), status: done ? 'Done' : 'Scheduled', attendance: done ? Object.fromEntries(ids.map((id) => [id, f.attendance[id]])) : {} })
    setBusy(false)
    if (ok) { onDone?.(f.date); onClose() } else setProblem('That did not save. The trainer may have something else then.')
  }
  return (
    <Modal open title={practice ? 'Change this training' : 'Competition training'} onClose={onClose}>
      {!open.length ? <p className="text-sm text-zinc-300">There is no running competition you train for.</p> : (
        <form onSubmit={save} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2 sm:col-span-1"><label className="label" htmlFor="pr-comp">Competition</label><select id="pr-comp" className="input" disabled={!!practice} value={f.competitionId} onChange={(e) => { const first = groupsFor(competitions.find((x) => x.id === e.target.value), store)[0]; setProblem(''); setF({ ...f, competitionId: e.target.value, group: first?.key ?? '', attendance: {} }) }}>{open.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
            <div className="col-span-2 sm:col-span-1"><label className="label" htmlFor="pr-group">Students</label>{practice ? <input id="pr-group" className="input" disabled value={groupName(practice, store)} readOnly /> : <select id="pr-group" className="input" value={group?.key ?? ''} onChange={(e) => pickGroup(e.target.value)}>{groups.map((g) => <option key={g.key} value={g.key}>{g.label}</option>)}</select>}</div>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="col-span-2 sm:col-span-1"><label className="label" htmlFor="pr-date">Date</label><input id="pr-date" type="date" required className="input" value={f.date} onChange={set('date')} /></div>
            <div><label className="label" htmlFor="pr-start">Start</label><input id="pr-start" type="time" step="900" required className="input" value={f.start} onChange={set('start')} /></div>
            <div><label className="label" htmlFor="pr-length">Length</label><select id="pr-length" className="input" value={f.minutes} onChange={set('minutes')}>{lengthsWith(f.minutes).map((m) => <option key={m} value={m}>{lengthText(m)}</option>)}</select></div>
          </div>
          {runs ? <MoreTrainers label={`Trainers for ${f.start}–${end}`} ranked={ranked} value={f.trainerIds} onChange={(trainerIds) => { setProblem(''); setF({ ...f, trainerIds }) }} />
            : <p className="text-sm text-zinc-300">Until {end}, with {f.trainerIds.map((id) => (id === me ? 'you' : memberName(id))).join(', ')}.</p>}
          <div><label className="label" htmlFor="pr-place">Place or link</label><input id="pr-place" className="input" maxLength={500} value={f.location} onChange={set('location')} placeholder="Room 2, school, or Meet link" /></div>
          {marks && <><MarkList ids={ids} value={f.attendance} onChange={(attendance) => { setProblem(''); setF({ ...f, attendance }) }} />
            <div><label className="label" htmlFor="pr-note">What was done (optional)</label><textarea id="pr-note" rows={2} maxLength={2000} className="input" value={f.note} onChange={set('note')} /></div>
            {!past && <p className="text-xs text-zinc-500">Not started yet? Save it without attendance and mark it later.</p>}</>}
          <div className="flex flex-wrap items-center justify-end gap-2"><span className="mr-auto"><Problem>{problem}</Problem></span><button type="button" className="btn-ghost" onClick={onClose}>Close</button><button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Saving' : practice ? 'Save the change' : ids.some((id) => f.attendance[id]) && marks ? 'Save attendance' : 'Save the training'}</button></div>
        </form>
      )}
    </Modal>
  )
}

/** One training: who it is for, who came, and marking it. */
export function PracticeDetails({ p, onClose, onMoved }) {
  const store = useStore()
  const { competitions, entries, compTeams, memberName, can, me, update } = store
  const c = competitions.find((x) => x.id === p.competitionId), runs = can('competitions')
  const mine = takes(p, me) || c?.coachId === me || compTeams.some((t) => t.id === p.teamId && t.coachId === me)
  const [mode, setMode] = useState('view')
  const [marks, setMarks] = useState(p.attendance)
  const [note, setNote] = useState(p.note || '')
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const ids = studentsOf(p, entries), names = useNames(), mayMark = (runs || mine) && p.status !== 'Cancelled' && p.date <= today(), mayMove = p.status === 'Scheduled' && (runs || p.createdBy === me)
  const save = async (patch) => { setBusy(true); const ok = await update('practices', p.id, patch); setBusy(false); if (ok) { setMode('view'); setProblem('') } else setProblem('That did not save. Try again.'); return ok }
  if (mode === 'change') return <PracticeForm practice={p} onClose={() => setMode('view')} onDone={onMoved} />
  return (
    <Modal open title={`Training, ${c?.name ?? 'competition'}`} onClose={onClose}>
      <div className="space-y-4">
        <div className="text-sm text-zinc-300">
          <p className="font-medium text-zinc-100">{fmtDay(p.date)}, {p.start}–{p.end}{p.location && !/^https?:/i.test(p.location) && `, ${p.location}`}{/^https?:/i.test(p.location) && <>, <a href={p.location} target="_blank" rel="noreferrer" className={LINK}>join online</a></>}</p>
          <p>{c && <Link to={`/competitions/${c.id}`} className={LINK}>{c.name}</Link>}, {p.batchId ? <Link to={`/batches?batch=${p.batchId}`} className={LINK}>{groupName(p, store)}</Link> : groupName(p, store).toLowerCase().startsWith('everyone') ? 'everyone in it' : groupName(p, store)}, with {p.trainerIds.map(memberName).join(' and ')}</p>
          {p.trainerIds.map((id) => <LeaveFlag key={id} x={{ ...p, trainerId: id }} className="mt-1 mr-1" />)}
          {p.status === 'Cancelled' && <p className="mt-2"><Badge value="Cancelled" /></p>}
        </div>
        {mode === 'mark' ? <>
          <MarkList ids={ids} value={marks} onChange={(v) => { setProblem(''); setMarks(v) }} />
          <div><label className="label" htmlFor="pd-note">What was done (optional)</label><textarea id="pd-note" rows={2} maxLength={2000} className="input" value={note} onChange={(e) => setNote(e.target.value)} /></div>
          <div className="flex flex-wrap items-center justify-end gap-2"><span className="mr-auto"><Problem>{problem}</Problem></span><button type="button" className="btn-ghost" onClick={() => setMode('view')}>Back</button>
            <button type="button" className="btn-primary" disabled={busy || !ids.length} onClick={() => (ids.every((id) => marks[id]) ? save({ attendance: marks, note: note.trim(), status: 'Done' }) : setProblem('Mark every student, or press Mark the rest present.'))}>Save attendance</button></div>
        </> : <>
          <section aria-label="Students">
            <h3 className="mb-2 font-display text-base font-bold tracking-tight">{p.status === 'Done' ? cameText(p) : ids.length ? `${ids.length} ${ids.length === 1 ? 'student' : 'students'}` : 'No students yet'}</h3>
            {ids.length > 0 && <ul className="divide-y divide-zinc-700/70 rounded-lg bg-zinc-800/60 px-3">{names(ids).map(({ id, name }) => <li key={id} className="flex items-center gap-3 py-2 text-sm"><Avatar name={name} /><Link to={`/students/${id}`} className="min-w-0 flex-1 truncate font-medium text-zinc-100 hover:underline">{name}</Link>{p.attendance[id] && <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${TONE[p.attendance[id]]}`}>{p.attendance[id]}</span>}</li>)}</ul>}
            {p.markedBy && p.status === 'Done' && <p className="mt-2 text-xs text-zinc-500">Marked by {memberName(p.markedBy)}</p>}
            {p.note && <p className="mt-2 whitespace-pre-wrap text-sm text-zinc-300">{p.note}</p>}
          </section>
          <Problem>{problem}</Problem>
          {mode === 'cancel' ? <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/[0.04] p-3 text-sm"><span>Cancel this training? It leaves every trainer’s calendar.</span><span className="flex gap-2"><button type="button" className="btn-ghost" onClick={() => setMode('view')}>Keep it</button><button type="button" className="btn-primary" disabled={busy} onClick={async () => { if (await save({ status: 'Cancelled' })) onClose() }}>Yes, cancel it</button></span></div>
            : <div className="flex flex-wrap items-center justify-end gap-2">
              {mayMove && <><button type="button" className="btn mr-auto text-rose-400 hover:bg-rose-500/10" onClick={() => setMode('cancel')}>Cancel training</button><button type="button" className="btn-ghost" onClick={() => setMode('change')}>{runs ? 'Change time or trainers' : 'Change time'}</button></>}
              {mayMark && <button type="button" className="btn-primary" onClick={() => { setMarks(p.attendance); setMode('mark') }}><ClipboardCheck size={15} aria-hidden="true" /> {p.status === 'Done' ? 'Edit attendance' : 'Mark attendance'}</button>}
            </div>}
        </>}
      </div>
    </Modal>
  )
}

/** A training in the week on Sessions. */
export function PracticeCard({ p, onOpen }) {
  const store = useStore(), { competitions, entries, memberName, can, me } = store
  const c = competitions.find((x) => x.id === p.competitionId), due = isUnmarked(p) && (can('competitions') || takes(p, me)), names = p.trainerIds.map(memberName)
  return (
    <div className={`lift relative cursor-pointer overflow-hidden rounded-lg bg-zinc-900 text-xs shadow-[var(--shadow-stock)] ${due ? 'ring-2 ring-amber-500' : ''}`}>
      <p className="flex items-center gap-1.5 bg-brick px-3 py-2 font-medium text-snow"><Trophy size={14} aria-hidden="true" /> Competition</p>
      <div className="p-3">
        <div className="flex flex-wrap items-center justify-between gap-1"><span className="font-semibold tabular-nums text-zinc-200">{p.start}–{p.end}</span>{p.status === 'Done' && <Badge value="Completed" />}</div>
        <button type="button" onClick={() => onOpen(p.id)} className="mt-1 block w-full break-words text-left font-display text-base font-bold leading-snug tracking-tight text-zinc-100 after:absolute after:inset-0 after:rounded-lg hover:underline">{c?.name ?? 'Competition'}<span className="sr-only">, open the training</span></button>
        <p className="text-zinc-500">{groupName(p, store)}, {p.status === 'Done' ? cameText(p) : `${studentsOf(p, entries).length} student${studentsOf(p, entries).length === 1 ? '' : 's'}`}</p>
        <p className="mt-2 text-zinc-400"><People names={names} max={3} size="h-5 w-5" /><span className="mt-1 block break-words">{names.join(', ')}</span></p>
        {p.location && !/^https?:/i.test(p.location) && <p className="mt-1 truncate text-zinc-500">{p.location}</p>}
        {due && <p className="mt-2 font-medium text-amber-400">Attendance to mark</p>}
      </div>
    </div>
  )
}

/** On a competition's own page: every training with who came, and each student's total. */
export function CompetitionTraining({ competition }) {
  const store = useStore(), { practices, entries, memberName } = store
  const [adding, setAdding] = useState(false)
  const [open, setOpen] = useState('')
  const [all, setAll] = useState(false)
  const names = useNames(), mine = practices.filter((p) => p.competitionId === competition.id && p.status !== 'Cancelled').sort((a, b) => (b.date + b.start).localeCompare(a.date + a.start))
  const may = groupsFor(competition, store).length > 0, shown = all ? mine : mine.slice(0, 8), p = practices.find((x) => x.id === open)
  const came = names([...new Set([...groupIds({ competitionId: competition.id }, entries), ...mine.flatMap((x) => Object.keys(x.attendance))])]).map((s) => ({ ...s, ...attended(s.id, mine) })).filter((s) => s.of)
  if (!mine.length && !may) return null
  return (
    <section aria-labelledby="comp-training" className="anim-item panel mt-5 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="comp-training" className="font-display text-lg font-bold tracking-tight">Training and attendance</h2>
        {may && <button type="button" className="btn-primary print:hidden" onClick={() => setAdding(true)}><CalendarPlus size={16} aria-hidden="true" /> Add training</button>}</div>
      {!mine.length ? <p className="mt-2 text-sm text-zinc-500">No training yet. Press Add training, choose the date and time, and mark who came.</p> : (
        <div className={`mt-3 grid gap-x-8 gap-y-5 ${came.length ? 'lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]' : ''}`}>
          <div>
            <ul className="divide-y divide-zinc-700/70">{shown.map((x) => (
              <li key={x.id} className="relative flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 text-sm">
                <button type="button" className="card-open min-h-6 w-40 text-left font-medium tabular-nums text-zinc-100" onClick={() => setOpen(x.id)}>{fmtDate(x.date)}, {x.start}–{x.end}<span className="sr-only">, open the training</span></button>
                <span className="min-w-0 flex-1 basis-40 text-zinc-400">{groupName(x, store)}, with {x.trainerIds.map(memberName).join(', ')}</span>
                <span className={`font-medium ${x.status === 'Done' ? 'text-emerald-400' : isUnmarked(x) ? 'text-amber-400' : 'text-zinc-400'}`}>{x.status === 'Done' ? cameText(x) : isUnmarked(x) ? 'Not marked yet' : 'Booked'}</span>
              </li>))}</ul>
            {mine.length > 8 && <button type="button" className="mt-2 min-h-6 text-sm font-medium text-brand-400 underline underline-offset-4 print:hidden" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${mine.length}`}</button>}
          </div>
          {came.length > 0 && <div><h3 className="mb-1 text-sm font-medium text-zinc-400">Attendance of each student</h3>
            <ul className="divide-y divide-zinc-700/70">{came.map((s) => <li key={s.id} className="flex items-center justify-between gap-3 py-2 text-sm"><span className="min-w-0 truncate font-medium text-zinc-200">{s.name}</span><span className="tabular-nums text-zinc-400">{s.came} of {s.of}, {Math.round((s.came / s.of) * 100)}%</span></li>)}</ul></div>}
        </div>
      )}
      {adding && <PracticeForm given={competition.id} onClose={() => setAdding(false)} />}
      {p && <PracticeDetails key={p.id} p={p} onClose={() => setOpen('')} />}
    </section>
  )
}
