import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarClock, FileSpreadsheet, Plus, Search } from 'lucide-react'
import { useStore } from '../data/store'
import { Avatar, Badge, EmptyState, PageHeader } from '../components/ui'
import { Card, Cards, ViewToggle, useView } from '../components/ui/card'
import AddStudent from '../components/AddStudent'
import StudentImport from '../components/StudentImport'
import { STUDENT_STATUSES, enrolmentProgress } from '../data/training'
import { currentPlan } from '../data/plans'
import { addDaysIso, fmtDate, mondayOf, today } from '../data/dates'
import { ClassTrack } from '../components/Tracks'
import { BookSession } from '../components/SessionDialogs'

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

function StudentCard({ s, progress, next, courses, memberName }) {
  const main = progress[0]
  const course = main && courses.find((c) => c.id === main.e.courseId)
  return (
    <Card to={`/students/${s.id}`} badge={s.status} face={<Avatar name={s.name} size="h-10 w-10" />}
      title={s.name} meta={[s.school, s.grade, s.className].filter(Boolean).join(', ') || 'No school added'}
      ring={main && { pct: main.pct, label: `${main.pct}% of ${course?.name} done` }} line={main ? course?.name : 'Not enrolled yet'} sub={main ? `${main.done} of ${main.planned} classes, with ${memberName(main.e.trainerId)}` : 'Add a course on their page'}
      foot={<><CalendarClock size={15} aria-hidden="true" />{next ? <>Next class {fmtDate(next.date)}, {next.start}</> : 'No class booked'}{progress.length > 1 && <span className="text-xs">({progress.length} courses)</span>}</>} />
  )
}

const VIEWS = [['list', 'By next class'], ['cards', 'Cards']]

/** One student on a line: the course, how far they are, and the next class or a button to book it. */
function StudentRow({ s, progress, next, courses, memberName, onBook }) {
  const main = progress[0], course = main && courses.find((c) => c.id === main.e.courseId)
  return (
    <li className="relative grid items-center gap-x-5 gap-y-2 px-5 py-3 transition-colors hover:bg-white/[0.03] md:grid-cols-[minmax(0,1.1fr)_minmax(0,1.3fr)_9rem]">
      <div className="flex min-w-0 items-center gap-3">
        <Avatar name={s.name} size="h-10 w-10" />
        <div className="min-w-0"><Link to={`/students/${s.id}`} className="card-open block font-medium text-zinc-100">{s.name}</Link><p className="truncate text-xs text-zinc-500">{[s.school, s.grade].filter(Boolean).join(', ') || 'No school added'}</p></div>
      </div>
      {main ? (
        <div className="min-w-0"><p className="flex justify-between gap-3 text-sm"><span className="truncate text-zinc-200">{course?.name}{progress.length > 1 && `, and ${progress.length - 1} more`}</span><span className="shrink-0 text-xs tabular-nums text-zinc-500">{main.done} of {main.planned}</span></p>
          <div className="my-1.5"><ClassTrack done={main.done} booked={next ? main.upcoming : 0} planned={main.planned} /></div><p className="truncate text-xs text-zinc-500">with {memberName(main.e.trainerId)}</p></div>
      ) : <p className="text-sm text-zinc-500">No course yet</p>}
      <div className="md:text-right">
        {next ? <><p className="text-sm font-medium text-zinc-100">{fmtDate(next.date)}</p><p className="text-xs tabular-nums text-zinc-500">{next.start}–{next.end}</p></>
          : onBook ? <button type="button" className="btn-primary relative z-[2] h-8 px-3 text-xs" onClick={onBook} aria-label={`Book a class for ${s.name}`}>Book a class</button> : s.status !== 'Active' && <Badge value={s.status} />}
      </div>
    </li>
  )
}

/** Sorted by what needs doing: nobody booked first, then by when the next class is. */
function StudentList({ rows, runs, ...rest }) {
  const [booking, setBooking] = useState('')
  const t0 = today(), sunday = addDaysIso(mondayOf(t0), 6)
  const groups = [['No class booked', 'Book the next class for these students.'], ['Not on a course yet', 'Open the student to choose a course.'], ['Today'], ['This week'], ['Later'], ['Not active now']].map(([title, hint]) => ({ title, hint, list: [] }))
  rows.forEach((r) => {
    const g = r.next ? (r.next.date === t0 ? 2 : r.next.date <= sunday ? 3 : 4) : r.s.status !== 'Active' ? 5 : r.ens.some((e) => e.status === 'Active') ? 0 : r.ens.length ? 5 : 1
    groups[g].list.push(r)
  })
  const when = (r) => (r.next ? r.next.date + r.next.start : '')
  return (
    <div className="space-y-6">
      {groups.filter((g) => g.list.length).map((g) => (
        <section key={g.title} >
          <h2 className="text-base font-semibold">{g.title}<span className="ml-2 text-sm font-normal text-zinc-500">{g.list.length}</span></h2>
          {g.hint && runs && <p className="text-sm text-zinc-500">{g.hint}</p>}
          <ul className="panel mt-3 divide-y divide-zinc-700/70 overflow-hidden">
            {g.list.sort((a, b) => when(a).localeCompare(when(b)) || a.s.name.localeCompare(b.s.name)).map((r) => { const e = r.ens.find((x) => x.status === 'Active'); return <StudentRow key={r.s.id} {...r} {...rest} onBook={runs && e && r.s.status === 'Active' ? () => setBooking(e.id) : null} /> })}
          </ul>
        </section>
      ))}
      {booking && <BookSession open enrolmentId={booking} onClose={() => setBooking('')} />}
    </div>
  )
}

export default function Students() {
  const { students, enrolments, sessions, courses, plans, planStudents, competitions, entries, memberName, can, sees, me } = useStore()
  const runs = can('classes')
  const [group, setGroup] = useState('')
  const [view, setView] = useView('students', VIEWS)
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('Active')
  const [trainer, setTrainer] = useState('')
  const [adding, setAdding] = useState(false)
  const [importing, setImporting] = useState(false)
  const t0 = today()

  const rows = students
    .filter((s) => (!status || s.status === status) && (!q || `${s.name} ${s.school} ${s.className}`.toLowerCase().includes(q.toLowerCase())))
    .map((s) => {
      const ens = enrolments.filter((e) => e.studentId === s.id && e.status !== 'Cancelled')
      const progress = ens.map((e) => ({ e, ...enrolmentProgress(e, sessions) }))
      const next = sessions.filter((x) => x.studentId === s.id && x.status === 'Scheduled' && x.date >= t0).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))[0]
      return { s, ens, progress, next }
    })
    .filter((r) => !group || (group === 'year' ? !!currentPlan(planStudents, r.s.id) : entries.some((e) => e.studentId === r.s.id && e.competitionId === group && e.status !== 'Withdrawn')))
    .filter((r) => !trainer || r.ens.some((e) => e.trainerId === trainer))
  const trainers = [...new Set(enrolments.map((e) => e.trainerId).filter(Boolean))]

  return (
    <>
      <PageHeader title="Students"
        subtitle={runs || sees('classes') ? `${students.filter((s) => s.status === 'Active').length} active students, ${courses.length} courses` : sees('yearlong') || can('competitions') ? 'Every student, for the area you look after. Please keep these records private.' : 'Students you teach. Only their own trainer and the people in charge can see student records.'}
        action={runs && <div className="flex flex-wrap items-center gap-2"><button className="btn-ghost" onClick={() => setImporting(true)}><FileSpreadsheet size={16} /> Import from Excel</button><button className="btn-primary" onClick={() => setAdding(true)}><Plus size={16} /> Add student</button></div>} />
      {importing && <StudentImport onClose={() => setImporting(false)} />}
      <div className="mb-5 flex flex-wrap items-center gap-3">
          <div className="relative"><Search size={14} className="absolute left-2.5 top-2.5 text-zinc-500" /><input aria-label="Search students" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search students" className="input h-9 w-56 pl-8" /></div>
          <select aria-label="Status" className="input h-9 w-36" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Any status</option>{STUDENT_STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
          {sees('classes') && <select aria-label="Trainer" className="input h-9 w-44" value={trainer} onChange={(e) => setTrainer(e.target.value)}><option value="">Any trainer</option>{trainers.map((t) => <option key={t} value={t}>{memberName(t)}{t === me ? ' (me)' : ''}</option>)}</select>}
          {(plans.length > 0 || competitions.length > 0) && <select aria-label="Year-long or competition" className="input h-9 w-56" value={group} onChange={(e) => setGroup(e.target.value)}><option value="">Year-long and others</option>{plans.length > 0 && <option value="year">Year-long only</option>}{competitions.map((c) => <option key={c.id} value={c.id}>In {c.name}</option>)}</select>}
          <ViewToggle view={view} setView={setView} options={VIEWS} />
      </div>
      {!rows.length ? <EmptyState text={students.length ? 'No students match.' : runs ? 'No students yet. Add your first student.' : 'No students assigned to you yet.'} />
        : view === 'cards' ? <Cards>{rows.map((r) => <li key={r.s.id} ><StudentCard {...r} courses={courses} memberName={memberName} /></li>)}</Cards>
          : <StudentList rows={rows} runs={runs} courses={courses} memberName={memberName} />}
      {adding && <AddStudent fields={studentFields} onClose={() => setAdding(false)} />}
    </>
  )
}
