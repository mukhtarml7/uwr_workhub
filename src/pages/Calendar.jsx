import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useStore } from '../data/store'
import { takes } from '../data/training'
import { PageHeader } from '../components/ui'
import { addDaysIso, today } from '../data/dates'
import { leaveHalf } from '../data/leave'
import CalendarSubscribe from '../components/CalendarSubscribe'

const KIND_STYLE = {
  task: 'bg-brand-500/15 text-brand-400',
  training: 'bg-violet-500/15 text-violet-300',
  content: 'bg-amber-500/15 text-amber-300',
  project: 'bg-emerald-500/15 text-emerald-300',
  session: 'bg-sky-500/15 text-sky-300',
  trial: 'bg-sun text-on-sun',
  competition: 'bg-board text-snow',
  leave: 'bg-zinc-800 text-zinc-300',
}

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const DOT = { task: 'bg-brand-500', training: 'bg-violet-400', content: 'bg-amber-400', project: 'bg-emerald-400', session: 'bg-sky-400', trial: 'bg-sun', competition: 'bg-brick', leave: 'bg-zinc-500' }
const dayName = (key) => new Date(`${key}T00:00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })

/** On a phone: the month with dots, and under it the chosen day and the next days that have something on. */
function PhoneMonth({ days, events, month }) {
  const [picked, setPicked] = useState(today())
  const inMonth = days.filter((d) => d.getMonth() === month).map(iso)
  const day = inMonth.includes(picked) ? picked : inMonth.includes(today()) ? today() : inMonth[0]
  const on = (key) => events.filter((e) => e.date === key)
  const next = days.map(iso).filter((key) => key > day && on(key).length).slice(0, 5)
  return (
    <div className="space-y-5 sm:hidden">
      <div className="panel p-2">
        <div aria-hidden="true" className="grid grid-cols-7 text-center text-xs text-zinc-500">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <span key={d} className="py-1.5">{d}</span>)}</div>
        <div className="grid grid-cols-7">
          {days.map((d) => {
            const key = iso(d), list = on(key)
            if (d.getMonth() !== month) return <span key={key} />
            return (
              <button key={key} type="button" aria-pressed={key === day} aria-label={`${dayName(key)}, ${list.length || 'nothing'} on`} onClick={() => setPicked(key)} className="flex h-12 flex-col items-center gap-0.5 pt-1">
                <span className={`flex h-8 w-8 items-center justify-center rounded-full text-sm tabular-nums ${key === day ? 'bg-sun font-semibold text-on-sun' : key === today() ? 'bg-brand-500 font-semibold text-on-brand' : 'text-zinc-200'}`}>{d.getDate()}</span>
                <span className="flex h-1.5 gap-0.5">{list.slice(0, 3).map((e, i) => <span key={i} className={`h-1.5 w-1.5 rounded-full ${DOT[e.kind]}`} />)}</span>
              </button>
            )
          })}
        </div>
      </div>
      {[day, ...next].map((key) => (
        <section key={key}>
          <h2 className="mb-2 font-display text-base font-bold tracking-tight">{dayName(key)}{key === today() && <span className="ml-2 font-sans text-sm font-normal text-zinc-500">Today</span>}</h2>
          {on(key).length ? <ul className="panel divide-y divide-zinc-700/70 overflow-hidden">{on(key).map((e, i) => (
            <li key={i}><Link to={e.to} className="flex min-h-12 items-center gap-3 px-4 py-2.5 text-sm text-zinc-200"><span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full ${DOT[e.kind]}`} />{e.label}</Link></li>
          ))}</ul> : <p className="text-sm text-zinc-500">Nothing on.</p>}
        </section>
      ))}
    </div>
  )
}

export default function CalendarPage() {
  const { tasks, trainings, content, projects, competitions, sessions, trials, practices, students, leave, memberName, sees, me } = useStore()
  const [wide, setWide] = useState('')
  const student = (id) => students.find((s) => s.id === id)?.name ?? 'Student'
  const [cursor, setCursor] = useState(() => { const d = new Date(); d.setDate(1); return d })

  const events = [
    ...competitions.flatMap((c) => [[c.eventDate, c.name], [c.registerBy, `Register by today: ${c.name}`]].filter(([d]) => d).map(([date, label]) => ({ date, label, kind: 'competition', to: `/competitions/${c.id}` }))),
    ...[...sessions, ...trials].filter((x) => x.date && !['Cancelled', 'Requested'].includes(x.status) && (sees('classes') || takes(x, me))).sort((a, b) => a.start.localeCompare(b.start))
      .map((x) => ({ date: x.date, label: `${x.start} ${x.childName ? `Trial: ${x.childName}` : student(x.studentId)}`, kind: x.childName ? 'trial' : 'session', to: `/sessions?open=${x.id}` })),
    ...practices.filter((p) => p.status !== 'Cancelled' && (sees('classes') || takes(p, me))).map((p) => ({ date: p.date, label: `${p.start} Training: ${competitions.find((c) => c.id === p.competitionId)?.name ?? 'competition'}`, kind: 'competition', to: `/sessions?practice=${p.id}` })),
    ...leave.flatMap((l) => { const out = []; for (let d = l.start; d <= l.end; d = addDaysIso(d, 1)) out.push({ date: d, label: `${l.memberId === me ? 'You are' : memberName(l.memberId)} on leave ${leaveHalf(l)}`.trim(), kind: 'leave', to: `/availability?show=${l.id}` }); return out }),
    ...tasks.filter((t) => t.status !== 'Done').map((t) => ({ date: t.due, label: t.title, kind: 'task', to: `/issues?issue=${t.id}` })),
    ...trainings.filter((t) => t.status !== 'Cancelled').map((t) => ({ date: t.date, label: `${t.time} ${t.title}`, kind: 'training', to: `/workshops?open=${t.id}` })),
    ...content.filter((c) => c.stage !== 'Published').map((c) => ({ date: c.due, label: c.title, kind: 'content', to: `/content?view=pipeline&open=${c.id}` })),
    ...projects.map((p) => ({ date: p.due, label: `Due: ${p.name}`, kind: 'project', to: `/projects/${p.id}` })),
  ]

  const first = new Date(cursor)
  const start = new Date(first)
  start.setDate(1 - ((first.getDay() + 6) % 7)) // weeks start Monday
  const days = Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d })
  const shift = (n) => setCursor((c) => new Date(c.getFullYear(), c.getMonth() + n, 1))
  const todayIso = today()

  return (
    <>
      <PageHeader
        title="Calendar"
        subtitle="Classes, trials, trainers’ leave, workshops, competitions, tasks, content and project dates. Click any of them to open it."
        phoneSubtitle="Classes, trials, workshops, tasks and dates. Tap a day to see what is on."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <CalendarSubscribe />
            <span className="step-group flex items-center gap-2"><button className="btn-ghost p-2" onClick={() => shift(-1)} aria-label="Previous month"><ChevronLeft size={16} /></button>
            <span className="w-36 text-center text-sm font-medium">{cursor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</span>
            <button className="btn-ghost p-2" onClick={() => shift(1)} aria-label="Next month"><ChevronRight size={16} /></button></span>
          </div>
        }
      />
      <PhoneMonth days={days} events={events} month={cursor.getMonth()} />
      <div className="panel overflow-hidden max-sm:hidden">
        <div className="grid grid-cols-7 border-b border-white/10 text-center text-xs text-zinc-500">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="py-2">{d}</div>)}
        </div>
        <div className="grid grid-cols-7">
          {days.map((d) => {
            const key = iso(d)
            const dayEvents = events.filter((e) => e.date === key)
            const inMonth = d.getMonth() === cursor.getMonth()
            return (
              <div key={key} className={`min-h-28 border-b border-r border-white/5 p-1.5 ${inMonth ? '' : 'bg-zinc-800/60'}`}>
                <span className={`mb-1 inline-flex h-6 w-6 items-center justify-center rounded-full text-xs ${key === todayIso ? 'bg-brand-500 text-on-brand' : 'text-zinc-400'}`}>{d.getDate()}</span>
                <div className="space-y-1">
                  {dayEvents.slice(0, wide === key ? 99 : 3).map((e, i) => (
                    <Link key={i} to={e.to} title={e.label} className={`flex min-h-6 items-center rounded px-1.5 text-[11px] hover:underline ${KIND_STYLE[e.kind]}`}><span className="truncate">{e.label}</span></Link>
                  ))}
                  {dayEvents.length > 3 && <button type="button" aria-expanded={wide === key} onClick={() => setWide(wide === key ? '' : key)} className="min-h-6 px-1.5 text-[11px] font-medium text-zinc-400 hover:underline">{wide === key ? 'Show fewer' : `+${dayEvents.length - 3} more`}</button>}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </>
  )
}
