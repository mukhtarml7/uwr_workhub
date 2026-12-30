// Book a session (ops admins) with a live availability check, and log feedback after it (trainers).
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Repeat, Send } from 'lucide-react'
import { Avatar, Modal } from './ui'
import { Photos } from './Media'
import { useStore } from '../data/store'
import { addDaysIso, today, toMin, toHm, fmtDate } from '../data/dates'
import { classWord, lengthText, lengthsWith, planLength, replan, usualMinutes } from '../data/classLength'
import { ATTENDANCE, RATING_WORDS, SLOT_BADGE, trainerSlotStatus, rankTrainers, isTrainer } from '../data/training'
import { leaveTill } from '../data/leave'

// eslint-disable-next-line react-refresh/only-export-components
export const enrolmentLabel = (e, { students, courses }) =>
  `${students.find((s) => s.id === e.studentId)?.name ?? 'Student'}, ${courses.find((c) => c.id === e.courseId)?.name ?? 'Course'}`

/** Trainers with who is free first. usualId marks the student's own trainer. */
export function TrainerPicker({ ranked, value, onChange, usualId, usualNote = '(student’s trainer)' }) {
  return (
    <div role="radiogroup" aria-label="Trainer" className="max-h-44 space-y-1 overflow-y-auto rounded-lg border border-white/[0.08] p-1">
      {ranked.map(({ m, st, away }) => (
        <label key={m.id} className={`flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm ${value === m.id ? 'bg-brand-500/10' : 'hover:bg-white/[0.04]'}`}>
          <input type="radio" name="trainer" checked={value === m.id} onChange={() => onChange(m.id)} />
          <Avatar name={m.name} size="h-6 w-6" /><span className="flex-1">{m.name}{m.id === usualId && <span className="ml-1.5 text-xs text-zinc-500">{usualNote}</span>}</span>
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${SLOT_BADGE[st][1]}`}>{SLOT_BADGE[st][0]}{away && ` ${leaveTill(away)}`}</span>
        </label>
      ))}
      {!ranked.length && <p className="p-2 text-sm text-zinc-500">No trainers yet. Set access to Trainer under Team.</p>}
    </div>
  )
}

/** Several trainers at once, each with a tick: free, busy or on leave at that time. */
export function MoreTrainers({ label, ranked, value, onChange, hint }) {
  return (
    <fieldset>
      <legend className="label">{label}{value.length > 0 && `, ${value.length} chosen`}</legend>
      <div className="max-h-44 space-y-1 overflow-y-auto rounded-lg border border-white/[0.08] p-1" tabIndex={0} role="group" aria-label={label}>
        {ranked.map(({ m, st, away }) => (
          <label key={m.id} className={`flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm ${value.includes(m.id) ? 'bg-brand-500/10' : 'hover:bg-white/[0.04]'}`}>
            <input type="checkbox" className="h-4 w-4 accent-brand-500" checked={value.includes(m.id)} onChange={() => onChange(value.includes(m.id) ? value.filter((x) => x !== m.id) : [...value, m.id])} />
            <Avatar name={m.name} size="h-6 w-6" /><span className="flex-1">{m.name}</span>
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${SLOT_BADGE[st][1]}`}>{SLOT_BADGE[st][0]}{away && ` ${leaveTill(away)}`}</span>
          </label>
        ))}
        {!ranked.length && <p className="p-2 text-sm text-zinc-500">No other trainers yet. Set access to Trainer under Team.</p>}
      </div>
      {hint && <p className="mt-1.5 text-xs text-zinc-500">{hint}</p>}
    </fieldset>
  )
}

export function BookSession({ open, onClose, enrolmentId: fixedEnrolment, date: initialDate, rest }) {
  const { enrolments, students, courses, members, availability, leave, sessions, trials, practices, add, update, memberName } = useStore()
  const active = enrolments.filter((e) => e.status === 'Active')
  // For one student, go on a week after the last class, at the same time and place. rest: book all that is left of the course.
  const [f, setF] = useState(() => {
    const e = enrolments.find((x) => x.id === fixedEnrolment)
    const last = e && !initialDate && sessions.filter((s) => s.enrolmentId === e.id && s.status !== 'Cancelled').sort((a, b) => (b.date + b.start).localeCompare(a.date + a.start))[0]
    const next = last ? addDaysIso(last.date, 7) : ''
    const left = rest && e ? planLength({ enrolment: e, course: courses.find((c) => c.id === e.courseId), sessions }).missing : 0
    return { enrolmentId: fixedEnrolment || active[0]?.id || '', date: initialDate || (next > today() ? next : addDaysIso(today(), 1)), start: last ? last.start : '16:00', minutes: '', location: last ? last.location || '' : '', repeat: left > 0 && left <= 52 ? left : 1, trainerId: '', tellTrainer: true, tellParent: true }
  })
  const [result, setResult] = useState('')
  const [busy, setBusy] = useState(false)
  const enrolment = enrolments.find((e) => e.id === f.enrolmentId)
  const trainerId = f.trainerId || enrolment?.trainerId || ''
  const course = courses.find((c) => c.id === enrolment?.courseId)
  // As long as this student's classes usually are, until somebody picks another length.
  const usual = enrolment ? usualMinutes(enrolment, course, sessions) : 0, minutes = Number(f.minutes) || usual || 60
  const toBook = enrolment ? planLength({ enrolment, course, sessions }).missing : 0
  const repeats = [...new Set([1, 2, 4, 6, 8, 10, 12, 16, ...(toBook > 0 && toBook <= 52 ? [toBook] : [])])].sort((a, b) => a - b)
  const end = toHm(toMin(f.start) + minutes)
  const ctx = { availability, leave, sessions, trials, practices }
  const trainers = useMemo(() => members.filter((m) => isTrainer(m) || m.id === enrolment?.trainerId), [members, enrolment])
  const ranked = rankTrainers(trainers, f.date, f.start, end, ctx)
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const chosen = ranked.find((r) => r.m.id === trainerId)
  const student = students.find((s) => s.id === enrolment?.studentId)
  const parentNote = !student ? '' : student.notifyGuardian === false ? 'Parent alerts are off for this student.' : !student.guardianEmail && !student.guardianPhone ? 'No parent email or phone on file.' : ''
  const bookingNotify = f.tellTrainer && f.tellParent ? 'both' : f.tellTrainer ? 'trainer' : f.tellParent ? 'parent' : 'none'

  const book = async () => {
    if (!enrolment || !trainerId || toMin(end) > 24 * 60) return
    setBusy(true)
    let ok = 0
    const booked = []
    const skipped = []
    for (let i = 0; i < Number(f.repeat); i++) {
      const date = addDaysIso(f.date, i * 7)
      if (['busy', 'leave'].includes(trainerSlotStatus(trainerId, date, f.start, end, ctx))) { skipped.push(fmtDate(date)); continue }
      const rec = await add('sessions', { enrolmentId: enrolment.id, studentId: enrolment.studentId, trainerId, date, start: f.start, end, location: f.location, status: 'Scheduled', attendance: '', topics: '', ratings: {}, feedback: '', homework: '', ...(bookingNotify !== 'both' && { bookingNotify }) })
      if (rec) { ok++; booked.push(rec) } else skipped.push(fmtDate(date))
    }
    // Classes of another length than usual use up the course hours faster or slower.
    let note = ''
    if (ok && usual && minutes !== usual) {
      const next = replan(enrolment, course, [...sessions, ...booked], sessions)
      if (await update('enrolments', enrolment.id, next)) note = ` The course is ${next.courseHours} hours, so it is now ${classWord(next.sessionsPlanned)} in total.`
    }
    setBusy(false)
    setResult(`Booked ${ok} session${ok === 1 ? '' : 's'}.${note}${skipped.length ? ` Skipped (trainer busy or on leave): ${skipped.join(', ')}.` : ''}`)
  }

  return (
    <Modal open={open} title="Book a session" onClose={onClose}>
      {result ? (
        <div className="space-y-4"><p className="text-sm text-emerald-400">{result}</p><div className="flex justify-end gap-2"><button className="btn-ghost" onClick={() => setResult('')}>Book another</button><button className="btn-primary" onClick={onClose}>Done</button></div></div>
      ) : !active.length ? <p className="text-sm text-zinc-400">Enrol a student in a course first (Students → a student → Enrol).</p> : (
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2"><label className="label" htmlFor="se-student-and-course">Student and course</label>
            <select id="se-student-and-course" className="input" value={f.enrolmentId} onChange={(e) => setF((x) => ({ ...x, enrolmentId: e.target.value, trainerId: '', minutes: '' }))} disabled={!!fixedEnrolment}>
              {active.map((e) => <option key={e.id} value={e.id}>{enrolmentLabel(e, { students, courses })}</option>)}
            </select></div>
          <div className="max-sm:col-span-2"><label className="label" htmlFor="se-date">Date</label><input id="se-date" type="date" className="input" value={f.date} onChange={set('date')} /></div>
          <div className="grid grid-cols-6 gap-2 max-sm:col-span-2 max-sm:gap-3 sm:grid-cols-5">
            <div className="col-span-3"><label className="label" htmlFor="se-start">Start</label><input id="se-start" type="time" step="900" className="input" value={f.start} onChange={set('start')} /></div>
            <div className="col-span-3 sm:col-span-2"><label className="label" htmlFor="se-length">Length</label><select id="se-length" className="input" value={minutes} onChange={set('minutes')}>{lengthsWith(usual).map((m) => <option key={m} value={m}>{lengthText(m)}</option>)}</select></div>
          </div>
          <div className="col-span-2">
            <p className="label">Trainer for {f.start}–{end}</p>
            <TrainerPicker ranked={ranked} value={trainerId} onChange={(id) => setF((x) => ({ ...x, trainerId: id }))} usualId={enrolment?.trainerId} />
            {chosen?.st === 'leave' && <p role="alert" className="mt-1.5 text-sm font-medium text-rose-400">{memberName(trainerId)} is on leave {leaveTill(chosen.away)}. Choose another trainer or day.</p>}
            {chosen?.st === 'busy' && <p className="mt-1.5 text-xs text-zinc-400">Already teaching then. If the students have class together, put them in one batch: <Link to="/batches" onClick={onClose} className="font-medium text-brand-400 underline underline-offset-4">open Batches</Link></p>}
          </div>
          <div><label className="label" htmlFor="se-place-or-link">Place or link</label><input id="se-place-or-link" className="input" value={f.location} onChange={set('location')} placeholder="Room 2, school, or Meet link" /></div>
          <div><label className="label flex items-center gap-1" htmlFor="se-repeat-weekly"><Repeat size={12} /> Repeat weekly</label><select id="se-repeat-weekly" className="input" value={f.repeat} onChange={set('repeat')}>{repeats.map((n) => <option key={n} value={n}>{n === 1 ? 'Just once' : `${n} weeks`}{n === toBook ? ' (rest of the course)' : ''}</option>)}</select></div>
          <fieldset className="col-span-2"><legend className="label flex items-center gap-1"><Send size={12} /> Send a booking alert by email and WhatsApp</legend>
            <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
              <label className="flex cursor-pointer items-center gap-2"><input type="checkbox" checked={f.tellTrainer} onChange={(e) => setF((x) => ({ ...x, tellTrainer: e.target.checked }))} /> Tell the trainer</label>
              <label className="flex cursor-pointer items-center gap-2"><input type="checkbox" checked={f.tellParent} onChange={(e) => setF((x) => ({ ...x, tellParent: e.target.checked }))} /> Tell the parent</label>
            </div>
            {f.tellParent && parentNote && <p className="mt-1 text-xs text-zinc-500">{parentNote}</p>}
          </fieldset>
          <div className="col-span-2 mt-2 flex justify-end"><button className="btn-primary" disabled={busy || !trainerId || (chosen?.st === 'leave' && Number(f.repeat) === 1)} onClick={book}>{busy ? 'Booking…' : Number(f.repeat) > 1 ? `Book ${f.repeat} sessions` : 'Book session'}</button></div>
        </div>
      )}
    </Modal>
  )
}

function Dots({ value, onChange, label }) {
  return (
    <div role="group" aria-label={`${label}, 1 to 5`} className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" onClick={() => onChange(value === n ? 0 : n)} title={RATING_WORDS[n]} aria-label={`${n}, ${RATING_WORDS[n]}`} aria-pressed={value === n}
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
  const [problem, setProblem] = useState('')
  if (!session) return null
  const absent = f.attendance === 'Absent'
  const save = async () => {
    // The parents' report is built from these words, so a class is not complete without them.
    if (!absent && !f.feedback.trim()) { setProblem('Write the feedback for the report first.'); document.getElementById('se-feedback-for-the-report')?.focus(); return }
    if (await update('sessions', session.id, { ...f, feedback: f.feedback.trim(), ratings: absent ? {} : f.ratings, status: absent ? 'Missed' : 'Completed' })) onClose()
    else setProblem('That did not save. Try again.')
  }
  return (
    <Modal open title={`Session feedback, ${students.find((s) => s.id === session.studentId)?.name ?? ''}`} onClose={onClose}>
      <div className="space-y-3">
        <p className="text-xs text-zinc-500">{course?.name}, {fmtDate(session.date)} {session.start}–{session.end}, {memberName(session.trainerId)}</p>
        <div><p className="label">Attendance</p>
          <div role="group" aria-label="Attendance" className="flex gap-1">{ATTENDANCE.map((a) => <button key={a} type="button" aria-pressed={f.attendance === a} onClick={() => setF({ ...f, attendance: a })} className={`rounded-md px-3 py-1.5 text-sm ${f.attendance === a ? (a === 'Absent' ? 'bg-rose-500/15 font-medium text-rose-400' : 'bg-emerald-500/15 font-medium text-emerald-400') : 'bg-white/[0.04] text-zinc-400'}`}>{a}</button>)}</div>
        </div>
        {!absent && <>
          <div><label className="label" htmlFor="se-what-was-covered">What was covered</label><input id="se-what-was-covered" className="input" value={f.topics} onChange={(e) => setF({ ...f, topics: e.target.value })} placeholder="e.g. Gears and ratios, built a line-following robot" /></div>
          <div><p className="label">Skills today</p>
            <div className="space-y-1.5">{(course?.skills?.length ? course.skills : ['Overall']).map((sk) => (
              <div key={sk} className="flex items-center justify-between gap-3"><span className="text-sm text-zinc-300">{sk}</span><Dots label={sk} value={Number(f.ratings[sk] || 0)} onChange={(v) => setF({ ...f, ratings: { ...f.ratings, [sk]: v } })} /></div>
            ))}</div>
          </div>
        </>}
        <div><label className="label" htmlFor="se-feedback-for-the-report">Feedback for the report</label><textarea id="se-feedback-for-the-report" rows={3} required={!absent} aria-invalid={!!problem && !f.feedback.trim()} className="input" value={f.feedback} onChange={(e) => setF({ ...f, feedback: e.target.value })} placeholder={absent ? 'Reason, if known' : 'How did they do? What should they work on next?'} /></div>
        {!absent && <div><label className="label" htmlFor="se-homework-or-next-step-optional">Homework or next step (optional)</label><input id="se-homework-or-next-step-optional" className="input" value={f.homework} onChange={(e) => setF({ ...f, homework: e.target.value })} /></div>}
        {!absent && <Photos owner={{ sessionId: session.id }} mayAdd note="Parents see these in the student’s report, so choose photos of this child only." />}
        {problem && <p role="alert" className="text-sm font-medium text-rose-400">{problem}</p>}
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
    <p title={text} className={`mt-1 flex items-start gap-1.5 text-xs ${compact ? 'truncate' : ''} ${t.startsWith('Not sent') || t.includes('failed') ? 'text-zinc-500' : 'text-emerald-400'}`}>
      <Send size={12} className="mt-0.5 shrink-0" aria-hidden="true" /><span className={compact ? 'truncate' : ''}>{text}</span>
    </p>
  )
}
