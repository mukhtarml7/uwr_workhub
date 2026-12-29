// Small pictures of progress, each drawn for what it shows: classes done, a path through courses, stages of an event.
import { Check } from 'lucide-react'

/** One segment per planned class: green when done, yellow when booked. Long courses become one bar. */
export function ClassTrack({ done, booked, planned }) {
  const n = Math.max(planned, done)
  if (n > 24) return <span aria-hidden="true" className="flex h-2 overflow-hidden rounded-full bg-zinc-700"><span className="bg-brand-500" style={{ width: `${(done / n) * 100}%` }} /><span className="bg-sun" style={{ width: `${(Math.min(booked, n - done) / n) * 100}%` }} /></span>
  return <span aria-hidden="true" className="flex gap-0.5">{Array.from({ length: n }, (_, i) => <span key={i} className={`h-1.5 flex-1 rounded-sm ${i < done ? 'bg-brand-500' : i < done + booked ? 'bg-sun' : 'bg-zinc-700'}`} />)}</span>
}

const STOP = { done: 'bg-brand-500 text-snow', now: 'bg-zinc-100 text-zinc-900', next: 'bg-zinc-800 text-zinc-100 ring-1 ring-inset ring-zinc-500', later: 'bg-zinc-900 text-zinc-400 ring-2 ring-inset ring-zinc-600' }
/** A line with stops. steps: [{ key, state, title, note, extra }]. Runs down on a phone, across on a wider screen. */
export function PathLine({ steps, label }) {
  return (
    <ol aria-label={label} className="flex flex-col sm:flex-row">
      {steps.map((s, i) => (
        <li key={s.key} className="relative flex min-w-0 gap-3 pb-4 last:pb-0 sm:flex-1 sm:flex-col sm:gap-2 sm:pb-0 sm:pr-4">
          {i < steps.length - 1 && <span aria-hidden="true" className={`absolute bottom-0 left-4 top-8 w-0.5 -translate-x-1/2 sm:bottom-auto sm:left-8 sm:right-0 sm:top-4 sm:h-0.5 sm:w-auto sm:-translate-y-1/2 sm:translate-x-0 ${s.state === 'done' ? 'bg-brand-500' : 'bg-zinc-700'}`} />}
          <span aria-hidden="true" className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-display text-sm font-bold ${STOP[s.state]}`}>{s.state === 'done' ? <Check size={16} /> : i + 1}</span>
          <span className="min-w-0 text-sm"><span className="block font-medium leading-snug text-zinc-100">{s.title}</span>{s.note && <span className="block text-xs text-zinc-500">{s.note}</span>}{s.extra}</span>
        </li>
      ))}
    </ol>
  )
}
