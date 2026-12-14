import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useStore } from '../data/store'
import { PageHeader } from '../components/ui'
import { today } from '../data/dates'
import CalendarSubscribe from '../components/CalendarSubscribe'

const KIND_STYLE = {
  task: 'bg-brand-500/15 text-brand-400',
  training: 'bg-violet-500/15 text-violet-300',
  content: 'bg-amber-500/15 text-amber-300',
  project: 'bg-emerald-500/15 text-emerald-300',
}

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export default function CalendarPage() {
  const { tasks, trainings, content, projects } = useStore()
  const [cursor, setCursor] = useState(() => { const d = new Date(); d.setDate(1); return d })

  const events = [
    ...tasks.filter((t) => t.status !== 'Done').map((t) => ({ date: t.due, label: t.title, kind: 'task' })),
    ...trainings.filter((t) => t.status !== 'Cancelled').map((t) => ({ date: t.date, label: `${t.time} ${t.title}`, kind: 'training' })),
    ...content.filter((c) => c.stage !== 'Published').map((c) => ({ date: c.due, label: c.title, kind: 'content' })),
    ...projects.map((p) => ({ date: p.due, label: `Due: ${p.name}`, kind: 'project' })),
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
        subtitle="Tasks, training sessions, content deadlines and project due dates."
        action={
          <div className="flex items-center gap-2">
            <CalendarSubscribe />
            <button className="btn-ghost p-2" onClick={() => shift(-1)} aria-label="Previous month"><ChevronLeft size={16} /></button>
            <span className="w-36 text-center text-sm font-medium">{cursor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</span>
            <button className="btn-ghost p-2" onClick={() => shift(1)} aria-label="Next month"><ChevronRight size={16} /></button>
          </div>
        }
      />
      <div className="panel overflow-hidden">
        <div className="grid grid-cols-7 border-b border-white/10 text-center text-xs text-zinc-500">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="py-2">{d}</div>)}
        </div>
        <div className="grid grid-cols-7">
          {days.map((d) => {
            const key = iso(d)
            const dayEvents = events.filter((e) => e.date === key)
            const inMonth = d.getMonth() === cursor.getMonth()
            return (
              <div key={key} className={`min-h-28 border-b border-r border-white/5 p-1.5 ${inMonth ? '' : 'bg-black/20 opacity-50'}`}>
                <span className={`mb-1 inline-flex h-6 w-6 items-center justify-center rounded-full text-xs ${key === todayIso ? 'bg-brand-500 text-on-brand' : 'text-zinc-400'}`}>{d.getDate()}</span>
                <div className="space-y-1">
                  {dayEvents.slice(0, 3).map((e, i) => (
                    <p key={i} title={e.label} className={`truncate rounded px-1.5 py-0.5 text-[11px] ${KIND_STYLE[e.kind]}`}>{e.label}</p>
                  ))}
                  {dayEvents.length > 3 && <p className="px-1.5 text-[11px] text-zinc-500">+{dayEvents.length - 3} more</p>}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </>
  )
}
