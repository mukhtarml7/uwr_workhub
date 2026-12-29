// For whoever runs the classes: which trainers have finished the day with every report in, and which students are due their mid-course feedback.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { BadgeCheck, Check, FileText, Send } from 'lucide-react'
import { Avatar, Pills } from './ui'
import { useStore } from '../data/store'
import { addDaysIso, today } from '../data/dates'
import { dayByTrainer } from '../data/opsDay'
import { MID_COURSE, midCourseDue } from '../data/training'

const DOT = { in: 'bg-brand-500 text-on-brand', missing: 'bg-amber-500/15 text-amber-400', coming: 'bg-zinc-800 text-zinc-300' }
const SAYS = { in: 'report is in', missing: 'report is missing', coming: 'still to come' }

function Row({ row, date }) {
  const { memberName } = useStore()
  const missing = row.items.filter((i) => i.state === 'missing').length, coming = row.items.filter((i) => i.state === 'coming')
  const done = !missing && !coming.length
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
      <Link to={`/sessions?trainer=${row.id}&date=${date}`} className="flex min-h-8 w-44 items-center gap-2 text-sm font-medium text-zinc-200 hover:underline"><Avatar name={memberName(row.id)} size="h-7 w-7" />{memberName(row.id)}</Link>
      <span className="flex flex-1 flex-wrap gap-1.5">
        {row.items.map((i) => <Link key={i.id} to={i.to} title={`${i.title}, ${SAYS[i.state]}`} className={`inline-flex min-h-7 items-center gap-1 rounded px-2.5 text-xs font-medium tabular-nums ${DOT[i.state]}`}>{i.state === 'in' && <Check size={12} aria-hidden="true" />}{i.time || 'Today'}<span className="sr-only">, {i.title}, {SAYS[i.state]}</span></Link>)}
      </span>
      <span className={`flex items-center gap-1.5 text-sm ${done ? 'font-semibold text-emerald-400' : missing ? 'font-semibold text-zinc-100' : 'text-zinc-500'}`}>
        {done ? <><BadgeCheck size={17} aria-hidden="true" /> Finished, all reports in</> : missing ? `${missing} ${missing === 1 ? 'report' : 'reports'} missing` : `Next at ${coming[0].time || 'later today'}`}
      </span>
    </li>
  )
}

export default function OpsToday() {
  const store = useStore()
  const { can, enrolments, sessions, students, courses, update } = store
  const [day, setDay] = useState('today')
  if (!can('classes')) return null
  const date = day === 'today' ? today() : addDaysIso(today(), -1)
  const rows = dayByTrainer(date, store).sort((a, b) => store.memberName(a.id).localeCompare(store.memberName(b.id)))
  const finished = rows.filter((r) => r.items.every((i) => i.state === 'in')).length
  const mid = enrolments.filter((e) => midCourseDue(e, sessions))
  return (
    <div className="mb-5 grid gap-5 empty:hidden">
      <section aria-labelledby="ops-day" className="panel p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 id="ops-day" className="text-base font-semibold text-zinc-100">Trainers’ day</h2>
            <p className="text-sm text-zinc-500">{rows.length ? `${finished} of ${rows.length} ${rows.length === 1 ? 'trainer has' : 'trainers have'} finished with every report in` : `No classes ${day === 'today' ? 'today' : 'yesterday'}.`}</p></div>
          <Pills label="Day" value={day} onChange={setDay} options={[['today', 'Today'], ['yesterday', 'Yesterday']]} />
        </div>
        {rows.length > 0 && <ul className="mt-2 divide-y divide-zinc-800">{rows.map((r) => <Row key={r.id} row={r} date={date} />)}</ul>}
      </section>
      {mid.length > 0 && (
        <section aria-labelledby="ops-mid" className="panel p-5">
          <h2 id="ops-mid" className="flex items-center gap-2 text-base font-semibold text-zinc-100"><Send size={17} aria-hidden="true" /> Mid-course feedback to send ({mid.length})</h2>
          <p className="text-sm text-zinc-500">These students have done {MID_COURSE} classes and all {MID_COURSE} reports are in.</p>
          <ul className="mt-2 divide-y divide-zinc-800">
            {mid.map((e) => {
              const s = students.find((x) => x.id === e.studentId), c = courses.find((x) => x.id === e.courseId)
              if (!s) return null
              return (
                <li key={e.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 text-sm">
                  <span><Link to={`/students/${s.id}`} className="inline-block min-h-6 font-medium text-zinc-200 hover:underline">{s.name}</Link>{c && <span className="text-zinc-500">, {c.name}</span>}</span>
                  <span className="flex flex-wrap gap-2">
                    <Link to={`/students/${s.id}/report`} className="btn-primary" aria-label={`Open the report of ${s.name}`}><FileText size={15} aria-hidden="true" /> Open the report</Link>
                    <button type="button" className="btn-ghost border border-white/10" aria-label={`Mark as sent, ${s.name}`} onClick={() => update('enrolments', e.id, { midcourseSentAt: new Date().toISOString() })}><Check size={15} aria-hidden="true" /> Mark as sent</button>
                  </span>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </div>
  )
}
