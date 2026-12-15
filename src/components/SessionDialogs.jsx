// Book a session (ops admins) with a live availability check, and log feedback after it (trainers).
import { useMemo, useState } from 'react'
import { Repeat, Send } from 'lucide-react'
import { Avatar, Modal } from './ui'
import { useStore } from '../data/store'
import { addDaysIso, today, toMin, toHm, fmtDate } from '../data/dates'
import { ATTENDANCE, RATING_WORDS, SLOT_BADGE, trainerSlotStatus, isTrainer } from '../data/training'

// eslint-disable-next-line react-refresh/only-export-components
export const enrolmentLabel = (e, { students, courses }) =>
  `${students.find((s) => s.id === e.studentId)?.name ?? 'Student'}, ${courses.find((c) => c.id === e.courseId)?.name ?? 'Course'}`

export function BookSession({ open, onClose, enrolmentId: fixedEnrolment, date: initialDate }) {
  const { enrolments, students, courses, members, availability, sessions, add } = useStore()
  const active = enrolments.filter((e) => e.status === 'Active')
  const [f, setF] = useState(() => ({ enrolmentId: fixedEnrolment || active[0]?.id || '', date: initialDate || addDaysIso(today(), 1), start: '16:00', minutes: 60, location: '', repeat: 1, trainerId: '', tellTrainer: true, tellParent: true }))
  const [result, setResult] = useState('')
  const [busy, setBusy] = useState(false)
  const enrolment = enrolments.find((e) => e.id === f.enrolmentId)
  const trainerId = f.trainerId || enrolment?.trainerId || ''
  const end = toHm(toMin(f.start) + Number(f.minutes))
  const ctx = { availability, sessions }
  const trainers = useMemo(() => members.filter((m) => isTrainer(m) || m.id === enrolment?.trainerId), [members, enrolment])
  const ranked = trainers.map((m) => ({ m, st: trainerSlotStatus(m.id, f.date, f.start, end, ctx) }))
    .sort((a, b) => ['free', 'unmarked', 'busy'].indexOf(a.st) - ['free', 'unmarked', 'busy'].indexOf(b.st))
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const student = students.find((s) => s.id === enrolment?.studentId)
  const parentNote = !student ? '' : student.notifyGuardian === false ? 'Parent alerts are off for this student.' : !student.guardianEmail && !student.guardianPhone ? 'No parent email or phone on file.' : ''
  const bookingNotify = f.tellTrainer && f.tellParent ? 'both' : f.tellTrainer ? 'trainer' : f.tellParent ? 'parent' : 'none'

  const book = async () => {
    if (!enrolment || !trainerId || toMin(end) > 24 * 60) return
    setBusy(true)
    let ok = 0
    const skipped = []
    for (let i = 0; i < Number(f.repeat); i++) {
      const date = addDaysIso(f.date, i * 7)
      if (trainerSlotStatus(trainerId, date, f.start, end, ctx) === 'busy') { skipped.push(fmtDate(date)); continue }
      const rec = await add('sessions', { enrolmentId: enrolment.id, studentId: enrolment.studentId, trainerId, date, start: f.start, end, location: f.location, status: 'Scheduled', attendance: '', topics: '', ratings: {}, feedback: '', homework: '', ...(bookingNotify !== 'both' && { bookingNotify }) })
      if (rec) ok++; else skipped.push(fmtDate(date))
    }
    setBusy(false)
    setResult(`Booked ${ok} session${ok === 1 ? '' : 's'}.${skipped.length ? ` Skipped (trainer busy): ${skipped.join(', ')}.` : ''}`)
  }

  return (
    <Modal open={open} title="Book a session" onClose={onClose}>
      {result ? (
        <div className="space-y-4"><p className="text-sm text-emerald-400">{result}</p><div className="flex justify-end gap-2"><button className="btn-ghost" onClick={() => setResult('')}>Book another</button><button className="btn-primary" onClick={onClose}>Done</button></div></div>
      ) : !active.length ? <p className="text-sm text-zinc-400">Enrol a student in a course first (Students → a student → Enrol).</p> : (
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2"><label className="label">Student and course</label>
            <select className="input" value={f.enrolmentId} onChange={(e) => setF((x) => ({ ...x, enrolmentId: e.target.value, trainerId: '' }))} disabled={!!fixedEnrolment}>
              {active.map((e) => <option key={e.id} value={e.id}>{enrolmentLabel(e, { students, courses })}</option>)}
            </select></div>
          <div><label className="label">Date</label><input type="date" className="input" value={f.date} onChange={set('date')} /></div>
          <div className="grid grid-cols-5 gap-2">
            <div className="col-span-3"><label className="label">Start</label><input type="time" step="900" className="input" value={f.start} onChange={set('start')} /></div>
            <div className="col-span-2"><label className="label">Length</label><select className="input" value={f.minutes} onChange={set('minutes')}>{[30, 45, 60, 90, 120, 180].map((m) => <option key={m} value={m}>{m < 60 ? `${m} min` : `${m / 60} h`}</option>)}</select></div>
          </div>
          <div className="col-span-2">
            <label className="label">Trainer for {f.start}–{end}</label>
            <div className="max-h-44 space-y-1 overflow-y-auto rounded-lg border border-white/[0.08] p-1">
              {ranked.map(({ m, st }) => (
                <label key={m.id} className={`flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm ${trainerId === m.id ? 'bg-brand-500/10' : 'hover:bg-white/[0.04]'}`}>
                  <input type="radio" name="trainer" checked={trainerId === m.id} onChange={() => setF((x) => ({ ...x, trainerId: m.id }))} />
                  <Avatar name={m.name} size="h-6 w-6" /><span className="flex-1">{m.name}{m.id === enrolment?.trainerId && <span className="ml-1.5 text-xs text-zinc-500">(student’s trainer)</span>}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${SLOT_BADGE[st][1]}`}>{SLOT_BADGE[st][0]}</span>
                </label>
              ))}
              {!ranked.length && <p className="p-2 text-sm text-zinc-500">No trainers yet. Set access to Trainer under Team.</p>}
            </div>
          </div>
          <div><label className="label">Place or link</label><input className="input" value={f.location} onChange={set('location')} placeholder="Room 2, school, or Meet link" /></div>
          <div><label className="label flex items-center gap-1"><Repeat size={12} /> Repeat weekly</label><select className="input" value={f.repeat} onChange={set('repeat')}>{[1, 2, 4, 6, 8, 10, 12, 16].map((n) => <option key={n} value={n}>{n === 1 ? 'Just once' : `${n} weeks`}</option>)}</select></div>
          <fieldset className="col-span-2"><legend className="label flex items-center gap-1"><Send size={12} /> Send a booking alert by email and WhatsApp</legend>
            <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
              <label className="flex cursor-pointer items-center gap-2"><input type="checkbox" checked={f.tellTrainer} onChange={(e) => setF((x) => ({ ...x, tellTrainer: e.target.checked }))} /> Tell the trainer</label>
              <label className="flex cursor-pointer items-center gap-2"><input type="checkbox" checked={f.tellParent} onChange={(e) => setF((x) => ({ ...x, tellParent: e.target.checked }))} /> Tell the parent</label>
            </div>
            {f.tellParent && parentNote && <p className="mt-1 text-xs text-zinc-500">{parentNote}</p>}
          </fieldset>
          <div className="col-span-2 mt-2 flex justify-end"><button className="btn-primary" disabled={busy || !trainerId} onClick={book}>{busy ? 'Booking…' : Number(f.repeat) > 1 ? `Book ${f.repeat} sessions` : 'Book session'}</button></div>
        </div>
      )}
    </Modal>
  )
}

function Dots({ value, onChange }) {
  return (
    <div className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" onClick={() => onChange(value === n ? 0 : n)} title={RATING_WORDS[n]}
          className={`h-6 w-6 rounded-full text-[11px] font-semibold transition ${n <= value ? 'bg-brand-500 text-on-brand' : 'bg-white/[0.06] text-zinc-500 hover:bg-white/10'}`}>{n}</button>
      ))}
      <span className="ml-2 w-24 text-xs text-zinc-500">{RATING_WORDS[value] || ''}</span>
    </div>
  )
}

export function SessionFeedback({ session, onClose }) {
  const { enrolments, courses, students, update, memberName } = useStore()
  const enrolment = enrolments.find((e) => e.id === session?.enrolmentId)
  const course = courses.find((c) => c.id === enrolment?.courseId)
  const [f, setF] = useState(() => ({ attendance: session?.attendance || 'Present', topics: session?.topics || '', ratings: session?.ratings || {}, feedback: session?.feedback || '', homework: session?.homework || '' }))
  if (!session) return null
  const absent = f.attendance === 'Absent'
  const save = async () => {
    await update('sessions', session.id, { ...f, ratings: absent ? {} : f.ratings, status: absent ? 'Missed' : 'Completed' })
    onClose()
  }
  return (
    <Modal open title={`Session feedback, ${students.find((s) => s.id === session.studentId)?.name ?? ''}`} onClose={onClose}>
      <div className="space-y-3">
        <p className="text-xs text-zinc-500">{course?.name}, {fmtDate(session.date)} {session.start}–{session.end}, {memberName(session.trainerId)}</p>
        <div><label className="label">Attendance</label>
          <div className="flex gap-1">{ATTENDANCE.map((a) => <button key={a} type="button" onClick={() => setF({ ...f, attendance: a })} className={`rounded-md px-3 py-1.5 text-sm ${f.attendance === a ? (a === 'Absent' ? 'bg-rose-500/15 font-medium text-rose-400' : 'bg-emerald-500/15 font-medium text-emerald-400') : 'bg-white/[0.04] text-zinc-400'}`}>{a}</button>)}</div>
        </div>
        {!absent && <>
          <div><label className="label">What was covered</label><input className="input" value={f.topics} onChange={(e) => setF({ ...f, topics: e.target.value })} placeholder="e.g. Gears and ratios, built a line-following robot" /></div>
          <div><label className="label">Skills today</label>
            <div className="space-y-1.5">{(course?.skills?.length ? course.skills : ['Overall']).map((sk) => (
              <div key={sk} className="flex items-center justify-between gap-3"><span className="text-sm text-zinc-300">{sk}</span><Dots value={Number(f.ratings[sk] || 0)} onChange={(v) => setF({ ...f, ratings: { ...f.ratings, [sk]: v } })} /></div>
            ))}</div>
          </div>
        </>}
        <div><label className="label">Feedback for the report</label><textarea rows={3} className="input" value={f.feedback} onChange={(e) => setF({ ...f, feedback: e.target.value })} placeholder={absent ? 'Reason, if known' : 'How did they do? What should they work on next?'} /></div>
        {!absent && <div><label className="label">Homework or next step (optional)</label><input className="input" value={f.homework} onChange={(e) => setF({ ...f, homework: e.target.value })} /></div>}
        <div className="flex justify-end gap-2 pt-1"><button className="btn-ghost" onClick={onClose}>Cancel</button><button className="btn-primary" onClick={save}>{absent ? 'Mark missed' : 'Save and complete'}</button></div>
      </div>
    </Modal>
  )
}

/** What the booking alert did for this session: waiting, sent to whom, or why not. */
export function BookingAlert({ x, compact = false }) {
  const t = x.bookingAlert || ''
  if (!t) return null
  const waiting = t === 'pending' || t === 'sending'
  const text = waiting ? 'Booking alert goes out within a minute' : t.startsWith('Not sent') ? t : `Booking alert sent. ${t}`
  return (
    <p title={text} className={`mt-1 flex items-start gap-1.5 text-xs ${compact ? 'truncate' : ''} ${t.startsWith('Not sent') || t.includes('failed') ? 'text-zinc-500' : 'text-emerald-600'}`}>
      <Send size={12} className="mt-0.5 shrink-0" aria-hidden="true" /><span className={compact ? 'truncate' : ''}>{text}</span>
    </p>
  )
}
