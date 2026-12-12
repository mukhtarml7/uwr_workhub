import { Link } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, FolderKanban, GraduationCap, FileText } from 'lucide-react'
import SpotlightCard from '../components/reactbits/SpotlightCard'
import CountUp from '../components/reactbits/CountUp'
import { useStore } from '../data/store'
import { daysFromToday, dueLabel, fmtDate } from '../data/dates'
import { Avatar, Badge, PageHeader, EmptyState } from '../components/ui'
import { CONTENT_STAGES } from '../data/constants'

function Stat({ label, value, icon: Icon, tone }) {
  return (
    <SpotlightCard className="!p-5 !rounded-2xl" spotlightColor="#2f8cff" intensity={0.25}>
      <div className="flex items-start justify-between">
        <p className="text-sm text-zinc-400">{label}</p>
        <Icon size={18} className={tone} />
      </div>
      <CountUp to={value} duration={1.2} className="mt-3 block text-3xl font-semibold" />
    </SpotlightCard>
  )
}

export default function Dashboard() {
  const { projects, tasks, trainings, content, members, memberName } = useStore()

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
      <PageHeader title="Good to see you, team" subtitle="What needs attention across Operations and Technical." />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Stat label="Active projects" value={projects.filter((p) => p.status === 'Active').length} icon={FolderKanban} tone="text-brand-400" />
        <Stat label="Open tasks" value={openTasks.length} icon={CheckCircle2} tone="text-emerald-400" />
        <Stat label="Overdue" value={overdue.length} icon={AlertTriangle} tone="text-rose-400" />
        <Stat label="Upcoming sessions" value={upcomingTraining.length} icon={GraduationCap} tone="text-violet-400" />
        <Stat label="Content in review" value={inReview.length} icon={FileText} tone="text-amber-400" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <section className="panel p-5 lg:col-span-2">
          <h2 className="mb-4 font-semibold">Due in the next 7 days</h2>
          {dueSoon.length === 0 ? <EmptyState text="Nothing due this week." /> : (
            <ul className="divide-y divide-white/5">
              {dueSoon.map((t) => {
                const due = dueLabel(t.due)
                return (
                  <li key={t.id} className="flex items-center gap-3 py-2.5">
                    <Avatar name={memberName(t.assigneeId)} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm">{t.title}</p>
                      <Link to={`/projects/${t.projectId}`} className="text-xs text-zinc-500 hover:text-brand-400">{projectName(t.projectId)}</Link>
                    </div>
                    <Badge value={t.priority} kind="priority" />
                    <span className={`w-24 text-right text-xs ${due.tone}`}>{due.text}</span>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <section className="panel p-5">
          <h2 className="mb-4 font-semibold">Upcoming training</h2>
          {upcomingTraining.length === 0 ? <EmptyState text="No sessions scheduled." /> : (
            <ul className="space-y-3">
              {upcomingTraining.slice(0, 5).map((s) => (
                <li key={s.id} className="rounded-xl bg-white/[0.03] p-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium">{s.title}</p>
                    <Badge value={s.status} />
                  </div>
                  <p className="mt-1 text-xs text-zinc-500">{fmtDate(s.date)} · {s.time} · {s.location} · {memberName(s.trainerId)}</p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel p-5 lg:col-span-2">
          <h2 className="mb-4 font-semibold">Team workload</h2>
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
                  <div className="flex h-2.5 flex-1 overflow-hidden rounded-full bg-white/5">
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
        </section>

        <section className="panel p-5">
          <h2 className="mb-4 font-semibold">Content pipeline</h2>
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
        </section>
      </div>
    </>
  )
}
