import { Link } from 'react-router-dom'
import BlurText from '../components/reactbits/BlurText'
import { openCreate } from '../components/CreateIssue'
import { AlertTriangle, CheckCircle2, FolderKanban, GraduationCap, FileText, CalendarCheck, Circle, Sparkles, Plus, Search, Users, NotebookPen } from 'lucide-react'
import CountUp from '../components/reactbits/CountUp'
import { useStore } from '../data/store'
import { daysFromToday, dueLabel, fmtDate, today, mondayOf } from '../data/dates'
import { Avatar, Badge, EmptyState } from '../components/ui'
import { CONTENT_STAGES } from '../data/constants'
import { useOpenIssue } from '../components/issues'
import { useMyMeetingActions } from './Meetings'
import { NAV_ITEMS, canSee } from '../data/nav'

const openTasks0 = (tasks) => tasks.filter((t) => t.status !== 'Done' && t.type !== 'Epic')

function Stat({ label, value, caption, i = 0 }) {
  return (
    <div className="anim-item" style={{ animationDelay: `${i * 40}ms` }}>
      <div className="panel lift h-full p-5">
        <p className="text-[13px] text-zinc-500">{label}</p>
        <CountUp to={value} duration={0.9} className="num mt-2 block text-[28px] font-medium text-zinc-100" />
        {caption && <p className="mt-1 text-xs text-zinc-500">{caption}</p>}
      </div>
    </div>
  )
}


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
  const { me, tasks, sessions, students, trainings, issueKey } = useStore()
  const meetingActions = useMyMeetingActions()
  const openIssue = useOpenIssue()
  const t0 = today(), mon = mondayOf(t0)
  const studentName = (id) => students.find((x) => x.id === id)?.name ?? 'Student'
  const items = [
    ...sessions.filter((s) => s.trainerId === me && s.date === t0 && s.status !== 'Cancelled')
      .map((s) => ({ id: s.id, time: s.start, title: `Session, ${studentName(s.studentId)}`, meta: s.location, done: s.status === 'Completed', to: `/students/${s.studentId}` })),
    ...trainings.filter((t) => t.trainerId === me && t.date === t0 && t.status !== 'Cancelled')
      .map((t) => ({ id: t.id, time: t.time, title: t.title, meta: t.location, done: t.status === 'Delivered', to: '/training' })),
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
          <h2 className="text-sm font-semibold tracking-tight text-zinc-200">Your day</h2>
          <p className="mt-0.5 text-xs text-zinc-500">{week.length ? `${weekDone} of ${week.length} of this week's issues done` : 'No issues due this week yet'}</p>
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

function Hero({ firstName, stats }) {
  const view = useStore()
  const open = (to) => canSee(NAV_ITEMS.find((n) => n.to === to) || {}, view)
  const date = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })
  return (
    <section className="board theme-dark anim-item mb-6 rounded-lg">
      <div className="flex flex-col gap-6 p-6 sm:p-8 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className="mb-2 text-sm text-board-muted">{date}</p>
          <BlurText key={firstName} text={`${greeting()}, ${firstName}`} delay={70} animateBy="words" direction="top" className="text-3xl font-semibold tracking-tight sm:text-4xl" />
          <p className="mt-2 max-w-xl text-sm text-board-muted">What needs you today across Operations, Technical and Growth.</p>
          <div className="mt-6 flex flex-wrap gap-2">
            <button onClick={() => openCreate()} className="board-btn board-btn-primary"><Plus size={15} /> New issue</button>
            <Link to="/daily" className="board-btn"><NotebookPen size={15} /> Daily report</Link>
            {open('/sessions') && <Link to="/sessions" className="board-btn"><CalendarCheck size={15} /> Sessions</Link>}
            {open('/students') && <Link to="/students" className="board-btn"><Users size={15} /> Students</Link>}
            {!open('/students') && <Link to="/courses" className="board-btn"><FileText size={15} /> Course library</Link>}
            <button onClick={() => window.dispatchEvent(new Event('wh:palette'))} className="board-btn"><Search size={15} /> Search</button>
          </div>
        </div>
        <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-md bg-white/10">
          {stats.map((s) => (
            <div key={s.l} className="min-w-28 bg-board px-5 py-4">
              <dd className={`board-figure text-3xl font-medium ${s.warn ? 'text-brand-500' : ''}`}><CountUp to={s.n} duration={1} /></dd>
              <dt className="mt-1 text-xs text-board-muted">{s.l}</dt>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}

export default function Dashboard() {
  const view = useStore()
  const { projects, tasks, trainings, content, members, memberName, me, isOps } = view
  // Sales and Marketing people see their own work, not the training pipeline (Mukhtar, Dec 15).
  const delivery = canSee({ delivery: true }, view)
  const openIssue = useOpenIssue()
  const firstName = me ? memberName(me).split(' ')[0] : 'team'
  const dueToday = openTasks0(tasks).filter((t) => daysFromToday(t.due) === 0).length

  const openTasks = tasks.filter((t) => t.status !== 'Done' && t.type !== 'Epic')
  const overdue = openTasks.filter((t) => daysFromToday(t.due) < 0)
  const dueSoon = openTasks
    .filter((t) => { const d = daysFromToday(t.due); return d !== null && d <= 7 })
    .sort((a, b) => a.due.localeCompare(b.due))
  const upcomingTraining = trainings
    .filter((t) => daysFromToday(t.date) >= 0 && t.status !== 'Cancelled')
    .sort((a, b) => a.date.localeCompare(b.date))
  const inReview = content.filter((c) => c.stage === 'Review')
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
      <Hero firstName={firstName} stats={[
        { n: dueToday, l: 'Due today' },
        { n: overdue.length, l: 'Overdue', warn: overdue.length > 0 },
        { n: inReview.length, l: 'In review' },
      ]} />

      <div className={`grid grid-cols-2 gap-4 ${delivery ? 'lg:grid-cols-5' : 'lg:grid-cols-3'}`}>
        <Stat i={0} label="Active projects" value={projects.filter((p) => p.status === 'Active').length} icon={FolderKanban} tone="text-brand-400" caption={`${projects.length} in total`} />
        <Stat i={1} label="Open issues" value={openTasks.length} icon={CheckCircle2} tone="text-emerald-400" caption={dueToday ? `${dueToday} due today` : 'Nothing due today'} />
        <Stat i={2} label="Overdue" value={overdue.length} icon={AlertTriangle} tone="text-rose-400" caption={overdue.length ? 'Needs attention' : 'All on track'} />
        {delivery && <Stat i={3} label="Upcoming sessions" value={upcomingTraining.length} icon={GraduationCap} tone="text-violet-400" caption={upcomingTraining[0] ? `Next ${fmtDate(upcomingTraining[0].date)}` : 'None scheduled'} />}
        {delivery && <Stat i={4} label="Content in review" value={inReview.length} icon={FileText} tone="text-amber-400" caption={`${content.length} items in pipeline`} />}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
        <section className="anim-item panel p-5">
          <h2 className="mb-4 text-sm font-semibold tracking-tight text-zinc-200">Due in the next 7 days</h2>
          {dueSoon.length === 0 ? <EmptyState text="Nothing due this week." /> : (
            <ul>
              {dueSoon.map((t) => {
                const due = dueLabel(t.due)
                return (
                  <li key={t.id} onClick={() => openIssue(t.id)} className="-mx-2 flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2.5 transition hover:bg-white/[0.03]">
                    <Avatar name={memberName(t.assigneeId)} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm">{t.title}</p>
                      <p className="text-xs text-zinc-500">{projectName(t.projectId)}</p>
                    </div>
                    <Badge value={t.priority} kind="priority" />
                    <span className={`w-24 text-right text-xs ${due.tone}`}>{due.text}</span>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        {isOps && <section className="anim-item panel p-5">
          <h2 className="mb-4 text-sm font-semibold tracking-tight text-zinc-200">Team workload</h2>
          <div className="space-y-3">
            {load.map((m) => {
              const total = m.tasks + m.sessions + m.content
              return (
                <div key={m.id} className="flex items-center gap-3">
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
                </div>
              )
            })}
          </div>
          <div className="mt-4 flex gap-4 text-[11px] text-zinc-500">
            <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-brand-500" />Tasks</span>
            <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-violet-500" />Training</span>
            <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-amber-500" />Content</span>
          </div>
        </section>}

        </div>
        <div className="space-y-6">
          <YourDay />
        {delivery && <section className="anim-item panel p-5">
          <h2 className="mb-4 text-sm font-semibold tracking-tight text-zinc-200">Upcoming training</h2>
          {upcomingTraining.length === 0 ? <EmptyState text="No sessions scheduled." /> : (
            <ul className="space-y-3">
              {upcomingTraining.slice(0, 5).map((s) => (
                <li key={s.id} className="rounded-lg border border-white/[0.05] bg-white/[0.02] p-3 transition hover:border-white/10">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium">{s.title}</p>
                    <Badge value={s.status} />
                  </div>
                  <p className="mt-1 text-xs text-zinc-500">{fmtDate(s.date)}, {s.time}, {s.location}, {memberName(s.trainerId)}</p>
                </li>
              ))}
            </ul>
          )}
        </section>}

        {delivery && <section className="anim-item panel p-5">
          <h2 className="mb-4 text-sm font-semibold tracking-tight text-zinc-200">Content pipeline</h2>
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
