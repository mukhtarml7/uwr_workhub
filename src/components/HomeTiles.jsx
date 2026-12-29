// The live tiles on Home: each one is a door into a part of WorkHub, with a small picture of how it stands.
import { Link } from 'react-router-dom'
import { Avatar } from './ui'
import { useStore } from '../data/store'
import { NAV_ITEMS, canSee } from '../data/nav'
import { addDaysIso, DAY_NAMES, mondayOf, today } from '../data/dates'
import { OPEN_LEAD, TASK_STATUSES } from '../data/constants'
import { LEVELS } from '../data/courseArt'

/** Seven bars, Monday to Sunday. Empty days keep a stub so the week always reads as a week. */
function WeekBars({ counts }) {
  const top = Math.max(1, ...counts)
  const now = (new Date().getDay() + 6) % 7
  return (
    <div className="flex h-16 items-end gap-1.5" role="img" aria-label={counts.map((n, i) => `${DAY_NAMES[i]} ${n}`).join(', ')}>
      {counts.map((n, i) => (
        <div key={DAY_NAMES[i]} className="flex flex-1 flex-col items-center gap-1" title={`${DAY_NAMES[i]}: ${n}`}>
          <div className={`w-full rounded-sm ${n ? (i === now ? 'bg-brand-500' : 'bg-brand-500/40') : 'bg-zinc-800'}`} style={{ height: n ? 10 + (n / top) * 32 : 5 }} />
          <span className={`text-[10px] ${i === now ? 'font-semibold text-zinc-100' : 'text-zinc-500'}`}>{DAY_NAMES[i][0]}</span>
        </div>
      ))}
    </div>
  )
}

/** A split bar with its own legend. parts: [{ label, n, color }] */
function Split({ parts, empty }) {
  const total = parts.reduce((s, p) => s + p.n, 0)
  if (!total) return <p className="text-xs text-zinc-500">{empty}</p>
  return (
    <div>
      <div className="flex h-2 gap-0.5 overflow-hidden rounded-full">
        {parts.filter((p) => p.n).map((p) => <span key={p.label} title={`${p.label}: ${p.n}`} className="h-full min-w-1.5" style={{ flexGrow: p.n, background: p.color }} />)}
      </div>
      <ul className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-zinc-500">
        {parts.filter((p) => p.n).map((p) => <li key={p.label} className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full" style={{ background: p.color }} />{p.label} {p.n}</li>)}
      </ul>
    </div>
  )
}

const HUE = { gray: 'var(--color-border-emphasized)', sun: 'var(--color-amber-500)', green: 'var(--color-accent)', blue: 'var(--color-icon-blue)', red: 'var(--color-icon-red)' }

export default function HomeTiles() {
  const view = useStore()
  const { sessions, students, courses, tasks, leads, meetings, me, isOps } = view
  const t0 = today(), mon = mondayOf(t0)
  const live = sessions.filter((s) => s.status !== 'Cancelled')
  const week = DAY_NAMES.map((_, i) => live.filter((s) => s.date === addDaysIso(mon, i)).length)
  const active = students.filter((s) => s.status === 'Active')
  const open = tasks.filter((t) => t.status !== 'Done' && t.type !== 'Epic' && (isOps || t.assigneeId === me))
  const openLeads = leads.filter((l) => OPEN_LEAD.includes(l.status))
  const seen = courses.filter((c) => view.can('courses') || c.published !== false)
  const byLevel = LEVELS.map((l, i) => ({ label: l, n: seen.filter((c) => c.level === l).length, color: [HUE.sun, HUE.green, HUE.blue][i] }))
  const others = seen.length - byLevel.reduce((s, p) => s + p.n, 0)
  const nextMeeting = meetings.filter((m) => m.date >= t0).length

  const tiles = [
    { to: '/sessions', label: 'Sessions this week', n: week.reduce((a, b) => a + b, 0), art: <WeekBars counts={week} /> },
    { to: '/students', label: 'Active students', n: active.length, art: active.length
      ? <div className="flex items-center -space-x-2">{active.slice(0, 7).map((s) => <span key={s.id} className="rounded-full ring-2 ring-zinc-900"><Avatar name={s.name} size="h-9 w-9" /></span>)}{active.length > 7 && <span className="pl-4 text-xs text-zinc-500">and {active.length - 7} more</span>}</div>
      : <p className="text-xs text-zinc-500">Add your first student to start booking.</p> },
    { to: '/sales', label: 'Open enquiries', n: openLeads.length, art: <Split empty="No open enquiries right now." parts={[
      { label: 'New', n: openLeads.filter((l) => l.status === 'New').length, color: HUE.red },
      { label: 'In talks', n: openLeads.filter((l) => ['Contacted', 'Follow-up'].includes(l.status)).length, color: HUE.blue },
      { label: 'Trial', n: openLeads.filter((l) => l.status.startsWith('Trial')).length, color: HUE.sun },
      { label: 'Unpaid', n: openLeads.filter((l) => l.status === 'Enrolled - unpaid').length, color: HUE.gray }]} /> },
    { to: '/courses', label: 'Courses', n: seen.length, art: <Split empty="No courses yet." parts={[...byLevel, { label: 'Other', n: others, color: HUE.gray }]} /> },
    { to: '/issues', label: isOps ? 'Open issues' : 'My open issues', n: open.length, art: <Split empty="All clear." parts={TASK_STATUSES.slice(0, 3).map((s, i) => ({ label: s, n: open.filter((t) => t.status === s).length, color: [HUE.gray, HUE.blue, HUE.sun][i] }))} /> },
    { to: '/meetings', label: 'Meetings coming up', n: nextMeeting, art: <p className="text-xs text-zinc-500">Minutes become this week’s to-dos.</p> },
  ].filter((t) => canSee(NAV_ITEMS.find((n) => n.to === t.to), view.myself)).slice(0, 4)

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {tiles.map((t) => (
        <Link key={t.to} to={t.to} className="panel lift flex flex-col justify-between gap-4 p-4">
          <span><span className="block text-sm text-zinc-500">{t.label}</span><span className="figure block text-2xl text-zinc-100">{t.n}</span></span>
          {t.art}
        </Link>
      ))}
    </div>
  )
}
