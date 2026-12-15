// The week's sessions. Ops admins book and see everyone; trainers see their own and log feedback.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight, CalendarPlus, AlertCircle } from 'lucide-react'
import { useStore } from '../data/store'
import { Avatar, Badge, PageHeader } from '../components/ui'
import { BookSession, SessionFeedback, BookingAlert } from '../components/SessionDialogs'
import { addDaysIso, DAY_NAMES, fmtDate, mondayOf, today } from '../data/dates'
import { sessionDue } from '../data/training'

export default function Sessions() {
  const { sessions, students, enrolments, courses, members, memberName, isOps, me } = useStore()
  const [week, setWeek] = useState(mondayOf())
  const [trainer, setTrainer] = useState(isOps ? '' : me || '')
  const [booking, setBooking] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const t0 = today()
  const mine = (x) => !trainer || x.trainerId === trainer
  const inWeek = sessions.filter((x) => x.date >= week && x.date <= addDaysIso(week, 6) && mine(x) && x.status !== 'Cancelled')
  const overdue = sessions.filter((x) => sessionDue(x, t0) && x.date < week && mine(x))
  const name = (id) => students.find((s) => s.id === id)?.name ?? 'Student'
  const course = (x) => courses.find((c) => c.id === enrolments.find((e) => e.id === x.enrolmentId)?.courseId)?.name ?? ''
  const trainerIds = [...new Set(sessions.map((x) => x.trainerId).filter(Boolean))]

  const Card = ({ x }) => {
    const due = sessionDue(x, t0)
    const canLog = isOps || x.trainerId === me
    return (
      <div className={`rounded-lg border p-2.5 text-xs ${due ? 'border-amber-500/40 bg-amber-500/[0.06]' : 'border-white/[0.08] bg-zinc-900'}`}>
        <div className="flex items-center justify-between"><span className="font-medium tabular-nums text-zinc-300">{x.start}–{x.end}</span>{x.status !== 'Scheduled' && <Badge value={x.status} />}</div>
        <Link to={`/students/${x.studentId}`} className="mt-1 block truncate text-sm font-medium text-zinc-100 hover:text-brand-400">{name(x.studentId)}</Link>
        <p className="truncate text-zinc-500">{course(x)}</p>
        <p className="mt-1 flex items-center gap-1.5 truncate text-zinc-400"><Avatar name={memberName(x.trainerId)} size="h-4 w-4" />{memberName(x.trainerId)}</p>
        {x.location && <p className="truncate text-zinc-500">{x.location}</p>}
        <BookingAlert x={x} compact />
        {canLog && due && <button onClick={() => setFeedback(x)} className="btn-primary mt-2 h-7 w-full justify-center text-[11px]">Log feedback</button>}
      </div>
    )
  }

  return (
    <>
      <PageHeader title="Sessions" subtitle={isOps ? 'Every student session this week. Book new ones with a live trainer availability check.' : 'Your sessions. Log feedback after each one: it builds the student’s report.'}
        action={<div className="flex flex-wrap items-center gap-2">
          <button className="btn-ghost p-2" onClick={() => setWeek(addDaysIso(week, -7))} aria-label="Previous week"><ChevronLeft size={16} /></button>
          <span className="w-40 text-center text-sm font-medium">{fmtDate(week)} – {fmtDate(addDaysIso(week, 6))}</span>
          <button className="btn-ghost p-2" onClick={() => setWeek(addDaysIso(week, 7))} aria-label="Next week"><ChevronRight size={16} /></button>
          {isOps && <button className="btn-primary" onClick={() => setBooking(true)}><CalendarPlus size={16} /> Book session</button>}
        </div>} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <select className="input h-9 w-52" value={trainer} onChange={(e) => setTrainer(e.target.value)}>
          {isOps && <option value="">All trainers</option>}
          {[...new Set([me, ...trainerIds])].filter(Boolean).map((t) => <option key={t} value={t}>{memberName(t)}{t === me ? ' (me)' : ''}</option>)}
        </select>
        <span className="text-sm text-zinc-500">{inWeek.length} sessions this week, {inWeek.filter((x) => x.status === 'Completed').length} completed</span>
      </div>
      {overdue.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/[0.06] px-4 py-3 text-sm text-amber-400">
          <AlertCircle size={16} /> {overdue.length} earlier session{overdue.length === 1 ? '' : 's'} still need feedback:
          {overdue.slice(0, 6).map((x) => <button key={x.id} onClick={() => setFeedback(x)} className="rounded bg-amber-500/15 px-2 py-0.5 text-xs font-medium hover:bg-amber-500/25">{name(x.studentId)}, {fmtDate(x.date)}</button>)}
        </div>
      )}
      <div className="grid gap-3 md:grid-cols-4 xl:grid-cols-7">
        {DAY_NAMES.map((d, i) => {
          const date = addDaysIso(week, i)
          const items = inWeek.filter((x) => x.date === date).sort((a, b) => a.start.localeCompare(b.start))
          return (
            <div key={d} className={`min-h-40 rounded-lg border p-2 ${date === t0 ? 'border-brand-500/40 bg-brand-500/[0.04]' : 'border-white/[0.06] bg-white/[0.015]'}`}>
              <p className="mb-2 px-1 text-xs font-medium text-zinc-400">{d} <span className={date === t0 ? 'text-brand-400' : 'text-zinc-500'}>{fmtDate(date)}</span></p>
              <div className="space-y-2">{items.map((x) => <Card key={x.id} x={x} />)}</div>
              {!items.length && <p className="px-1 text-[11px] text-zinc-600">—</p>}
            </div>
          )
        })}
      </div>
      {booking && <BookSession open onClose={() => setBooking(false)} />}
      {feedback && <SessionFeedback session={feedback} onClose={() => setFeedback(null)} />}
      {!members.length && null}
    </>
  )
}
