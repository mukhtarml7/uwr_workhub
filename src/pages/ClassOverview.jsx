// Class overview for ops admins (everyone) and trainers (their own students, via database permissions).
import { Link } from 'react-router-dom'
import { Users, CalendarCheck, MessageSquareWarning, UserCheck, Star, NotebookPen, AlertTriangle } from 'lucide-react'
import { useStore } from '../data/store'
import OpsToday from '../components/OpsToday'
import { Avatar, PageHeader } from '../components/ui'
import { Stat } from '../components/growth'
import { addDaysIso, mondayOf, today, toMin, fmtDate } from '../data/dates'
import { lastDays, isWeekend, periodStats } from '../data/daily'
import { avgRating, enrolmentProgress, sessionDue, isTrainer, takes } from '../data/training'

const Bar = ({ pct, tone = 'bg-brand-500' }) => (
  <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.06]"><div className={`h-full rounded-full ${tone}`} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} /></div>
)

export default function ClassOverview() {
  const { students: allStudents, enrolments: allEnrolments, sessions: allSessions, practices, courses, availability, members, memberName, sees, me, dailyReports = [], dayLists = [], seesDay } = useStore()
  const runs = sees('classes')
  // Someone who plans the year or registers for competitions reads more students than their own; this page is about their own.
  const own = (rows) => (runs ? rows : rows.filter((r) => takes(r, me)))
  const enrolments = own(allEnrolments), sessions = own(allSessions)
  const students = runs ? allStudents : allStudents.filter((s) => enrolments.some((e) => e.studentId === s.id))
  const t0 = today(), week = mondayOf(), weekEnd = addDaysIso(week, 6), d30 = addDaysIso(t0, -30)
  const hrs = (x) => (toMin(x.end) - toMin(x.start)) / 60

  const thisWeek = sessions.filter((x) => x.date >= week && x.date <= weekEnd && x.status !== 'Cancelled')
  const feedbackDue = sessions.filter((x) => sessionDue(x, t0))
  const last30 = sessions.filter((x) => x.date >= d30 && x.date <= t0 && (x.status === 'Completed' || x.status === 'Missed'))
  const attended = last30.filter((x) => x.status === 'Completed').length
  const rated = last30.filter((x) => avgRating(x.ratings) > 0)
  const avg30 = rated.length ? rated.reduce((n, x) => n + avgRating(x.ratings), 0) / rated.length : 0
  const activeStudents = students.filter((s) => s.status === 'Active')

  const trainerIds = [...new Set([...members.filter(isTrainer).map((m) => m.id), ...thisWeek.map((x) => x.trainerId)])].filter(Boolean)
  const given = [...thisWeek, ...own(practices).filter((p) => p.date >= week && p.date <= weekEnd && p.status !== 'Cancelled')]
  const load = trainerIds.map((id) => {
    const booked = given.filter((x) => takes(x, id)).reduce((n, x) => n + hrs(x), 0)
    const free = availability.filter((a) => a.memberId === id && a.weekStart === week).reduce((n, a) => n + hrs(a), 0)
    return { id, sessions: given.filter((x) => takes(x, id)).length, booked, free, due: feedbackDue.filter((x) => x.trainerId === id).length, students: new Set(enrolments.filter((e) => e.trainerId === id && e.status === 'Active').map((e) => e.studentId)).size }
  }).sort((a, b) => b.booked - a.booked)

  // Students who need attention, with the reasons.
  const attention = activeStudents.map((s) => {
    const mine = sessions.filter((x) => x.studentId === s.id).sort((a, b) => a.date.localeCompare(b.date))
    const held = mine.filter((x) => x.status === 'Completed' || x.status === 'Missed').slice(-4)
    const reasons = []
    const missed = held.filter((x) => x.status === 'Missed').length
    if (missed >= 2) reasons.push(`Missed ${missed} of the last ${held.length}`)
    const recent = mine.filter((x) => avgRating(x.ratings) > 0).slice(-3)
    const ra = recent.length ? recent.reduce((n, x) => n + avgRating(x.ratings), 0) / recent.length : 0
    if (recent.length >= 2 && ra < 2.5) reasons.push(`Low ratings lately (${ra.toFixed(1)}/5)`)
    const ens = enrolments.filter((e) => e.studentId === s.id && e.status === 'Active')
    if (ens.length && !mine.some((x) => x.status === 'Scheduled' && x.date >= t0)) reasons.push('No session booked')
    ens.forEach((e) => { const p = enrolmentProgress(e, sessions); if (p.planned && p.planned - p.done <= 1) reasons.push(p.done >= p.planned ? 'Course finished: certificate and next level' : '1 session left: plan the next level') })
    return { s, reasons }
  }).filter((x) => x.reasons.length)

  const workDays = lastDays(t0, 7).filter((d) => !isWeekend(d))
  const reporters = (runs ? trainerIds : [me]).filter((id) => id && seesDay(id)).map((id) => ({ id, ...periodStats(dailyReports, dayLists, id, workDays) }))

  const courseRows = courses.map((c) => {
    const ens = enrolments.filter((e) => e.courseId === c.id && e.status === 'Active')
    const pct = ens.length ? ens.reduce((n, e) => n + enrolmentProgress(e, sessions).pct, 0) / ens.length : 0
    return { c, n: ens.length, pct: Math.round(pct) }
  }).filter((r) => r.n)

  return (
    <>
      <PageHeader title="Class overview" subtitle={runs ? 'Students, sessions and trainers at a glance.' : 'Your students and sessions at a glance.'} />
      <OpsToday />
      <div className="stat-grid grid grid-cols-2 gap-4 xl:grid-cols-5">
        <Stat label="Active students" value={activeStudents.length} hint={`${enrolments.filter((e) => e.status === 'Active').length} active enrolments`} icon={Users} to="/students" />
        <Stat label="Sessions this week" value={thisWeek.length} hint={`${thisWeek.filter((x) => x.status === 'Completed').length} completed so far`} icon={CalendarCheck} tone="text-brand-400" to="/sessions" />
        <Stat label="Feedback to log" value={feedbackDue.length} hint={feedbackDue.length ? `Oldest ${fmtDate(feedbackDue.map((x) => x.date).sort()[0])}` : 'All caught up'} icon={MessageSquareWarning} tone={feedbackDue.length ? 'text-amber-400' : 'text-emerald-400'} to="/sessions" />
        <Stat label="Attendance, last 30 days" value={last30.length ? `${Math.round((attended / last30.length) * 100)}%` : '—'} hint={`${attended} of ${last30.length} sessions attended`} icon={UserCheck} tone="text-emerald-400" to="/students" />
        <Stat label="Average rating, 30 days" value={avg30 ? avg30.toFixed(1) : '—'} hint="Across all skills, 1 to 5" icon={Star} tone="text-violet-400" to="/students" />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <section className="panel p-5">
          <h2 className="mb-1 font-medium">Trainer load this week</h2>
          <p className="mb-4 text-xs text-zinc-500">Booked hours against the hours each trainer marked free.</p>
          <div className="space-y-3">
            {load.map((t) => (
              <Link key={t.id} to={`/sessions?trainer=${t.id}`} className="-mx-2 rounded-lg px-2 py-1 hover:bg-white/[0.04] grid grid-cols-[minmax(0,1fr)_64px_minmax(0,1fr)] sm:grid-cols-[160px_1fr_110px] items-center gap-3 text-sm">
                <span className="flex items-center gap-2 truncate"><Avatar name={memberName(t.id)} size="h-6 w-6" />{memberName(t.id)}</span>
                <div title={`${t.booked} h booked of ${t.free} h free`}><Bar pct={t.free ? (t.booked / t.free) * 100 : t.booked ? 100 : 0} tone={t.free && t.booked > t.free ? 'bg-rose-500' : 'bg-brand-500'} /></div>
                <span className="text-right text-xs tabular-nums text-zinc-400">{t.booked}h / {t.free ? `${t.free}h free` : 'no availability'}{t.due ? <span className="block text-amber-400">{t.due} feedback due</span> : null}</span>
              </Link>
            ))}
            {!load.length && <p className="text-sm text-zinc-500">No trainers yet. Set access to Trainer under Team.</p>}
          </div>
        </section>

        <section className="panel p-5">
          <h2 className="mb-1 font-medium">Students needing attention</h2>
          <p className="mb-3 text-xs text-zinc-500">Missed sessions, low ratings, nothing booked, or nearly finished.</p>
          <ul className="divide-y divide-white/[0.05]">
            {attention.slice(0, 10).map(({ s, reasons }) => (
              <li key={s.id} className="flex items-start gap-3 py-2.5">
                <Avatar name={s.name} size="h-7 w-7" />
                <div className="min-w-0 flex-1"><Link to={`/students/${s.id}`} className="text-sm font-medium hover:text-brand-400">{s.name}</Link>
                  <div className="mt-1 flex flex-wrap gap-1">{reasons.map((r) => <span key={r} className={`rounded px-1.5 py-0.5 text-[11px] ${/finished|left/.test(r) ? 'bg-emerald-500/15 text-emerald-400' : 'bg-amber-500/15 text-amber-400'}`}>{r}</span>)}</div>
                </div>
              </li>
            ))}
            {!attention.length && <li className="py-6 text-center text-sm text-zinc-500">Everyone is on track.</li>}
          </ul>
        </section>
      </div>

      {reporters.length > 0 && <section className="panel mt-5 p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div><h2 className="font-medium">Daily reports, last 7 days</h2><p className="text-xs text-zinc-500">Reports sent on working days and how much of the plan got done.</p></div>
          <Link to={reporters.some((r) => r.id !== me) ? '/daily?view=team' : '/daily'} className="btn border border-zinc-700 text-zinc-300 hover:bg-white/5"><NotebookPen size={15} /> {reporters.some((r) => r.id !== me) ? 'Team reports' : 'My day'}</Link>
        </div>
        <div className="space-y-3">
          {reporters.map((r) => (
            <Link key={r.id} to={r.id === me ? '/daily' : '/daily?view=team'} className="-mx-2 rounded-lg px-2 py-1 hover:bg-white/[0.04] grid grid-cols-[minmax(0,1fr)_64px_minmax(0,1fr)] sm:grid-cols-[160px_1fr_150px] items-center gap-3 text-sm">
              <span className="flex items-center gap-2 truncate"><Avatar name={memberName(r.id)} size="h-6 w-6" />{memberName(r.id)}</span>
              <div title={`${r.done} to-dos finished`}><Bar pct={(r.done / Math.max(1, ...reporters.map((x) => x.done))) * 100} tone="bg-brand-500" /></div>
              <span className="text-right text-xs tabular-nums text-zinc-400"><span className="font-semibold text-zinc-200">{r.done} done</span>, {r.sent}/{workDays.length} sent{r.blockers ? <span className="ml-1 inline-flex items-center gap-0.5 text-rose-400"><AlertTriangle size={11} />{r.blockers}</span> : null}</span>
            </Link>
          ))}
        </div>
      </section>}

      <section className="panel mt-5 p-5">
        <h2 className="mb-4 font-medium">Courses: average progress of active students</h2>
        <div className="space-y-3">
          {courseRows.map(({ c, n, pct }) => (
            <Link key={c.id} to={`/courses/${c.id}`} className="-mx-2 rounded-lg px-2 py-1 hover:bg-white/[0.04] grid grid-cols-[minmax(0,1fr)_64px_minmax(0,1fr)] sm:grid-cols-[200px_1fr_120px] items-center gap-3 text-sm">
              <span className="truncate">{c.name}{c.level && <span className="ml-1.5 text-xs text-zinc-500">{c.level}</span>}</span>
              <Bar pct={pct} tone="bg-brand-500" />
              <span className="text-right text-xs tabular-nums text-zinc-400">{pct}%, {n} student{n === 1 ? '' : 's'}</span>
            </Link>
          ))}
          {!courseRows.length && <p className="text-sm text-zinc-500">No active enrolments yet.</p>}
        </div>
      </section>
    </>
  )
}
