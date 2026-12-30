// Batches on the Sessions page: the list, one batch with all its students, and one class of the batch for everybody at once.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarPlus, Pencil, UserMinus, UserPlus, Users } from 'lucide-react'
import { Avatar, Badge, EmptyState, Modal, People } from './ui'
import { CardButton } from './ui/card'
import CourseCover from './CourseCover'
import { MoreTrainers, TrainerPicker } from './SessionDialogs'
import { StudentPicker } from './YearPlans'
import { useStore } from '../data/store'
import { DAY_NAMES, addDaysIso, fmtDate, fmtDay, toHm, toMin, today } from '../data/dates'
import { isTrainer, rankTrainers, sessionDue, takes, trainersOf } from '../data/training'
import { inOrder, isOver } from '../data/competitions'
import { isComing, withoutText } from '../data/practices'
import { leaveTill } from '../data/leave'
import { LeaveFlag } from './Leave'
import { classWord, lengthText, lengthsWith, startPlan, usualMinutes } from '../data/classLength'
import { batchClasses, batchMinutes, batchTime, bookedText, inBatch, isAhead, nextDay } from '../data/batches'

const LINK = 'font-medium text-brand-400 underline underline-offset-4'
const Problem = ({ children }) => (children ? <p role="alert" className="text-sm font-medium text-rose-400">{children}</p> : null)
const many = (n) => `${n} ${n === 1 ? 'student' : 'students'}`
const Confirm = ({ text, no = 'Keep it', yes, busy, onNo, onYes }) => (
  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/[0.04] p-3 text-sm"><span className="min-w-0 flex-1 basis-56">{text}</span><span className="flex gap-2"><button type="button" className="btn-ghost" onClick={onNo}>{no}</button><button type="button" className="btn-primary" disabled={busy} onClick={onYes}>{yes}</button></span></div>
)

/** Name, course or competition, days, time, trainers and place. Classes already booked follow a change. */
export function BatchForm({ batch, onDone, onBack }) {
  const { courses, competitions, members, availability, leave, sessions, trials, practices, add, update, batchAction, error, can } = useStore()
  const forCourses = can('classes') ? courses : [], forComps = can('competitions') ? inOrder(competitions).filter((c) => !isOver(c) || c.id === batch?.competitionId) : []
  const [f, setF] = useState(() => ({ name: '', about: batch ? (batch.competitionId ? `k:${batch.competitionId}` : `c:${batch.courseId}`) : forCourses[0] ? `c:${forCourses[0].id}` : forComps[0] ? `k:${forComps[0].id}` : '', trainerId: '', coTrainerIds: [], days: [], start: '16:00', location: '', status: 'Active', note: '', ...batch, minutes: batch ? batchMinutes(batch) : 90 }))
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => { setProblem(''); setF({ ...f, [k]: e.target.value }) }
  const end = toHm(toMin(f.start || '0:00') + Number(f.minutes)), date = nextDay(f.days, addDaysIso(today(), 1))
  const ranked = rankTrainers(members.filter((m) => isTrainer(m) || m.id === f.trainerId), date, f.start || '0:00', end, { availability, leave, sessions, trials, practices, batchId: batch?.id })
  const comp = f.about.startsWith('k:'), ahead = !batch ? 0 : comp ? practices.filter((p) => p.batchId === batch.id && p.start === batch.start && isComing(p)).length : batchClasses(sessions).filter((c) => c.batchId === batch.id && c.start === batch.start && isAhead(c)).length
  const save = async (e) => {
    e.preventDefault()
    if (!f.days.length) { setProblem('Choose at least one day.'); return }
    if (!f.trainerId) { setProblem('Choose the trainer.'); return }
    if (toMin(end) >= 24 * 60) { setProblem('The class would end after midnight.'); return }
    setBusy(true)
    const data = { name: f.name.trim(), days: [...f.days].sort(), start: f.start, end, location: f.location.trim(), status: f.status, note: f.note.trim() }
    const who = { trainerId: f.trainerId, coTrainerIds: f.coTrainerIds.filter((id) => id !== f.trainerId) }
    const { error: wrong, rec } = batch && comp ? { error: await update('batches', batch.id, { ...data, ...who }) ? '' : 'That did not save. A trainer has something else at one of the booked times.' }
      : batch ? await batchAction('save', { p_batch: batch.id, p_new: { ...data, trainer: f.trainerId, co: who.coTrainerIds } })
        : { rec: await add('batches', { ...data, ...who, courseId: comp ? '' : f.about.slice(2), competitionId: comp ? f.about.slice(2) : '' }) }
    setBusy(false)
    if (wrong || (!batch && !rec)) setProblem(wrong || error || 'That did not save. Try again.'); else onDone(rec)
  }
  return (
    <form onSubmit={save} className="grid grid-cols-2 gap-3">
      <div className="col-span-2 sm:col-span-1"><label className="label" htmlFor="ba-name">Batch name</label><input id="ba-name" required maxLength={120} className="input" value={f.name} onChange={set('name')} placeholder="Friday 3 PM Spike" /></div>
      <div className="col-span-2 sm:col-span-1"><label className="label" htmlFor="ba-course">Course or competition</label><select id="ba-course" className="input" disabled={!!batch} value={f.about} onChange={set('about')}>
        {forCourses.length > 0 && <optgroup label="Courses">{forCourses.map((c) => <option key={c.id} value={`c:${c.id}`}>{c.name}{c.level ? `, ${c.level}` : ''}</option>)}</optgroup>}
        {forComps.length > 0 && <optgroup label="Competitions">{forComps.map((c) => <option key={c.id} value={`k:${c.id}`}>{c.name}{c.season ? `, ${c.season}` : ''}</option>)}</optgroup>}</select></div>
      <fieldset className="col-span-2"><legend className="label">Days</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-1">{DAY_NAMES.map((d, i) => <label key={d} className="flex min-h-7 items-center gap-1.5 text-sm text-zinc-200"><input type="checkbox" className="h-4 w-4 accent-brand-500" checked={f.days.includes(i)} onChange={() => { setProblem(''); setF({ ...f, days: f.days.includes(i) ? f.days.filter((x) => x !== i) : [...f.days, i] }) }} />{d}</label>)}</div></fieldset>
      <div><label className="label" htmlFor="ba-start">Start</label><input id="ba-start" type="time" step="900" required className="input" value={f.start} onChange={set('start')} /></div>
      <div><label className="label" htmlFor="ba-length">Length</label><select id="ba-length" className="input" value={f.minutes} onChange={set('minutes')}>{lengthsWith(f.minutes).map((m) => <option key={m} value={m}>{lengthText(m)}</option>)}</select></div>
      <div className="col-span-2"><p className="label">Main trainer for {f.start}–{end}{f.days.length > 0 && `, checked for ${fmtDate(date)}`}</p><TrainerPicker ranked={ranked} value={f.trainerId} onChange={(trainerId) => { setProblem(''); setF({ ...f, trainerId }) }} usualId={batch?.trainerId} usualNote="(now)" /></div>
      <div className="col-span-2"><MoreTrainers label="Other trainers (optional)" ranked={ranked.filter((r) => r.m.id !== f.trainerId)} value={f.coTrainerIds.filter((id) => id !== f.trainerId)} onChange={(coTrainerIds) => { setProblem(''); setF({ ...f, coTrainerIds }) }} hint={comp ? 'Every trainer gets the trainings in their schedule and sees the students of this batch.' : 'Every trainer gets the classes in their schedule and sees the students of this batch. The report is asked of the main trainer.'} /></div>
      <div className={batch ? 'col-span-2 sm:col-span-1' : 'col-span-2'}><label className="label" htmlFor="ba-place">Place or link</label><input id="ba-place" className="input" value={f.location} onChange={set('location')} placeholder="Room 2, school, or Meet link" /></div>
      {batch && <div className="col-span-2 sm:col-span-1"><label className="label" htmlFor="ba-status">Status</label><select id="ba-status" className="input" value={f.status} onChange={set('status')}><option>Active</option><option>Finished</option></select></div>}
      <div className="col-span-2"><label className="label" htmlFor="ba-note">Note (optional)</label><input id="ba-note" className="input" maxLength={1000} value={f.note} onChange={set('note')} /></div>
      {ahead > 0 && <p className="col-span-2 text-xs text-zinc-500">A new time, trainer or place also changes the {comp ? `${ahead} ${ahead === 1 ? 'training' : 'trainings'}` : classWord(ahead)} already booked. New days count for the {comp ? 'trainings' : 'classes'} you book from now on.</p>}
      <div className="col-span-2 flex flex-wrap items-center justify-end gap-2"><span className="mr-auto"><Problem>{problem}</Problem></span>{onBack && <button type="button" className="btn-ghost" onClick={onBack}>Back</button>}<button type="submit" className="btn-primary" disabled={busy || !f.about}>{batch ? 'Save' : 'Next: add students'}</button></div>
    </form>
  )
}

function AddStudents({ batch, onDone, onBack }) {
  const store = useStore()
  const { students, enrolments, courses, sessions, batchAction, batches } = store
  const [who, setWho] = useState([])
  const [tell, setTell] = useState(true)
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const course = courses.find((c) => c.id === batch.courseId), size = batchMinutes(batch)
  const mine = (id) => enrolments.find((e) => e.studentId === id && e.courseId === batch.courseId && ['Active', 'Paused'].includes(e.status))
  const inActive = (e) => e?.batchId && batches.some((b) => b.id === e.batchId && b.status === 'Active')
  const free = students.filter((s) => s.status === 'Active' && !inActive(mine(s.id))).sort((a, b) => !!mine(b.id) - !!mine(a.id) || a.name.localeCompare(b.name))
  const fresh = who.filter((id) => !mine(id)).length
  const ahead = batchClasses(sessions).filter((c) => c.batchId === batch.id && isAhead(c)).length
  const save = async (e) => {
    e.preventDefault()
    if (!who.length) { setProblem('Choose at least one student.'); return }
    setBusy(true)
    const p = startPlan(course, size)
    const { result, error } = await batchAction('add', { p_batch: batch.id, p_students: who, p_plan: { planned: p.sessionsPlanned, minutes: p.classMinutes ?? null, hours: p.courseHours ?? null }, p_tell: tell })
    setBusy(false)
    if (error) { setProblem(error); return }
    const odd = who.filter((id) => { const x = mine(id), u = x && usualMinutes(x, course, sessions); return u && u !== size }).map((id) => students.find((s) => s.id === id).name)
    onDone([`Added ${many(who.length)}.`, result ? `Booked ${result} student ${result === 1 ? 'place' : 'places'} in the classes ahead.` : '', odd.length ? `${odd.join(', ')} had classes of another length. Check Class length on their page, so the course hours stay right.` : ''].filter(Boolean).join(' '))
  }
  return (
    <form onSubmit={save} className="space-y-4">
      <StudentPicker students={free} value={who} onChange={(v) => { setProblem(''); setWho(v) }} />
      <p className="text-xs text-zinc-500">{[`Students who already take ${course?.name ?? 'this course'} are first in the list.`, fresh > 0 && `${many(fresh)} will be enrolled in it.`, ahead > 0 && `New students join the ${classWord(ahead)} already booked.`].filter(Boolean).join(' ')}</p>
      {ahead > 0 && <label className="flex min-h-7 items-center gap-2 text-sm text-zinc-200"><input type="checkbox" className="h-4 w-4 accent-brand-500" checked={tell} onChange={(e) => setTell(e.target.checked)} />Tell their parents about the classes</label>}
      <div className="flex flex-wrap items-center justify-end gap-2"><span className="mr-auto"><Problem>{problem}</Problem></span><button type="button" className="btn-ghost" onClick={onBack}>Back</button><button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Adding' : who.length > 1 ? `Add ${many(who.length)}` : 'Add to the batch'}</button></div>
    </form>
  )
}

function BookBatch({ batch, group, onDone, onBack }) {
  const { sessions, batchAction, memberName } = useStore()
  const last = batchClasses(sessions).filter((c) => c.batchId === batch.id).at(-1)
  const left = Math.max(0, ...group.map(({ e }) => e.sessionsPlanned - sessions.filter((s) => s.enrolmentId === e.id && ['Scheduled', 'Completed'].includes(s.status)).length))
  const rest = Math.min(52, Math.ceil(left / batch.days.length))
  const [f, setF] = useState(() => { const next = last ? addDaysIso(last.date, 1) : ''; return { from: nextDay(batch.days, next > today() ? next : addDaysIso(today(), 1)), weeks: rest || 1, trainer: true, parent: true } })
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const book = async (e) => {
    e.preventDefault()
    setBusy(true)
    const { result, error } = await batchAction('book', { p_batch: batch.id, p_from: f.from, p_weeks: Number(f.weeks), p_tell: f.trainer && f.parent ? 'both' : f.trainer ? 'trainer' : f.parent ? 'parent' : 'none' })
    setBusy(false)
    if (error) setProblem(error); else onDone([bookedText(result), withoutText(result.without || [], memberName)].filter(Boolean).join(' '))
  }
  return (
    <form onSubmit={book} className="space-y-4">
      <p className="text-sm text-zinc-300">{batchTime(batch)}, for all {many(group.length)}. Nobody gets more classes than their course has.</p>
      <div className="grid grid-cols-2 gap-3">
        <div><label className="label" htmlFor="bb-from">From</label><input id="bb-from" type="date" required min={today()} className="input" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} /></div>
        <div><label className="label" htmlFor="bb-weeks">For how long</label><select id="bb-weeks" className="input" value={f.weeks} onChange={(e) => setF({ ...f, weeks: e.target.value })}>{[...new Set([1, 2, 4, 6, 8, 10, 12, 16, rest || 1])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{n} {n === 1 ? 'week' : 'weeks'}{n === rest ? ' (rest of the course)' : ''}</option>)}</select></div>
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-zinc-200">{[['trainer', batch.coTrainerIds?.length ? 'Tell the trainers' : 'Tell the trainer'], ['parent', 'Tell the parents']].map(([k, label]) => <label key={k} className="flex min-h-7 items-center gap-2"><input type="checkbox" className="h-4 w-4 accent-brand-500" checked={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.checked })} />{label}</label>)}</div>
      <div className="flex flex-wrap items-center justify-end gap-2"><span className="mr-auto"><Problem>{problem}</Problem></span><button type="button" className="btn-ghost" onClick={onBack}>Back</button><button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Booking' : 'Book the classes'}</button></div>
    </form>
  )
}

/** One batch: everybody in it, with add and remove, and the classes ahead. batch is null for a new one. */
export function BatchDetails({ batch, start, onClose, onOpen, onOpenClass }) {
  const store = useStore()
  const { courses, sessions, memberName, can, heads, batchAction, remove } = store
  const runs = can('classes')
  const [mode, setMode] = useState(batch ? start || 'view' : 'new')
  const [said, setSaid] = useState('')
  const [problem, setProblem] = useState('')
  const [out, setOut] = useState('')
  const [busy, setBusy] = useState(false)
  const done = (text) => { setSaid(text || ''); setMode('view') }
  if (!batch) return <Modal open title="New batch" onClose={onClose}><BatchForm onDone={(rec) => onOpen(rec.id)} /></Modal>
  const course = courses.find((c) => c.id === batch.courseId), group = inBatch(batch, store)
  const classes = batchClasses(sessions).filter((c) => c.batchId === batch.id), ahead = classes.filter(isAhead)
  const act = async (action, args) => { setBusy(true); const { result, error } = await batchAction(action, { p_batch: batch.id, ...args }); setBusy(false); setProblem(error || ''); return error ? null : { result } }
  const go = (m) => { setSaid(''); setProblem(''); setOut(''); setMode(m) }
  return (
    <Modal open title={{ add: `Add students to ${batch.name}`, book: `Book classes for ${batch.name}`, edit: 'Edit the batch' }[mode] || batch.name} onClose={onClose} width={600}>
      {mode === 'edit' ? <BatchForm batch={batch} onBack={() => go('view')} onDone={() => done('Saved.')} />
        : mode === 'add' ? <AddStudents batch={batch} onBack={() => go('view')} onDone={done} />
          : mode === 'book' ? <BookBatch batch={batch} group={group} onBack={() => go('view')} onDone={done} /> : (
            <div className="space-y-5">
              <div className="text-sm text-zinc-300">
                <p className="font-medium text-zinc-100">{batchTime(batch)}</p>
                <p>{course && <Link to={`/courses/${course.id}`} className={LINK}>{course.name}</Link>}, with {trainersOf(batch).map(memberName).join(' and ')}{batch.location && (/^https?:/i.test(batch.location) ? <>, <a href={batch.location} target="_blank" rel="noreferrer" className={LINK}>online</a></> : `, ${batch.location}`)}</p>
                {batch.note && <p className="mt-1 text-zinc-400">{batch.note}</p>}
                {batch.status !== 'Active' && <p className="mt-2"><Badge value={batch.status} /></p>}
              </div>
              {said && <p role="status" className="rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-400">{said}</p>}
              <Problem>{problem}</Problem>
              <section aria-label="Students">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h3 className="font-display text-base font-bold tracking-tight">{group.length ? many(group.length) : 'No students yet'}</h3>
                  {runs && batch.status === 'Active' && <CardButton strong={!group.length} onClick={() => go('add')}><UserPlus size={14} aria-hidden="true" /> Add students</CardButton>}</div>
                <ul className="divide-y divide-zinc-700/70 rounded-lg bg-zinc-800/60 px-3">
                  {group.map(({ e, name }) => {
                    const mine = sessions.filter((s) => s.enrolmentId === e.id), n = (st) => mine.filter((s) => s.status === st).length, coming = ahead.filter((c) => c.rows.some((r) => r.enrolmentId === e.id)).length
                    return (
                      <li key={e.id} className="py-2">
                        <div className="flex items-center gap-3"><Avatar name={name} /><div className="min-w-0 flex-1"><Link to={`/students/${e.studentId}`} className="block truncate text-sm font-medium text-zinc-100 hover:underline">{name}</Link><p className="text-xs text-zinc-400">{n('Completed')} of {classWord(e.sessionsPlanned)} done, {n('Scheduled')} booked</p></div>
                          {runs && <button type="button" className="btn-ghost h-8 px-2 text-xs" aria-label={`Remove ${name} from the batch`} onClick={() => { setSaid(''); setProblem(''); setOut(e.id) }}><UserMinus size={14} aria-hidden="true" /> Remove</button>}</div>
                        {out === e.id && <div className="mt-2"><Confirm busy={busy} no="Keep" yes="Yes, remove" onNo={() => setOut('')} onYes={async () => { if (await act('remove', { p_enrolment: e.id })) { setOut(''); setSaid(`${name} is out of the batch.`) } }} text={`Remove ${name}? ${coming ? `Their ${classWord(coming)} still to come ${coming === 1 ? 'is' : 'are'} cancelled.` : ''} Past classes, reports and the course stay.`} /></div>}
                      </li>
                    )
                  })}
                </ul>
              </section>
              <section aria-label="Classes ahead">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h3 className="font-display text-base font-bold tracking-tight">{ahead.length ? `${classWord(ahead.length)} ahead` : 'No classes booked'}</h3>
                  {runs && batch.status === 'Active' && group.length > 0 && <CardButton strong={!ahead.length} onClick={() => go('book')}><CalendarPlus size={14} aria-hidden="true" /> Book classes</CardButton>}</div>
                {ahead.length > 0 && <ul className="flex flex-wrap gap-2">{ahead.map((c) => <li key={c.key}><button type="button" className="rounded-full bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700" onClick={() => onOpenClass(c.key)}>{fmtDate(c.date)}, {c.start}{c.rows.length !== group.length && ` (${many(c.rows.length)})`}</button></li>)}</ul>}
              </section>
              {runs && (mode === 'delete' ? <Confirm busy={busy} yes="Yes, delete" onNo={() => go('view')} onYes={async () => { if (await remove('batches', batch.id)) onClose() }} text="Delete this batch? The students and their course stay." />
                : <div className="flex flex-wrap justify-between gap-2">{heads('classes') && !sessions.some((s) => s.batchId === batch.id) ? <button type="button" className="btn text-rose-400 hover:bg-rose-500/10" onClick={() => go('delete')}>Delete</button> : <span />}<button type="button" className="btn-ghost" onClick={() => go('edit')}><Pencil size={14} aria-hidden="true" /> Edit the batch</button></div>)}
            </div>
          )}
    </Modal>
  )
}

/** One class of a batch: who is in it, their reports, and moving or cancelling it for everybody. */
export function BatchClass({ c, onClose, onReport, onOpenBatch, onOpenOne, onMoved }) {
  const { batches, students, members, availability, leave, sessions, trials, practices, memberName, can, me, batchAction } = useStore()
  const b = batches.find((x) => x.id === c.batchId), runs = can('classes'), left = c.rows.filter((r) => r.status === 'Scheduled')
  const [mode, setMode] = useState('view')
  const [f, setF] = useState({ date: c.date, start: c.start, minutes: toMin(c.end) - toMin(c.start), trainerId: c.trainerId, coTrainerIds: c.coTrainerIds, location: c.location || '' })
  const [problem, setProblem] = useState('')
  const [saving, setSaving] = useState(false)
  const end = toHm(toMin(f.start || '0:00') + Number(f.minutes))
  const ranked = mode === 'change' ? rankTrainers(members.filter((m) => isTrainer(m) || m.id === c.trainerId), f.date, f.start || '0:00', end, { availability, leave, sessions, trials, practices, batchId: c.batchId }) : []
  const chosen = ranked.find((r) => r.m.id === f.trainerId), busy = chosen?.st === 'busy'
  const away = chosen?.st === 'leave' && !(f.trainerId === c.trainerId && f.date === c.date)
  const others = ranked.filter((r) => r.m.id !== f.trainerId && (!['busy', 'leave'].includes(r.st) || f.coTrainerIds.includes(r.m.id)))
  const stuck = others.find((r) => f.coTrainerIds.includes(r.m.id) && ['busy', 'leave'].includes(r.st))
  const save = async (p_new) => {
    setSaving(true)
    const { error } = await batchAction('class', { p_batch: c.batchId, p_date: c.date, p_start: c.start, p_new })
    setSaving(false)
    if (error) setProblem(error); else if (p_new) onMoved(f.date); else onClose()
  }
  return (
    <Modal open title={mode === 'change' ? 'Change this class for everybody' : `Class, ${b?.name ?? 'batch'}`} onClose={onClose}>
      {mode === 'change' ? (
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (toMin(end) >= 24 * 60) setProblem('The class would end after midnight.'); else save({ date: f.date, start: f.start, end, trainer: f.trainerId, co: f.coTrainerIds.filter((id) => id !== f.trainerId), location: f.location.trim() }) }}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="col-span-2 sm:col-span-1"><label className="label" htmlFor="bc-date">Date</label><input id="bc-date" type="date" required className="input" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></div>
            <div><label className="label" htmlFor="bc-start">Start</label><input id="bc-start" type="time" step="900" required className="input" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} /></div>
            <div><label className="label" htmlFor="bc-length">Length</label><select id="bc-length" className="input" value={f.minutes} onChange={(e) => setF({ ...f, minutes: e.target.value })}>{lengthsWith(f.minutes).map((m) => <option key={m} value={m}>{lengthText(m)}</option>)}</select></div>
          </div>
          <div><p className="label">Trainer for {f.start}–{end}</p><TrainerPicker ranked={ranked} value={f.trainerId} onChange={(trainerId) => setF({ ...f, trainerId })} usualId={c.trainerId} usualNote="(now)" /></div>
          {(others.length > 0 || f.coTrainerIds.length > 0) && <MoreTrainers label="Other trainers in this class" ranked={others} value={f.coTrainerIds.filter((id) => id !== f.trainerId)} onChange={(coTrainerIds) => setF({ ...f, coTrainerIds })} />}
          <div><label className="label" htmlFor="bc-place">Place or link</label><input id="bc-place" className="input" value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} /></div>
          <p className="text-xs text-zinc-500">Only this class changes. To change every class, edit the batch.</p>
          <Problem>{busy ? `${memberName(f.trainerId)} already has a class or a trial then.` : away ? `${memberName(f.trainerId)} is on leave ${leaveTill(chosen.away)}. Choose another trainer or day.` : stuck ? `${stuck.m.name} can’t come then. Untick them, or choose another time.` : problem}</Problem>
          <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={() => setMode('view')}>Back</button><button type="submit" className="btn-primary" disabled={busy || away || !!stuck || saving}>Save the change</button></div>
        </form>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-zinc-300">{fmtDay(c.date)}, {c.start}–{c.end}, with {trainersOf(c).map(memberName).join(' and ')}{c.location && !/^https?:/i.test(c.location) && `, ${c.location}`}{/^https?:/i.test(c.location) && <>, <a href={c.location} target="_blank" rel="noreferrer" className={LINK}>join online</a></>}</p>
          {left[0] && <LeaveFlag x={left[0]} />}
          <ul aria-label="Students in this class" className="divide-y divide-zinc-700/70 rounded-lg bg-zinc-800/60 px-3">
            {c.rows.map((r) => ({ r, name: students.find((s) => s.id === r.studentId)?.name ?? 'Student' })).sort((x, y) => x.name.localeCompare(y.name)).map(({ r, name }) => (
              <li key={r.id} className="flex items-center gap-3 py-2"><Avatar name={name} /><button type="button" className="min-w-0 flex-1 truncate text-left text-sm font-medium text-zinc-100 hover:underline" onClick={() => onOpenOne(r.id)}>{name}<span className="sr-only">, open their class</span></button>
                {r.status !== 'Scheduled' ? <Badge value={r.status} /> : (runs || takes(r, me)) && sessionDue(r, today()) && <button type="button" className="btn-primary h-8 px-3 text-xs" aria-label={`Log feedback for ${name}`} onClick={() => onReport(r)}>Log feedback</button>}</li>
            ))}
          </ul>
          <Problem>{problem}</Problem>
          {mode === 'cancel' ? <Confirm busy={saving} yes="Yes, cancel it" onNo={() => setMode('view')} onYes={() => save(null)} text={`Cancel this class for ${left.length === 1 ? 'the student' : `all ${left.length} students`}? It leaves the calendar.`} /> : (
            <div className="flex flex-wrap items-center justify-end gap-2">
              {runs && left.length > 0 && <><button type="button" className="btn mr-auto text-rose-400 hover:bg-rose-500/10" onClick={() => setMode('cancel')}>Cancel class</button><button type="button" className="btn-ghost" onClick={() => setMode('change')}>Change time or trainer</button></>}
              <button type="button" className="btn-primary" onClick={() => onOpenBatch(c.batchId)}><Users size={15} aria-hidden="true" /> {runs ? 'Add or remove students' : 'See the batch'}</button>
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}

/** The class of a batch in the week: one card with every student's name. */
export function BatchCard({ c, onOpen }) {
  const { batches, courses, students, memberName, me, can } = useStore()
  const b = batches.find((x) => x.id === c.batchId), course = courses.find((x) => x.id === b?.courseId)
  const due = c.rows.filter((r) => sessionDue(r, today()) && (can('classes') || takes(r, me))).length, done = c.rows.filter((r) => r.status !== 'Scheduled').length
  return (
    <div className={`cover-host lift relative cursor-pointer overflow-hidden rounded-lg bg-zinc-900 text-xs shadow-[var(--shadow-stock)] ${due ? 'ring-2 ring-amber-500' : ''}`}>
      {course && <CourseCover course={course} className="h-14" />}
      <div className="p-3">
        <div className="flex flex-wrap items-center justify-between gap-1"><span className="font-semibold tabular-nums text-zinc-200">{c.start}–{c.end}</span>{done === c.rows.length && <Badge value="Completed" />}</div>
        <button type="button" onClick={() => onOpen(c.key)} className="mt-1 block w-full break-words text-left font-display text-base font-bold leading-snug tracking-tight text-zinc-100 after:absolute after:inset-0 after:rounded-lg hover:underline">{b?.name ?? 'Batch'}<span className="sr-only">, open the batch class</span></button>
        <p className="text-zinc-500">{course?.name}, {many(c.rows.length)}</p>
        <ul className="mt-2 space-y-0.5 text-zinc-200">{c.rows.map((r) => students.find((s) => s.id === r.studentId)?.name ?? 'Student').sort().map((n, i) => <li key={n + i} className="truncate">{n}</li>)}</ul>
        {trainersOf(c).map((id) => <p key={id} className="mt-2 flex items-center gap-1.5 truncate text-zinc-400"><Avatar name={memberName(id)} size="h-5 w-5" />{memberName(id)}</p>)}
        <LeaveFlag x={{ ...c, status: done === c.rows.length ? 'Completed' : 'Scheduled' }} className="mt-1.5" />
        {due > 0 && <p className="mt-2 font-medium text-amber-400">{due} {due === 1 ? 'report' : 'reports'} to log</p>}
      </div>
    </div>
  )
}

/** Every batch, the active ones first. */
export function BatchList({ onOpen }) {
  const store = useStore()
  const { batches, courses, competitions, practices, sessions, memberName, can } = store
  const [past, setPast] = useState(false)
  const runs = can('classes') || can('competitions'), finished = batches.filter((b) => b.status !== 'Active').length
  const rows = batches.filter((b) => past || b.status === 'Active').sort((a, b) => a.status.localeCompare(b.status) || (a.days[0] ?? 9) - (b.days[0] ?? 9) || a.start.localeCompare(b.start))
  const classes = [...batchClasses(sessions).filter(isAhead), ...practices.filter(isComing)].sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))
  if (!batches.length) return <EmptyState text={runs ? 'No batches yet. Press New batch, choose the course or competition, the days and the trainers, then add the students.' : 'No batches yet.'} />
  return (
    <>
      <ul className="panel divide-y divide-zinc-700/70 overflow-hidden">
        {rows.map((b) => {
          const group = inBatch(b, store), next = classes.find((c) => c.batchId === b.id)
          return (
            <li key={b.id} className="anim-item relative grid gap-x-6 gap-y-3 p-5 hover:bg-zinc-800/40 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto] md:items-center">
              <div className="min-w-0"><h2><button type="button" className="card-open text-left font-display text-lg font-bold leading-snug tracking-tight text-zinc-100" onClick={() => onOpen(b.id)}>{b.name}</button></h2>
                <p className="text-sm text-zinc-300">{batchTime(b)}</p><p className="text-sm text-zinc-500">{b.competitionId ? `Competition: ${competitions.find((c) => c.id === b.competitionId)?.name ?? ''}` : courses.find((c) => c.id === b.courseId)?.name}, with {trainersOf(b).map(memberName).join(' and ')}</p>{b.status !== 'Active' && <span className="mt-1 inline-block"><Badge value={b.status} /></span>}</div>
              <div className="min-w-0">{group.length > 0 && <People names={group.map((g) => g.name)} max={6} />}<p className="mt-1 text-sm text-zinc-300">{group.length ? `${many(group.length)}: ${group.map((g) => g.name).join(', ')}` : 'No students yet'}</p></div>
              <p className="text-sm text-zinc-400 md:text-right">{next ? `Next ${b.competitionId ? 'training' : 'class'} ${fmtDate(next.date)}, ${next.start}` : b.competitionId ? 'No training booked' : 'No class booked'}</p>
            </li>
          )
        })}
        {!rows.length && <li className="p-5 text-sm text-zinc-500">No active batch.</li>}
      </ul>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {finished > 0 && <label className="flex min-h-7 items-center gap-2 text-sm text-zinc-300"><input type="checkbox" className="h-4 w-4 accent-brand-500" checked={past} onChange={(e) => setPast(e.target.checked)} />Show finished batches ({finished})</label>}
      </div>
    </>
  )
}
