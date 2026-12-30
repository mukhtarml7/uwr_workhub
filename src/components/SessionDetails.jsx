// Open any class or trial from the calendar: read everything about it, change it, cancel it.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Avatar, Badge, Modal } from './ui'
import { TrainerPicker } from './SessionDialogs'
import { Photos } from './Media'
import { useStore } from '../data/store'
import { fmtDate, toHm, toMin, today } from '../data/dates'
import { RATING_WORDS, courseHours, isTrainer, rankTrainers, sessionDue, takes, trainersOf } from '../data/training'
import { LengthEffect, cancelByDefault } from './ClassLength'
import { lengthText, lengthsWith, planLength, replan, usualMinutes } from '../data/classLength'
import { leaveTill } from '../data/leave'
import { LeaveFlag } from './Leave'
import { slotText, trialDue } from '../data/trials'

const LINK = 'font-medium text-brand-400 underline underline-offset-4'
const Row = ({ label, children }) => (children ? <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-3 py-2"><dt className="text-zinc-500">{label}</dt><dd className="min-w-0 break-words text-zinc-200">{children}</dd></div> : null)
const Place = ({ text }) => (/^https?:\/\//i.test(text) ? <a href={text} target="_blank" rel="noreferrer" className={LINK}>{text}</a> : text)
const Person = ({ name }) => <span className="flex items-center gap-2"><Avatar name={name} size="h-6 w-6" />{name}</span>
const when = (x) => `${slotText({ date: x.date })}, ${x.start}–${x.end}`

/** Move a class, or give it to someone else. The database refuses a trainer who is already booked. */
function ChangeSession({ x, enrolment, course, onDone, onBack }) {
  const { members, availability, leave, sessions, trials, practices, update, setClassLength, memberName, error } = useStore()
  const [f, setF] = useState({ date: x.date, start: x.start, minutes: toMin(x.end) - toMin(x.start), trainerId: x.trainerId, location: x.location || '' })
  const [problem, setProblem] = useState('')
  const [rest, setRest] = useState(true)
  const [cancel, setCancel] = useState(null)
  const end = toHm(toMin(f.start || '0:00') + Number(f.minutes))
  const ranked = rankTrainers(members.filter((m) => isTrainer(m) || m.id === x.trainerId), f.date, f.start || '0:00', end, { availability, leave, sessions, trials, practices, ignoreId: x.id, batchId: f.date === x.date && f.start === x.start && f.trainerId === x.trainerId ? x.batchId : '' })
  const chosen = ranked.find((r) => r.m.id === f.trainerId), busy = chosen?.st === 'busy'
  // A class booked before the leave can still get another time or place that day; it just can't be moved onto leave.
  const away = chosen?.st === 'leave' && !(f.trainerId === x.trainerId && f.date === x.date)
  // Another length changes how many classes are left, because the hours of the course stay the same.
  const was = toMin(x.end) - toMin(x.start), longer = Number(f.minutes) !== was
  const changed = { ...x, date: f.date, start: f.start, end, trainerId: f.trainerId, location: f.location.trim() }
  const ctx = { enrolment, course, trials, sessions: sessions.map((s) => (s.id === x.id ? changed : s)) }
  const plan = enrolment && longer && f.start && f.date ? planLength({ ...ctx, hours: courseHours(enrolment, sessions, course).total, minutes: rest ? f.minutes : usualMinutes(enrolment, course, sessions), from: rest ? `${f.date} ${f.start}` : '' }) : null
  const drop = cancel ?? (plan ? cancelByDefault({ ...ctx, sessions }, plan) : false)
  const save = async (e) => {
    e.preventDefault()
    const { date, start, trainerId, location } = changed
    if (!(await update('sessions', x.id, { date, start, end, trainerId, location }))) { setProblem(error || 'That did not save. Choose another time or trainer.'); return }
    if (plan && rest) {
      const wrong = await setClassLength(enrolment.id, plan, drop)
      if (wrong !== '') { setProblem(`This class is changed, but the ones after it are not. ${wrong || ''}`); return }
    } else if (plan) await update('enrolments', enrolment.id, replan(enrolment, course, ctx.sessions, sessions))
    onDone(date)
  }
  return (
    <form onSubmit={save} className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="col-span-2 sm:col-span-1"><label className="label" htmlFor="cs-date">Date</label><input id="cs-date" type="date" required className="input" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></div>
        <div><label className="label" htmlFor="cs-start">Start</label><input id="cs-start" type="time" step="900" required className="input" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} /></div>
        <div><label className="label" htmlFor="cs-length">Length</label><select id="cs-length" className="input" value={f.minutes} onChange={(e) => setF({ ...f, minutes: e.target.value })}>{lengthsWith(was).map((m) => <option key={m} value={m}>{lengthText(m)}</option>)}</select></div>
      </div>
      {plan && <fieldset><legend className="label">Use {lengthText(Number(f.minutes))} for</legend>
        <div className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-zinc-200">
          <label className="flex min-h-7 cursor-pointer items-center gap-2"><input type="radio" name="cs-rest" checked={rest} onChange={() => setRest(true)} /> This class and all after it</label>
          <label className="flex min-h-7 cursor-pointer items-center gap-2"><input type="radio" name="cs-rest" checked={!rest} onChange={() => setRest(false)} /> Only this class</label>
        </div>
        <LengthEffect plan={plan} cancel={drop} setCancel={rest ? setCancel : null} /></fieldset>}
      <div><p className="label">Trainer for {f.start}–{end}</p><TrainerPicker ranked={ranked} value={f.trainerId} onChange={(trainerId) => setF({ ...f, trainerId })} usualId={x.trainerId} usualNote="(now)" /></div>
      <div><label className="label" htmlFor="cs-place">Place or link</label><input id="cs-place" className="input" value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} placeholder="Room 2, school, or Meet link" /></div>
      {x.batchId && <p className="text-xs text-zinc-500">This student has the class in a batch. Another day, time or trainer moves only this student, out of the class of the batch.</p>}
      {(busy || away || problem) && <p role="alert" className="text-sm font-medium text-rose-400">{busy ? `${memberName(f.trainerId)} already has a class or a trial then.` : away ? `${memberName(f.trainerId)} is on leave ${leaveTill(chosen.away)}. Choose another trainer or day.` : problem}</p>}
      <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={onBack}>Back</button><button type="submit" className="btn-primary" disabled={busy || away || !f.trainerId}>Save the change</button></div>
    </form>
  )
}

export function SessionDetails({ x, onClose, onReport, onMoved }) {
  const { students, enrolments, courses, sessions, batches, memberName, can, me, update } = useStore()
  const batch = batches.find((b) => b.id === x.batchId)
  const runs = can('classes')
  const [mode, setMode] = useState('view')
  const student = students.find((s) => s.id === x.studentId)
  const enrolment = enrolments.find((e) => e.id === x.enrolmentId)
  const course = courses.find((c) => c.id === enrolment?.courseId)
  const mayReport = (runs || takes(x, me)) && (sessionDue(x, today()) || ['Completed', 'Missed'].includes(x.status))
  const nth = sessions.filter((s) => s.enrolmentId === x.enrolmentId && ['Completed', 'Scheduled'].includes(s.status) && (s.date + s.start) <= (x.date + x.start)).length
  const skills = Object.entries(x.ratings || {}).filter(([, v]) => Number(v) > 0)
  return (
    <Modal open title={mode === 'change' ? `Change the class for ${student?.name ?? 'this student'}` : `Class, ${student?.name ?? 'student'}`} onClose={onClose}>
      {mode === 'change' ? <ChangeSession x={x} enrolment={enrolment} course={course} onBack={() => setMode('view')} onDone={(date) => { setMode('view'); onMoved?.(date) }} /> : <>
        <dl className="divide-y divide-zinc-800 text-sm">
          <Row label="Status"><Badge value={x.status} /></Row>
          <Row label="When">{when(x)}</Row>
          <Row label="Student">{student && <><Link to={`/students/${x.studentId}`} className={LINK}>{student.name}</Link>{[student.grade, student.school].filter(Boolean).map((t) => `, ${t}`)}</>}</Row>
          <Row label="Course">{course && <><Link to={`/courses/${course.id}`} className={LINK}>{course.name}</Link>, class {nth} of {enrolment.sessionsPlanned}</>}</Row>
          <Row label="Batch">{batch && <Link to={`/batches?batch=${batch.id}`} className={LINK}>{batch.name}</Link>}</Row>
          <Row label={x.coTrainerIds?.length ? 'Trainers' : 'Trainer'}>{trainersOf(x).map((id) => <Person key={id} name={memberName(id)} />)}<LeaveFlag x={x} className="mt-1" /></Row>
          <Row label="Place">{x.location && <Place text={x.location} />}</Row>
          <Row label="Attendance">{x.attendance}</Row>
          <Row label="Covered">{x.topics}</Row>
          <Row label="Skills">{skills.length > 0 && skills.map(([k, v]) => `${k}: ${RATING_WORDS[v]}`).join(', ')}</Row>
          <Row label="Feedback">{x.feedback}</Row>
          <Row label="Next step">{x.homework}</Row>
          <Row label="Booking alert">{x.bookingAlert && (/^(pending|sending)$/.test(x.bookingAlert) ? 'Goes out within a minute' : x.bookingAlert)}</Row>
        </dl>
        {x.status !== 'Scheduled' && <div className="mt-4"><Photos owner={{ sessionId: x.id }} mayAdd={runs || takes(x, me)} /></div>}
        {mode === 'cancel' ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/[0.04] p-3 text-sm"><span>Cancel this class? It leaves the calendar.</span><span className="flex gap-2"><button type="button" className="btn-ghost" onClick={() => setMode('view')}>Keep it</button><button type="button" className="btn-primary" onClick={async () => { if (await update('sessions', x.id, { status: 'Cancelled' })) { if (enrolment?.courseHours) await update('enrolments', enrolment.id, replan(enrolment, course, sessions.filter((s) => s.id !== x.id))); onClose() } }}>Yes, cancel it</button></span></div>
        ) : (
          <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
            {runs && x.status === 'Scheduled' && <><button type="button" className="btn mr-auto text-rose-400 hover:bg-rose-500/10" onClick={() => setMode('cancel')}>Cancel class</button><button type="button" className="btn-ghost" onClick={() => setMode('change')}>Change time, length or trainer</button></>}
            {mayReport && <button type="button" className="btn-primary" onClick={() => onReport(x)}>{x.status === 'Scheduled' ? 'Log feedback' : 'Edit feedback'}</button>}
          </div>
        )}
      </>}
    </Modal>
  )
}

export function TrialDetails({ t, onClose, onChange, onReport }) {
  const { courses, students, leads, memberName, can, me } = useStore()
  const runs = can('classes')
  const course = courses.find((c) => c.id === t.courseId), fit = courses.find((c) => c.id === t.fitCourseId)
  const mayReport = (runs || t.trainerId === me) && (trialDue(t) || ['Done', 'No-show'].includes(t.status))
  const student = students.find((s) => s.id === t.studentId)
  return (
    <Modal open title={`Trial, ${t.childName}`} onClose={onClose}>
      <dl className="divide-y divide-zinc-800 text-sm">
        <Row label="Status"><Badge value={t.status} /></Row>
        <Row label="When">{t.date && when(t)}</Row>
        <Row label="Child">{[t.childName, t.grade].filter(Boolean).join(', ')}</Row>
        <Row label="Parent">{t.parentName && (leads.some((l) => l.id === t.leadId) ? <Link to={`/sales?lead=${t.leadId}`} className={LINK}>{t.parentName}, open the enquiry</Link> : t.parentName)}</Row>
        <Row label="Course">{course ? <Link to={`/courses/${course.id}`} className={LINK}>{course.name}</Link> : 'Not chosen yet'}</Row>
        <Row label="Trainer">{t.trainerId && <><Person name={memberName(t.trainerId)} /><LeaveFlag x={t} className="mt-1" /></>}</Row>
        <Row label="Place">{t.location && <Place text={t.location} />}</Row>
        <Row label="Parent prefers">{t.preferred?.length > 0 && t.preferred.map(slotText).join(' or ')}</Row>
        <Row label="Note">{t.note}</Row>
        <Row label="Asked by">{t.requestedBy && `${memberName(t.requestedBy)}, ${fmtDate(String(t.createdAt).slice(0, 10))}`}</Row>
        <Row label="How it went">{[t.level, t.report].filter(Boolean).join('. ')}</Row>
        <Row label="Best course">{fit?.name}</Row>
        <Row label="Student">{student && <Link to={`/students/${student.id}`} className={LINK}>{student.name}</Link>}</Row>
      </dl>
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        {runs && ['Requested', 'Booked'].includes(t.status) && <button type="button" className={mayReport ? 'btn-ghost' : 'btn-primary'} onClick={() => onChange(t)}>{t.status === 'Booked' ? 'Change or cancel' : 'Choose trainer and time'}</button>}
        {mayReport && <button type="button" className="btn-primary" onClick={() => onReport(t)}>{t.status === 'Booked' ? 'Trial report' : 'Edit the report'}</button>}
      </div>
    </Modal>
  )
}
