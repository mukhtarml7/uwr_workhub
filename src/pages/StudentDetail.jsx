import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Pencil, Plus, CalendarPlus, FileText, Phone, Mail, School, MessageSquareText, FolderOpen } from 'lucide-react'
import { useStore } from '../data/store'
import { Badge, DateLeaf, Modal, PageHeader, RecordForm } from '../components/ui'
import CourseCover from '../components/CourseCover'
import { BookSession, SessionFeedback, BookingAlert } from '../components/SessionDialogs'
import { ClassLength, StartLength } from '../components/ClassLength'
import { lengthText, startPlan, usualMinutes } from '../data/classLength'
import { Photos } from '../components/Media'
import { StudentPlan } from '../components/YearPlans'
import { StudentCompetitions } from '../components/Competing'
import { studentFields } from './Students'
import { ENROLMENT_STATUSES, avgRating, courseHours, enrolmentProgress, sessionDue, isTrainer, takes } from '../data/training'
import { fmtDate, today } from '../data/dates'

/** Start a course for this student. The number of classes follows from the length of one class. */
function EnrolForm({ courses, trainers, onSubmit }) {
  const [f, setF] = useState({ courseId: courses[0]?.id || '', trainerId: trainers[0]?.value || '', startDate: today() })
  const [size, setSize] = useState({ minutes: '', planned: '' })
  const course = courses.find((c) => c.id === f.courseId)
  return (
    <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); onSubmit({ ...f, ...startPlan(course, size.minutes, size.planned), status: 'Active' }) }}>
      <div><label className="label" htmlFor="en-course">Course</label><select id="en-course" className="input" value={f.courseId} onChange={(e) => { setF({ ...f, courseId: e.target.value }); setSize({ minutes: '', planned: '' }) }}>{courses.map((c) => <option key={c.id} value={c.id}>{c.name}{c.level ? `, ${c.level}` : ''}</option>)}</select></div>
      <div><label className="label" htmlFor="en-trainer">Trainer</label><select id="en-trainer" className="input" value={f.trainerId} onChange={(e) => setF({ ...f, trainerId: e.target.value })}>{trainers.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</select></div>
      <StartLength id="en" course={course} value={size} onChange={setSize} />
      <div><label className="label" htmlFor="en-start">Start date</label><input id="en-start" type="date" className="input" value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} /></div>
      <div className="flex justify-end sm:col-span-2"><button type="submit" className="btn-primary" disabled={!course}>Enrol</button></div>
    </form>
  )
}

/** One dot per planned class: filled when done, ringed when booked. */
function ClassTrack({ done, booked, planned }) {
  const n = Math.min(Math.max(planned, done), 40)
  return (
    <div aria-hidden="true" className="mt-4 flex flex-wrap gap-1.5">
      {Array.from({ length: n }, (_, i) => <span key={i} className={`h-3.5 w-3.5 rounded-full ${i < done ? 'bar-grow bg-brand-500' : i < done + booked ? 'bar-sun bg-sun ring-1 ring-inset ring-black/20' : 'bg-zinc-700'}`} style={{ animationDelay: `${i * 35}ms` }} />)}
    </div>
  )
}

export default function StudentDetail() {
  const { id } = useParams()
  const { students, enrolments, sessions, batches, media, courses, members, memberName, update, remove, add, can, heads, me } = useStore()
  const runs = can('classes')
  const [editing, setEditing] = useState(false)
  const [enrol, setEnrol] = useState(null)
  const [booking, setBooking] = useState(null)
  const [feedback, setFeedback] = useState(null)
  const [length, setLength] = useState(null)
  const [rest, setRest] = useState(false)
  const s = students.find((x) => x.id === id)
  if (!s) return <p className="text-zinc-400">Student not found, or not one of yours. <Link className="text-brand-400" to="/students">Back to students</Link></p>

  const ens = enrolments.filter((e) => e.studentId === id)
  const list = sessions.filter((x) => x.studentId === id).sort((a, b) => (b.date + b.start).localeCompare(a.date + a.start))
  const t0 = today()
  const trainerOptions = members.filter((m) => isTrainer(m) || m.access === 'ops' || m.access === 'admin').map((m) => ({ value: m.id, label: m.name }))
  const enrolFields = [
    { name: 'courseId', label: 'Course', type: 'select', options: courses.map((c) => ({ value: c.id, label: `${c.name}${c.level ? `, ${c.level}` : ''}` })) },
    { name: 'trainerId', label: 'Trainer', type: 'select', options: trainerOptions },
    { name: 'sessionsPlanned', label: 'Sessions planned', type: 'number' },
    { name: 'startDate', label: 'Start date', type: 'date' },
    { name: 'status', label: 'Status', type: 'select', options: ENROLMENT_STATUSES },
  ]
  const saveEnrol = async (d) => {
    const course = courses.find((c) => c.id === d.courseId), n = Number(d.sessionsPlanned) || course?.sessionsPlanned || 12
    const data = { ...d, studentId: id, sessionsPlanned: n }
    // Classes added or taken away by hand bring their hours with them.
    if (enrol !== 'new' && enrol.courseHours && n !== enrol.sessionsPlanned) data.courseHours = Math.max(0.25, enrol.courseHours + ((n - enrol.sessionsPlanned) * usualMinutes(enrol, course, sessions)) / 60)
    if (enrol === 'new') await add('enrolments', data); else await update('enrolments', enrol.id, data)
    setEnrol(null)
  }

  return (
    <>
      <PageHeader
        title={s.name}
        subtitle={[s.school, s.grade, s.className].filter(Boolean).join(', ') || 'Student'}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Badge value={s.status} />
            <Link to={`/students/${id}/report`} className="btn-ghost h-9 border border-white/10 px-3 text-sm"><FileText size={15} /> Report</Link>
            {runs && <button className="btn-ghost h-9 border border-white/10 px-3 text-sm" onClick={() => setEditing(true)}><Pencil size={15} /> Edit</button>}
            {runs && ens.some((e) => e.status === 'Active') && <button className="btn-primary" onClick={() => setBooking(ens.find((e) => e.status === 'Active').id)}><CalendarPlus size={16} /> Book session</button>}
          </div>
        } />

      <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <section className="panel p-5">
            <div className="mb-3 flex items-center justify-between"><h2 className="font-display text-base font-bold tracking-tight">Courses</h2>{runs && <button className="btn-ghost h-8 px-2 text-xs" onClick={() => setEnrol('new')} disabled={!courses.length}><Plus size={14} /> Enrol in a course</button>}</div>
            {!courses.length && runs && <p className="text-sm text-zinc-500">Add a course first on the Courses page.</p>}
            <div className="space-y-3">
              {ens.map((e) => {
                const p = enrolmentProgress(e, sessions)
                const c = courses.find((x) => x.id === e.courseId), h = courseHours(e, sessions, c), each = usualMinutes(e, c, sessions)
                return (
                  <div key={e.id} className="cover-host overflow-hidden rounded-lg bg-zinc-800/60 sm:flex">
                    {c && <CourseCover course={c} className="h-24 sm:h-auto sm:w-40 sm:shrink-0" />}
                    <div className="min-w-0 flex-1 p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div><h3 className="font-display text-lg font-bold leading-snug tracking-tight">{c ? <Link to={`/courses/${c.id}`} className="hover:underline">{c.name}</Link> : 'Course'}</h3><p className="text-xs text-zinc-400">{[c?.level, `with ${memberName(e.trainerId)}`, e.startDate && `started ${fmtDate(e.startDate)}`].filter(Boolean).join(', ')}</p>{batches.some((b) => b.id === e.batchId) && <p className="text-xs"><Link to={`/batches?batch=${e.batchId}`} className="font-medium text-brand-400 underline underline-offset-4">In the batch {batches.find((b) => b.id === e.batchId).name}</Link></p>}</div>
                        <div className="flex flex-wrap items-center gap-1"><Badge value={e.status} />
                          {ens.length > 1 && e.status !== 'Cancelled' && <Link to={`/students/${id}/report?course=${e.id}`} className="btn-ghost h-7 px-2 text-xs" aria-label={`Report for ${c?.name ?? 'this course'} only`}>Report</Link>}
                          {runs && <button className="btn-ghost h-7 px-2 text-xs" onClick={() => setEnrol(e)}>Edit</button>}
                          {runs && e.status === 'Active' && <button className="btn-ghost h-7 px-2 text-xs" onClick={() => setBooking(e.id)}>Book</button>}
                          {runs && ['Active', 'Paused'].includes(e.status) && <button className="btn-ghost h-7 px-2 text-xs" onClick={() => setLength(e)}>Class length</button>}
                        </div>
                      </div>
                      <ClassTrack done={p.done} booked={p.upcoming} planned={p.planned} />
                      <p className="mt-2 text-xs text-zinc-400">{p.done} of {p.planned} classes done, {p.upcoming} booked ahead{p.missed ? `, ${p.missed} missed` : ''}{h.total > 0 && `. ${h.done} of ${h.total} hours`}{each > 0 && `, ${lengthText(each)} a class`}</p>
                    </div>
                  </div>
                )
              })}
              {!ens.length && <p className="text-sm text-zinc-500">Not enrolled in a course yet.</p>}
            </div>
          </section>

          <StudentPlan studentId={id} />
          <StudentCompetitions studentId={id} />

          <section className="panel p-5">
            <h2 className="mb-3 font-display text-base font-bold tracking-tight">Classes</h2>
            <ul className="divide-y divide-white/[0.05]">
              {list.map((x) => {
                const due = sessionDue(x, t0)
                const canLog = runs || takes(x, me)
                const avg = avgRating(x.ratings)
                return (
                  <li key={x.id} className="flex flex-wrap items-start gap-3 py-3">
                    <DateLeaf date={x.date} tone={x.status === 'Completed' ? 'var(--color-leaf)' : undefined} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2"><span className="text-sm font-medium tabular-nums text-zinc-200">{x.start}–{x.end}</span><Badge value={x.status} />{x.attendance && <span className="text-xs text-zinc-500">{x.attendance}</span>}{avg > 0 && <span className="text-xs text-zinc-500">avg {avg.toFixed(1)}/5</span>}<span className="text-xs text-zinc-500">{memberName(x.trainerId)}{x.location && `, ${x.location}`}</span></div>
                      <BookingAlert x={x} />
                      {x.topics && <p className="mt-1 text-sm text-zinc-300">{x.topics}</p>}
                      {x.feedback && <p className="mt-1 flex gap-1.5 text-sm text-zinc-400"><MessageSquareText size={14} className="mt-0.5 shrink-0" />{x.feedback}</p>}
                      {media.some((m) => m.sessionId === x.id) && <div className="mt-2"><Photos owner={{ sessionId: x.id }} bare /></div>}
                    </div>
                    {canLog && (due || x.status !== 'Scheduled') && x.status !== 'Cancelled' && (
                      <button onClick={() => setFeedback(x)} className={due ? 'btn-primary h-8 px-3 text-xs' : 'btn-ghost h-8 px-2 text-xs'}>{due ? 'Log feedback' : 'Edit feedback'}</button>
                    )}
                    {runs && x.status === 'Scheduled' && !due && <button onClick={() => update('sessions', x.id, { status: 'Cancelled' })} className="btn-ghost h-8 px-2 text-xs text-zinc-500">Cancel</button>}
                  </li>
                )
              })}
              {!list.length && <li className="py-6 text-center text-sm text-zinc-500">No classes yet.</li>}
            </ul>
          </section>
        </div>

        <aside className="panel h-fit space-y-3 p-5 text-sm">
          <h2 className="font-display text-base font-bold tracking-tight">Details</h2>
          {s.school && <p className="flex items-center gap-2 text-zinc-300"><School size={14} className="text-zinc-500" />{s.school}{s.grade && `, ${s.grade}`}</p>}
          {s.guardianName && <p className="text-zinc-300"><span className="text-zinc-500">Guardian:</span> {s.guardianName}</p>}
          {s.guardianPhone && <a href={`https://wa.me/${s.guardianPhone.replace(/[^\d]/g, '')}`} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-brand-400 hover:underline"><Phone size={14} />{s.guardianPhone}</a>}
          {s.guardianEmail && <a href={`mailto:${s.guardianEmail}`} className="flex items-center gap-2 text-brand-400 hover:underline"><Mail size={14} />{s.guardianEmail}</a>}
          {s.notes && <p className="whitespace-pre-wrap rounded-lg bg-white/[0.03] p-3 text-zinc-300">{s.notes}</p>}
          {s.driveFolderUrl && <a href={s.driveFolderUrl} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-brand-400 hover:underline"><FolderOpen size={14} />Drive folder</a>}
          {!s.school && !s.guardianName && !s.notes && <p className="text-zinc-500">No details yet.</p>}
        </aside>
      </div>

      <Modal open={editing} title="Edit student" onClose={() => setEditing(false)}>
        <RecordForm fields={studentFields} initial={{ ...s, notifyGuardian: String(s.notifyGuardian !== false) }} onSubmit={(d) => { update('students', id, { ...d, notifyGuardian: d.notifyGuardian !== 'false' }); setEditing(false) }}
          onDelete={!heads('classes') ? undefined : () => { if (window.confirm(`Delete ${s.name} with all their sessions and feedback? This can't be undone.`)) { remove('students', id); window.history.back() } }} />
      </Modal>
      <Modal open={!!enrol} title={enrol === 'new' ? 'Enrol in a course' : 'Edit enrolment'} onClose={() => setEnrol(null)}>
        {enrol === 'new' ? <EnrolForm courses={courses} trainers={trainerOptions} onSubmit={saveEnrol} /> : <RecordForm fields={enrolFields} initial={enrol} onSubmit={saveEnrol}
          onDelete={heads('classes') ? () => { if (window.confirm('Remove this enrolment and its sessions?')) { remove('enrolments', enrol.id); setEnrol(null) } } : undefined} />}
      </Modal>
      {length && <ClassLength enrolment={length} onClose={() => setLength(null)} onBook={(e) => { setLength(null); setBooking(e); setRest(true) }} />}
      {booking && <BookSession open enrolmentId={booking} rest={rest} onClose={() => { setBooking(null); setRest(false) }} />}
      {feedback && <SessionFeedback session={feedback} onClose={() => setFeedback(null)} />}
    </>
  )
}
