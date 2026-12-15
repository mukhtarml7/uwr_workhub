import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, Search, BookOpen, Users } from 'lucide-react'
import { useStore } from '../data/store'
import { Avatar, Badge, EmptyState, Modal, PageHeader, RecordForm } from '../components/ui'
import { STUDENT_STATUSES, enrolmentProgress } from '../data/training'
import { fmtDate, today } from '../data/dates'

export const studentFields = [
  { name: 'name', label: 'Student name', required: true },
  { name: 'status', label: 'Status', type: 'select', options: STUDENT_STATUSES },
  { name: 'school', label: 'School' },
  { name: 'grade', label: 'Grade or age' },
  { name: 'className', label: 'Class or group (optional)' },
  { name: 'guardianName', label: 'Parent / guardian' },
  { name: 'guardianPhone', label: 'Guardian phone' },
  { name: 'guardianEmail', label: 'Guardian email', type: 'email' },
  { name: 'notifyGuardian', label: 'Booking confirmations to the parent', type: 'select', options: [{ value: 'true', label: 'Send by email and WhatsApp' }, { value: 'false', label: "Don't send" }] },
  { name: 'notes', label: 'Notes (allergies, needs, goals)', type: 'textarea' },
]
const courseFields = [
  { name: 'name', label: 'Course name', required: true },
  { name: 'level', label: 'Level', placeholder: 'e.g. Beginner, Level 2' },
  { name: 'sessionsPlanned', label: 'Sessions in the course', type: 'number' },
  { name: 'skills', label: 'Skills rated each session (comma separated)', full: true },
  { name: 'description', label: 'Description', type: 'textarea' },
]

function Courses() {
  const { courses, enrolments, add, update, remove, isOps } = useStore()
  const [editing, setEditing] = useState(null)
  const save = (d) => {
    const data = { ...d, sessionsPlanned: Number(d.sessionsPlanned) || 12, skills: String(d.skills || '').split(',').map((s) => s.trim()).filter(Boolean) }
    if (editing === 'new') add('courses', data); else update('courses', editing.id, data)
    setEditing(null)
  }
  return (
    <>
      {isOps && <div className="mb-4 flex justify-end"><button className="btn-primary" onClick={() => setEditing('new')}><Plus size={16} /> New course</button></div>}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {courses.map((c) => (
          <button key={c.id} disabled={!isOps} onClick={() => setEditing(c)} className="anim-item lift panel p-5 text-left">
            <div className="flex items-start justify-between gap-2"><h3 className="font-medium">{c.name}</h3>{c.level && <span className="rounded bg-white/5 px-1.5 py-0.5 text-[11px] text-zinc-400">{c.level}</span>}</div>
            <p className="mt-1 text-sm text-zinc-400">{c.sessionsPlanned} sessions, {enrolments.filter((e) => e.courseId === c.id && e.status === 'Active').length} active students</p>
            <div className="mt-3 flex flex-wrap gap-1">{c.skills.map((s) => <span key={s} className="rounded bg-brand-500/10 px-1.5 py-0.5 text-[11px] text-brand-400">{s}</span>)}</div>
          </button>
        ))}
      </div>
      {!courses.length && <EmptyState text={isOps ? 'No courses yet. Add your first course, such as "Robotics Level 1, 12 sessions".' : 'No courses yet.'} />}
      <Modal open={!!editing} title={editing === 'new' ? 'New course' : 'Edit course'} onClose={() => setEditing(null)}>
        <RecordForm fields={courseFields}
          initial={editing === 'new' ? { sessionsPlanned: 12, skills: 'Building, Coding, Problem solving, Teamwork, Creativity' } : editing && { ...editing, skills: editing.skills.join(', ') }}
          onSubmit={save}
          onDelete={editing && editing !== 'new' && !enrolments.some((e) => e.courseId === editing.id) ? () => { remove('courses', editing.id); setEditing(null) } : undefined} />
      </Modal>
    </>
  )
}

export default function Students() {
  const { students, enrolments, sessions, courses, memberName, add, isOps, me } = useStore()
  const [tab, setTab] = useState('students')
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('Active')
  const [trainer, setTrainer] = useState('')
  const [adding, setAdding] = useState(false)
  const t0 = today()

  const rows = students
    .filter((s) => (!status || s.status === status) && (!q || `${s.name} ${s.school} ${s.className}`.toLowerCase().includes(q.toLowerCase())))
    .map((s) => {
      const ens = enrolments.filter((e) => e.studentId === s.id && e.status !== 'Cancelled')
      const progress = ens.map((e) => ({ e, ...enrolmentProgress(e, sessions) }))
      const next = sessions.filter((x) => x.studentId === s.id && x.status === 'Scheduled' && x.date >= t0).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))[0]
      return { s, ens, progress, next }
    })
    .filter((r) => !trainer || r.ens.some((e) => e.trainerId === trainer))
  const trainers = [...new Set(enrolments.map((e) => e.trainerId).filter(Boolean))]

  return (
    <>
      <PageHeader title="Students"
        subtitle={isOps ? `${students.filter((s) => s.status === 'Active').length} active students, ${courses.length} courses` : 'Students you teach. Only admins, ops admins and each student’s own trainer can see student records.'}
        action={isOps && tab === 'students' && <button className="btn-primary" onClick={() => setAdding(true)}><Plus size={16} /> Add student</button>} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex gap-1 rounded-lg bg-white/[0.04] p-1 text-sm">
          {[['students', 'Students', Users], ['courses', 'Courses', BookOpen]].map(([k, label, Icon]) => (
            <button key={k} onClick={() => setTab(k)} className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 ${tab === k ? 'bg-zinc-900 font-medium text-zinc-100 shadow-sm' : 'text-zinc-500'}`}><Icon size={14} />{label}</button>
          ))}
        </div>
        {tab === 'students' && <>
          <div className="relative"><Search size={14} className="absolute left-2.5 top-2.5 text-zinc-500" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search students" className="input h-9 w-56 pl-8" /></div>
          <select className="input h-9 w-36" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Any status</option>{STUDENT_STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
          {isOps && <select className="input h-9 w-44" value={trainer} onChange={(e) => setTrainer(e.target.value)}><option value="">Any trainer</option>{trainers.map((t) => <option key={t} value={t}>{memberName(t)}{t === me ? ' (me)' : ''}</option>)}</select>}
        </>}
      </div>
      {tab === 'courses' ? <Courses /> : (
        <div className="panel overflow-x-auto">
          <table className="w-full min-w-[820px] text-sm">
            <thead><tr className="border-b border-white/[0.06] text-left text-xs text-zinc-500">
              <th className="px-4 py-2.5 font-medium">Student</th><th className="px-3 py-2.5 font-medium">Course and progress</th><th className="px-3 py-2.5 font-medium">Trainer</th><th className="px-3 py-2.5 font-medium">Next session</th><th className="px-3 py-2.5 font-medium">Status</th>
            </tr></thead>
            <tbody>
              {rows.map(({ s, progress, next }) => (
                <tr key={s.id} className="border-b border-white/[0.04] last:border-0 hover:bg-white/[0.02]">
                  <td className="px-4 py-2.5"><Link to={`/students/${s.id}`} className="flex items-center gap-2.5 hover:text-brand-400"><Avatar name={s.name} size="h-7 w-7" /><span><span className="block font-medium">{s.name}</span><span className="block text-xs text-zinc-500">{[s.school, s.grade, s.className].filter(Boolean).join(', ')}</span></span></Link></td>
                  <td className="px-3 py-2.5">
                    {progress.map(({ e, done, planned, pct }) => (
                      <div key={e.id} className="mb-1 last:mb-0">
                        <div className="flex justify-between gap-3 text-xs"><span className="text-zinc-300">{courses.find((c) => c.id === e.courseId)?.name}</span><span className="tabular-nums text-zinc-500">{done}/{planned}</span></div>
                        <div className="mt-1 h-1.5 w-56 overflow-hidden rounded-full bg-white/[0.06]"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} /></div>
                      </div>
                    ))}
                    {!progress.length && <span className="text-xs text-zinc-500">Not enrolled</span>}
                  </td>
                  <td className="px-3 py-2.5 text-zinc-300">{[...new Set(progress.map(({ e }) => memberName(e.trainerId)))].join(', ') || '—'}</td>
                  <td className="px-3 py-2.5 text-zinc-400">{next ? `${fmtDate(next.date)} ${next.start}` : '—'}</td>
                  <td className="px-3 py-2.5"><Badge value={s.status} /></td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={5} className="px-4 py-10 text-center text-sm text-zinc-500">{students.length ? 'No students match.' : isOps ? 'No students yet. Add your first student.' : 'No students assigned to you yet.'}</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      <Modal open={adding} title="Add student" onClose={() => setAdding(false)}>
        <RecordForm fields={studentFields} initial={{ status: 'Active', notifyGuardian: 'true' }} submitLabel="Add student" onSubmit={async (d) => { await add('students', { ...d, notifyGuardian: d.notifyGuardian !== 'false' }); setAdding(false) }} />
      </Modal>
    </>
  )
}
