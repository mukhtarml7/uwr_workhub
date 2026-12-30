import { useState } from 'react'
import { Link } from 'react-router-dom'
import BlurText from '../components/reactbits/BlurText'
import { openCreate } from '../components/CreateIssue'
import { CheckCircle2, FileText, CalendarCheck, Circle, Sparkles, Plus, Search, Users, NotebookPen, BellRing } from 'lucide-react'
import Circuit, { circuitHost } from '../components/Circuit'
import Robot from '../components/Robot'
import OpsToday from '../components/OpsToday'
import HomeTiles from '../components/HomeTiles'
import CountUp from '../components/reactbits/CountUp'
import { useStore } from '../data/store'
import { daysFromToday, dueLabel, fmtDate, today, mondayOf } from '../data/dates'
import { Avatar, Badge, EmptyState } from '../components/ui'
import { CONTENT_STAGES } from '../data/constants'
import { useOpenIssue } from '../components/issues'
import { useMyMeetingActions } from './Meetings'
import { NAV_ITEMS, canSee } from '../data/nav'
import { meetsOn } from '../data/schools'
import { reportLate, takes } from '../data/training'
import { SessionFeedback } from '../components/SessionDialogs'
import { TrialReport } from '../components/TrialDialogs'

const openTasks0 = (tasks) => tasks.filter((t) => t.status !== 'Done' && t.type !== 'Epic')

function Ring({ done, total }) {
  const pct = total ? done / total : 0
  const r = 26, c = 2 * Math.PI * r
  return (
    <div className="relative h-16 w-16 shrink-0">
      <svg aria-hidden="true" viewBox="0 0 64 64" className="h-16 w-16 -rotate-90">
        <circle cx="32" cy="32" r={r} fill="none" strokeWidth="6" className="stroke-zinc-800" />
        <circle cx="32" cy="32" r={r} fill="none" strokeWidth="6" strokeLinecap="round" className="stroke-brand-500 transition-[stroke-dashoffset] duration-1000"
          strokeDasharray={c} strokeDashoffset={c * (1 - pct)} />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-[13px] font-semibold tabular-nums text-zinc-100">{Math.round(pct * 100)}%</span>
    </div>
  )
}

/** Today for me: my sessions, workshops and issues due, plus how my week is going. */
function YourDay() {
  const { me, tasks, sessions, trials, practices, competitions, students, trainings, schoolGroups, schoolLogs, issueKey } = useStore()
  const meetingActions = useMyMeetingActions()
  const openIssue = useOpenIssue()
  const t0 = today(), mon = mondayOf(t0)
  const studentName = (id) => students.find((x) => x.id === id)?.name ?? 'Student'
  const items = [
    ...sessions.filter((s) => takes(s, me) && s.date === t0 && s.status !== 'Cancelled')
      .map((s) => ({ id: s.id, time: s.start, title: `Session, ${studentName(s.studentId)}`, meta: s.location, done: s.status === 'Completed', to: `/sessions?open=${s.id}` })),
    ...trials.filter((t) => t.trainerId === me && t.date === t0 && t.status !== 'Cancelled')
      .map((t) => ({ id: t.id, time: t.start, title: `Trial, ${t.childName}`, meta: t.location, done: t.status === 'Done', to: `/sessions?open=${t.id}` })),
    ...practices.filter((p) => takes(p, me) && p.date === t0 && p.status !== 'Cancelled')
      .map((p) => ({ id: p.id, time: p.start, title: `Training, ${competitions.find((c) => c.id === p.competitionId)?.name ?? 'competition'}`, meta: p.location, done: p.status === 'Done', to: `/sessions?practice=${p.id}` })),
    ...schoolGroups.filter((g) => g.trainerIds.includes(me) && meetsOn(g, t0))
      .map((g) => ({ id: g.id, time: g.start, title: `${g.name}, ${g.school}`, meta: 'After-school', done: schoolLogs.some((l) => l.groupId === g.id && l.date === t0), to: `/schools/${g.id}` })),
    ...trainings.filter((t) => t.trainerId === me && t.date === t0 && t.status !== 'Cancelled')
      .map((t) => ({ id: t.id, time: t.time, title: t.title, meta: t.location, done: t.status === 'Delivered', to: `/workshops?open=${t.id}` })),
    ...tasks.filter((t) => t.assigneeId === me && t.due === t0 && t.type !== 'Epic')
      .map((t) => ({ id: t.id, time: '', title: t.title, meta: `${issueKey(t)} due today`, done: t.status === 'Done', issue: t.id })),
    ...meetingActions.map((a) => ({ id: a.id, time: '', title: a.action, meta: `${a.due ? (a.due < t0 ? `Was due ${fmtDate(a.due)}` : a.due === t0 ? 'Due today' : `Due ${fmtDate(a.due)}`) : 'This week'}${a.meeting ? `, from ${a.meeting.title}` : ''}`, done: false, action: true, to: a.meetingId ? `/meetings/${a.meetingId}` : '/meetings' })),
  ].sort((a, b) => (a.time || '99').localeCompare(b.time || '99'))
  const week = tasks.filter((t) => t.assigneeId === me && t.type !== 'Epic' && ((t.due >= mon && t.due <= t0) || (t.status === 'Done' && (t.updatedAt || '').slice(0, 10) >= mon)))
  const weekDone = week.filter((t) => t.status === 'Done').length
  return (
    <section className="anim-item panel p-5">
      <div className="mb-4 flex items-center gap-4">
        <Ring done={weekDone} total={week.length} />
        <div>
          <h2 className="font-display text-base font-bold tracking-tight text-zinc-100">Your day</h2>
          <p className="mt-0.5 text-xs text-zinc-500">{week.length ? `${weekDone} of ${week.length} of this week's tasks done` : 'No tasks due this week yet'}</p>
        </div>
      </div>
      {items.length === 0 ? (
        <p className="flex items-center gap-2 rounded-lg bg-white/[0.03] px-3 py-3 text-sm text-zinc-500"><Sparkles size={15} className="text-amber-400" /> Nothing scheduled for you today.</p>
      ) : (
        <ol className="relative space-y-1 before:absolute before:bottom-2 before:left-[52px] before:top-2 before:w-px before:bg-zinc-700/70">
          {items.map((it) => {
            const body = (<>
              <span className="w-10 shrink-0 pt-0.5 text-right text-xs tabular-nums text-zinc-500">{it.time || '—'}</span>
              <span className="relative z-10 mt-0.5 bg-zinc-900">{it.done ? <CheckCircle2 size={15} className="text-emerald-400" /> : it.issue || it.action ? <Circle size={15} className="text-zinc-500" /> : <CalendarCheck size={15} className="text-sky-400" />}</span>
              <span className="min-w-0 flex-1">
                <span className={`block truncate text-sm ${it.done ? 'text-zinc-500 line-through' : 'text-zinc-200'}`}>{it.title}</span>
                {it.meta && <span className="block truncate text-xs text-zinc-500">{it.meta}</span>}
              </span>
            </>)
            const cls = '-mx-2 flex w-[calc(100%+1rem)] items-start gap-3 rounded-lg px-2 py-1.5 text-left transition hover:bg-white/[0.04]'
            return <li key={it.id}>{it.issue ? <button className={cls} onClick={() => openIssue(it.issue)}>{body}</button> : <Link className={cls} to={it.to}>{body}</Link>}</li>
          })}
        </ol>
      )}
    </section>
  )
}

const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening' }

function Hero({ firstName, stats, calm }) {
  const view = useStore()
  const open = (to) => canSee(NAV_ITEMS.find((n) => n.to === to) || {}, view.myself)
  const date = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })
  return (
    <section {...circuitHost} className="board circuit-host theme-dark anim-item relative mb-5 overflow-hidden rounded-xl">
      <Circuit className="opacity-90" />
      <div className="relative flex items-center justify-between gap-8 px-6 pb-7 pt-7 sm:px-9 sm:pt-9">
        <div className="min-w-0">
          <p className="mb-2 text-sm text-board-muted">{date}</p>
          <h1 className="sr-only">Home, {greeting().toLowerCase()} {firstName}</h1>
          <div aria-hidden="true"><BlurText key={firstName} text={`${greeting()}, ${firstName}`} delay={70} animateBy="words" direction="top" className="font-display text-4xl font-bold tracking-tight sm:text-5xl" /></div>
          <div className="mt-6 flex flex-wrap gap-2">
            {view.can('classes')
              ? <Link to="/sessions" className="board-btn board-btn-primary"><CalendarCheck size={15} /> Book a session</Link>
              : <button onClick={() => openCreate()} className="board-btn board-btn-primary"><Plus size={15} /> New task</button>}
            <Link to="/daily" className="board-btn"><NotebookPen size={15} /> My day</Link>
            {open('/students') ? <Link to="/students" className="board-btn"><Users size={15} /> Students</Link> : open('/courses') && <Link to="/courses" className="board-btn"><FileText size={15} /> Courses</Link>}
            <button onClick={() => window.dispatchEvent(new Event('wh:palette'))} className="board-btn"><Search size={15} /> Search</button>
          </div>
        </div>
        <Robot size={168} happy={calm} className="hidden md:block" />
      </div>
      <nav aria-label="Today in numbers" className="relative grid grid-cols-2 border-t border-board-line bg-board-2/85 sm:grid-cols-4">
        {stats.map((s) => (
          <Link key={s.l} to={s.to} className="group flex items-baseline gap-3 px-6 py-4 transition-colors hover:bg-board-tint sm:px-9">
            <span className={`board-figure text-3xl ${s.warn ? 'text-sun' : ''}`}><CountUp to={s.n} duration={0.8} /></span>
            <span className="text-sm text-board-muted group-hover:text-board-type">{s.l}</span>
          </Link>
        ))}
      </nav>
    </section>
  )
}

/** Classes that ended without a report: the trainer's own, and for the training head everyone's. Stays until they are filled in. */
function MissingReports() {
  const { me, sessions, trials, students, automations, memberName, can } = useStore()
  const [open, setOpen] = useState(null)
  // The training head is whoever the "alert the training head" rule names on the Automations page.
  const head = can('classes') && automations.some((r) => r.preset === 'feedback_head' && r.enabled && r.params?.who?.some((w) => w === me || w === 'managers'))
  const late = [...sessions, ...trials].filter((s) => (head || s.trainerId === me) && reportLate(s)).sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start))
  if (!late.length && !open) return null
  return (
    <section aria-labelledby="late-reports" className="mb-5 rounded-lg bg-sun px-5 py-4 text-on-sun">
      <h2 id="late-reports" className="flex items-center gap-2 font-display text-lg font-bold tracking-tight text-inherit"><BellRing size={18} aria-hidden="true" /> {late.length} class {late.length === 1 ? 'report is' : 'reports are'} missing</h2>
      <ul className="mt-2 divide-y divide-on-sun/20">
        {late.slice(0, 5).map((s) => {
          const student = s.childName ? `${s.childName} (trial)` : students.find((x) => x.id === s.studentId)?.name ?? 'Student'
          return (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2 text-sm">
              <span className="min-w-0"><strong className="font-semibold">{student}</strong>, {fmtDate(s.date)} at {s.start}{s.trainerId !== me && `, with ${memberName(s.trainerId)}`}</span>
              <button className="min-h-6 rounded font-semibold underline underline-offset-4" aria-label={`Fill in the report for ${student}, ${fmtDate(s.date)}`} onClick={() => setOpen(s)}>Fill in the report</button>
            </li>
          )
        })}
      </ul>
      {late.length > 5 && <Link to="/sessions" className="mt-1 inline-block text-sm font-semibold underline underline-offset-4">See all {late.length} on Sessions</Link>}
      {open && (open.childName ? <TrialReport trial={open} onClose={() => setOpen(null)} /> : <SessionFeedback session={open} onClose={() => setOpen(null)} />)}
    </section>
  )
}

export default function Dashboard() {
  const view = useStore()
  const { projects, tasks, trainings, content, sessions, members, memberName, me, isOps } = view
  // Sales and Marketing people see their own work, not the training pipeline (Mukhtar, Dec 15).
  const delivery = canSee({ delivery: true }, view.myself)
  const openIssue = useOpenIssue()
  const firstName = me ? memberName(me).split(' ')[0] : 'team'
  const dueToday = openTasks0(tasks).filter((t) => daysFromToday(t.due) === 0).length

  const sessionsToday = sessions.filter((x) => x.date === today() && x.status !== 'Cancelled').length
  const actionsLeft = useMyMeetingActions().length

  const openTasks = tasks.filter((t) => t.status !== 'Done' && t.type !== 'Epic')
  const overdue = openTasks.filter((t) => daysFromToday(t.due) < 0)
  const dueSoon = openTasks
    .filter((t) => { const d = daysFromToday(t.due); return d !== null && d <= 7 })
    .sort((a, b) => a.due.localeCompare(b.due))
  const upcomingTraining = trainings
    .filter((t) => daysFromToday(t.date) >= 0 && t.status !== 'Cancelled')
    .sort((a, b) => a.date.localeCompare(b.date))
  const projectName = (id) => projects.find((p) => p.id === id)?.name ?? ''

  const load = members.map((m) => ({
    ...m,
    tasks: openTasks.filter((t) => t.assigneeId === m.id).length,
    sessions: upcomingTraining.filter((t) => t.trainerId === m.id).length,
    content: content.filter((c) => c.ownerId === m.id && c.stage !== 'Published').length,
  }))
  const maxLoad = Math.max(1, ...load.map((l) => l.tasks + l.sessions + l.content))

  return (
    <>
      <Hero firstName={firstName} calm={overdue.length === 0} stats={[
        { n: sessionsToday, l: sessionsToday === 1 ? 'session today' : 'sessions today', to: canSee(NAV_ITEMS.find((n) => n.to === '/sessions'), view.myself) ? '/sessions' : '/calendar' },
        { n: dueToday, l: 'due today', to: '/issues' },
        { n: overdue.length, l: 'overdue', warn: overdue.length > 0, to: '/issues' },
        { n: actionsLeft, l: actionsLeft === 1 ? 'meeting to-do' : 'meeting to-dos', to: '/meetings' },
      ]} />
      <MissingReports />
      <OpsToday />

      <HomeTiles />

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
        <section className="anim-item panel p-5">
          <h2 className="mb-4 font-display text-base font-bold tracking-tight text-zinc-100">Due in the next 7 days</h2>
          {dueSoon.length === 0 ? <EmptyState text="Nothing due this week." /> : (
            <ul>
              {dueSoon.map((t) => {
                const due = dueLabel(t.due)
                return (
                  <li key={t.id}><button type="button" onClick={() => openIssue(t.id)} className="-mx-2 flex w-[calc(100%+1rem)] cursor-pointer text-left items-center gap-3 rounded-lg px-2 py-2.5 transition hover:bg-white/[0.03]">
                    <Avatar name={memberName(t.assigneeId)} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm">{t.title}</p>
                      <p className="text-xs text-zinc-500">{projectName(t.projectId)}</p>
                    </div>
                    <Badge value={t.priority} kind="priority" />
                    <span className={`w-24 text-right text-xs ${due.tone}`}>{due.text}</span>
                  </button></li>
                )
              })}
            </ul>
          )}
        </section>

        {isOps && <section className="anim-item panel p-5">
          <h2 className="mb-4 font-display text-base font-bold tracking-tight text-zinc-100">Team workload</h2>
          <div className="space-y-1">
            {load.map((m) => {
              const total = m.tasks + m.sessions + m.content
              return (
                <Link key={m.id} to={`/issues?who=${m.id}`} className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-1 hover:bg-white/[0.04]">
                  <Avatar name={m.name} />
                  <div className="w-36 shrink-0">
                    <p className="truncate text-sm">{m.name}</p>
                    <p className="text-[11px] text-zinc-500">{m.team}</p>
                  </div>
                  <div className="flex h-1.5 flex-1 gap-px overflow-hidden rounded-full bg-white/[0.05]">
                    <div className="bg-brand-500" style={{ width: `${(m.tasks / maxLoad) * 100}%` }} title={`${m.tasks} tasks`} />
                    <div className="bg-violet-500" style={{ width: `${(m.sessions / maxLoad) * 100}%` }} title={`${m.sessions} sessions`} />
                    <div className="bg-amber-500" style={{ width: `${(m.content / maxLoad) * 100}%` }} title={`${m.content} content items`} />
                  </div>
                  <span className="w-6 text-right text-xs text-zinc-400">{total}</span>
                </Link>
              )
            })}
          </div>
          <div className="mt-4 flex gap-4 text-[11px] text-zinc-500">
            <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-brand-500" />Tasks</span>
            <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-violet-500" />Workshops</span>
            <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-amber-500" />Content</span>
          </div>
        </section>}

        </div>
        <div className="space-y-6">
          <YourDay />
        {upcomingTraining.length > 0 && <section className="anim-item panel p-5">
          <h2 className="mb-4 font-display text-base font-bold tracking-tight text-zinc-100">Upcoming workshops</h2>
          {(
            <ul className="space-y-3">
              {upcomingTraining.slice(0, 5).map((s) => (
                <li key={s.id}><Link to={`/workshops?open=${s.id}`} className="block rounded-lg border border-zinc-700 bg-white/[0.02] p-3 transition-colors hover:border-brand-500">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium">{s.title}</p>
                    <Badge value={s.status} />
                  </div>
                  <p className="mt-1 text-xs text-zinc-500">{fmtDate(s.date)}, {s.time}, {s.location}, {memberName(s.trainerId)}</p>
                </Link></li>
              ))}
            </ul>
          )}
        </section>}

        {delivery && view.sees('content') && content.length > 0 && <section className="anim-item panel p-5">
          <h2 className="mb-4 font-display text-base font-bold tracking-tight text-zinc-100">Content pipeline</h2>
          <div className="space-y-2">
            {CONTENT_STAGES.map((stage) => {
              const n = content.filter((c) => c.stage === stage).length
              return (
                <Link to="/content" key={stage} className="flex items-center justify-between rounded-lg px-2 py-1.5 hover:bg-white/5">
                  <Badge value={stage} />
                  <span className="text-sm text-zinc-300">{n}</span>
                </Link>
              )
            })}
          </div>
        </section>}
        </div>
      </div>
    </>
  )
}
