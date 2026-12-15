import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Pencil, Plus, CalendarPlus, FileText, Phone, Mail, School, MessageSquareText, FolderOpen } from 'lucide-react'
import { useStore } from '../data/store'
import { Avatar, Badge, Modal, PageHeader, RecordForm } from '../components/ui'
import { BookSession, SessionFeedback, BookingAlert } from '../components/SessionDialogs'
import { studentFields } from './Students'
import { ENROLMENT_STATUSES, avgRating, enrolmentProgress, sessionDue, isTrainer } from '../data/training'
import { fmtDate, today } from '../data/dates'

export default function StudentDetail() {
  const { id } = useParams()
  const { students, enrolments, sessions, courses, members, memberName, update, remove, add, isOps, me } = useStore()
  const [editing, setEditing] = useState(false)
  const [enrol, setEnrol] = useState(null)
  const [booking, setBooking] = useState(null)
  const [feedback, setFeedback] = useState(null)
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
    const course = courses.find((c) => c.id === d.courseId)
    const data = { ...d, studentId: id, sessionsPlanned: Number(d.sessionsPlanned) || course?.sessionsPlanned || 12 }
    if (enrol === 'new') await add('enrolments', data); else await update('enrolments', enrol.id, data)
    setEnrol(null)
  }

  return (
    <>
      <PageHeader
        title={<span className="flex items-center gap-3"><Avatar name={s.name} size="h-10 w-10" />{s.name}</span>}
        subtitle={[s.school, s.grade, s.className].filter(Boolean).join(', ') || 'Student'}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Badge value={s.status} />
            <Link to={`/students/${id}/report`} className="btn-ghost h-9 border border-white/10 px-3 text-sm"><FileText size={15} /> Report</Link>
            {isOps && <button className="btn-ghost h-9 border border-white/10 px-3 text-sm" onClick={() => setEditing(true)}><Pencil size={15} /> Edit</button>}
            {isOps && ens.some((e) => e.status === 'Active') && <button className="btn-primary" onClick={() => setBooking(ens.find((e) => e.status === 'Active').id)}><CalendarPlus size={16} /> Book session</button>}
          </div>
        } />

      <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <section className="panel p-5">
            <div className="mb-3 flex items-center justify-between"><h2 className="font-medium">Courses</h2>{isOps && <button className="btn-ghost h-8 px-2 text-xs" onClick={() => setEnrol('new')} disabled={!courses.length}><Plus size={14} /> Enrol in a course</button>}</div>
            {!courses.length && isOps && <p className="text-sm text-zinc-500">Create a course first under Students → Courses.</p>}
            <div className="space-y-3">
              {ens.map((e) => {
                const p = enrolmentProgress(e, sessions)
                const c = courses.find((x) => x.id === e.courseId)
                return (
                  <div key={e.id} className="rounded-lg border border-white/[0.08] p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div><p className="font-medium">{c?.name}{c?.level && <span className="ml-2 text-xs text-zinc-500">{c.level}</span>}</p><p className="text-xs text-zinc-500">Trainer {memberName(e.trainerId)}{e.startDate && `, started ${fmtDate(e.startDate)}`}</p></div>
                      <div className="flex items-center gap-2"><Badge value={e.status} />
                        {isOps && <button className="btn-ghost h-7 px-2 text-xs" onClick={() => setEnrol(e)}>Edit</button>}
                        {isOps && e.status === 'Active' && <button className="btn-ghost h-7 px-2 text-xs" onClick={() => setBooking(e.id)}>Book</button>}
                      </div>
                    </div>
                    <div className="mt-3 flex items-center gap-3">
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/[0.06]"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${p.pct}%` }} /></div>
                      <span className="text-sm tabular-nums text-zinc-300">{p.done}/{p.planned} sessions</span>
                    </div>
                    <p className="mt-1 text-xs text-zinc-500">{p.upcoming} booked ahead{p.missed ? `, ${p.missed} missed` : ''}</p>
                  </div>
                )
              })}
              {!ens.length && <p className="text-sm text-zinc-500">Not enrolled in a course yet.</p>}
            </div>
          </section>

          <section className="panel p-5">
            <h2 className="mb-3 font-medium">Sessions</h2>
            <ul className="divide-y divide-white/[0.05]">
              {list.map((x) => {
                const due = sessionDue(x, t0)
                const canLog = isOps || x.trainerId === me
                const avg = avgRating(x.ratings)
                return (
                  <li key={x.id} className="flex flex-wrap items-start gap-3 py-3">
                    <div className="w-24 shrink-0 text-sm"><p className="font-medium">{fmtDate(x.date)}</p><p className="text-xs text-zinc-500">{x.start}–{x.end}</p></div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2"><Badge value={x.status} />{x.attendance && <span className="text-xs text-zinc-500">{x.attendance}</span>}{avg > 0 && <span className="text-xs text-zinc-500">avg {avg.toFixed(1)}/5</span>}<span className="text-xs text-zinc-500">{memberName(x.trainerId)}{x.location && `, ${x.location}`}</span></div>
                      <BookingAlert x={x} />
                      {x.topics && <p className="mt-1 text-sm text-zinc-300">{x.topics}</p>}
                      {x.feedback && <p className="mt-1 flex gap-1.5 text-sm text-zinc-400"><MessageSquareText size={14} className="mt-0.5 shrink-0" />{x.feedback}</p>}
                    </div>
                    {canLog && (due || x.status !== 'Scheduled') && x.status !== 'Cancelled' && (
                      <button onClick={() => setFeedback(x)} className={due ? 'btn-primary h-8 px-3 text-xs' : 'btn-ghost h-8 px-2 text-xs'}>{due ? 'Log feedback' : 'Edit feedback'}</button>
                    )}
                    {isOps && x.status === 'Scheduled' && !due && <button onClick={() => update('sessions', x.id, { status: 'Cancelled' })} className="btn-ghost h-8 px-2 text-xs text-zinc-500">Cancel</button>}
                  </li>
                )
              })}
              {!list.length && <li className="py-6 text-center text-sm text-zinc-500">No sessions yet.</li>}
            </ul>
          </section>
        </div>

        <aside className="panel h-fit space-y-3 p-5 text-sm">
          <h2 className="font-medium">Details</h2>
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
          onDelete={() => { if (window.confirm(`Delete ${s.name} with all their sessions and feedback? This can't be undone.`)) { remove('students', id); window.history.back() } }} />
      </Modal>
      <Modal open={!!enrol} title={enrol === 'new' ? 'Enrol in a course' : 'Edit enrolment'} onClose={() => setEnrol(null)}>
        <RecordForm fields={enrolFields} initial={enrol === 'new' ? { courseId: courses[0]?.id, trainerId: trainerOptions[0]?.value, sessionsPlanned: courses[0]?.sessionsPlanned || 12, startDate: t0, status: 'Active' } : enrol} onSubmit={saveEnrol}
          onDelete={enrol && enrol !== 'new' ? () => { if (window.confirm('Remove this enrolment and its sessions?')) { remove('enrolments', enrol.id); setEnrol(null) } } : undefined} />
      </Modal>
      {booking && <BookSession open enrolmentId={booking} onClose={() => setBooking(null)} />}
      {feedback && <SessionFeedback session={feedback} onClose={() => setFeedback(null)} />}
    </>
  )
}
