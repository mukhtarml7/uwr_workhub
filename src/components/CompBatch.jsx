// A batch for a competition: its students, its trainings ahead, and booking them. Course batches are in Batches.jsx.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarPlus, Pencil, UserMinus, UserPlus } from 'lucide-react'
import { Avatar, Badge, Modal } from './ui'
import { CardButton } from './ui/card'
import { BatchForm } from './Batches'
import { StudentPicker } from './YearPlans'
import { useStore } from '../data/store'
import { addDaysIso, daysFromToday, fmtDate, today } from '../data/dates'
import { batchTime, inBatch, nextDay } from '../data/batches'
import { trainersOf } from '../data/training'
import { attended, isComing, planPractices, withoutText } from '../data/practices'

const LINK = 'font-medium text-brand-400 underline underline-offset-4'
const Problem = ({ children }) => (children ? <p role="alert" className="text-sm font-medium text-rose-400">{children}</p> : null)
const many = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`

function AddToBatch({ batch, onDone, onBack }) {
  const { students, entries, batches, batchAction } = useStore()
  const [who, setWho] = useState([])
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const mine = (id) => entries.find((e) => e.competitionId === batch.competitionId && e.studentId === id), inIt = (id) => mine(id) && mine(id).status !== 'Withdrawn'
  const free = students.filter((s) => s.status === 'Active' && !(inIt(s.id) && batches.some((b) => b.id === mine(s.id).batchId && b.status === 'Active'))).sort((a, b) => !!inIt(b.id) - !!inIt(a.id) || a.name.localeCompare(b.name))
  const fresh = who.filter((id) => !inIt(id)).length
  const save = async (e) => {
    e.preventDefault()
    if (!who.length) { setProblem('Choose at least one student.'); return }
    setBusy(true)
    const { error } = await batchAction('enter', { p_batch: batch.id, p_students: who })
    setBusy(false)
    if (error) setProblem(error); else onDone(`Added ${many(who.length, 'student')}.`)
  }
  return (
    <form onSubmit={save} className="space-y-4">
      <StudentPicker students={free} value={who} onChange={(v) => { setProblem(''); setWho(v) }} />
      <p className="text-xs text-zinc-500">Students who are in the competition already are first in the list.{fresh > 0 && ` ${many(fresh, 'student')} will be added to it, still to register.`}</p>
      <div className="flex flex-wrap items-center justify-end gap-2"><span className="mr-auto"><Problem>{problem}</Problem></span><button type="button" className="btn-ghost" onClick={onBack}>Back</button><button type="submit" className="btn-primary" disabled={busy}>{who.length > 1 ? `Add ${many(who.length, 'student')}` : 'Add to the batch'}</button></div>
    </form>
  )
}

function BookTrainings({ batch, competition, onDone, onBack }) {
  const store = useStore(), { practices, bulk, memberName } = store
  const last = practices.filter((p) => p.batchId === batch.id && p.status !== 'Cancelled').map((p) => p.date).sort().at(-1)
  const [f, setF] = useState(() => { const next = last && last >= today() ? addDaysIso(last, 1) : addDaysIso(today(), 1), from = nextDay(batch.days, next), left = competition?.eventDate ? Math.ceil((daysFromToday(competition.eventDate) - daysFromToday(from)) / 7) : 0; return { from, rest: Math.min(52, left), weeks: left > 0 ? Math.min(52, left) : 4 } })
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const book = async (e) => {
    e.preventDefault()
    const { rows, busy: taken, leave, without } = planPractices(batch, f.from, Number(f.weeks), store)
    const left = [taken.length && `${memberName(batch.trainerId)} is busy on ${taken.map(fmtDate).join(', ')}, so those days are left out.`, leave.length && `${memberName(batch.trainerId)} is on leave on ${leave.map(fmtDate).join(', ')}, so those days are left out.`, withoutText(without, memberName)].filter(Boolean).join(' ')
    if (!rows.length) { setProblem(left || 'Nothing new to book in these weeks.'); return }
    setBusy(true)
    const ok = await bulk('practices', [], rows)
    setBusy(false)
    if (ok) onDone([`Booked ${many(rows.length, 'training')}. Every trainer sees them in their schedule.`, left].filter(Boolean).join(' ')); else setProblem('That did not save. A trainer has something else at one of these times.')
  }
  return (
    <form onSubmit={book} className="space-y-4">
      <p className="text-sm text-zinc-300">{batchTime(batch)}, with {trainersOf(batch).map(memberName).join(' and ')}.</p>
      <div className="grid grid-cols-2 gap-3">
        <div><label className="label" htmlFor="ct-from">From</label><input id="ct-from" type="date" required min={today()} className="input" value={f.from} onChange={(e) => { setProblem(''); setF({ ...f, from: e.target.value }) }} /></div>
        <div><label className="label" htmlFor="ct-weeks">For how long</label><select id="ct-weeks" className="input" value={f.weeks} onChange={(e) => { setProblem(''); setF({ ...f, weeks: e.target.value }) }}>{[...new Set([1, 2, 4, 6, 8, 10, 12, 16, ...(f.rest > 0 ? [f.rest] : [])])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{many(n, 'week')}{n === f.rest ? ' (until the competition)' : ''}</option>)}</select></div>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2"><span className="mr-auto"><Problem>{problem}</Problem></span><button type="button" className="btn-ghost" onClick={onBack}>Back</button><button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Booking' : 'Book the trainings'}</button></div>
    </form>
  )
}

export function CompBatchDetails({ batch, start, onClose, onOpenPractice }) {
  const store = useStore(), { competitions, practices, memberName, can, heads, update, remove } = store
  const runs = can('competitions'), competition = competitions.find((c) => c.id === batch.competitionId)
  const [mode, setMode] = useState(start || 'view')
  const [said, setSaid] = useState('')
  const [problem, setProblem] = useState('')
  const [out, setOut] = useState('')
  const group = inBatch(batch, store), mine = practices.filter((p) => p.batchId === batch.id && p.status !== 'Cancelled'), ahead = mine.filter(isComing).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))
  const go = (m) => { setSaid(''); setProblem(''); setOut(''); setMode(m) }, done = (text) => { setSaid(text || ''); setMode('view') }
  return (
    <Modal open title={{ add: `Add students to ${batch.name}`, book: `Book trainings for ${batch.name}`, edit: 'Edit the batch' }[mode] || batch.name} onClose={onClose} width={600}>
      {mode === 'edit' ? <BatchForm batch={batch} onBack={() => go('view')} onDone={() => done('Saved.')} />
        : mode === 'add' ? <AddToBatch batch={batch} onBack={() => go('view')} onDone={done} />
          : mode === 'book' ? <BookTrainings batch={batch} competition={competition} onBack={() => go('view')} onDone={done} /> : (
            <div className="space-y-5">
              <div className="text-sm text-zinc-300">
                <p className="font-medium text-zinc-100">{batchTime(batch)}</p>
                <p>{competition && <Link to={`/competitions/${competition.id}`} className={LINK}>{competition.name}</Link>}, with {trainersOf(batch).map(memberName).join(' and ')}{batch.location && (/^https?:/i.test(batch.location) ? <>, <a href={batch.location} target="_blank" rel="noreferrer" className={LINK}>online</a></> : `, ${batch.location}`)}</p>
                {batch.note && <p className="mt-1 text-zinc-400">{batch.note}</p>}
                {batch.status !== 'Active' && <p className="mt-2"><Badge value={batch.status} /></p>}
              </div>
              {said && <p role="status" className="rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-400">{said}</p>}
              <Problem>{problem}</Problem>
              <section aria-label="Students">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h3 className="font-display text-base font-bold tracking-tight">{group.length ? many(group.length, 'student') : 'No students yet'}</h3>
                  {runs && batch.status === 'Active' && <CardButton strong={!group.length} onClick={() => go('add')}><UserPlus size={14} aria-hidden="true" /> Add students</CardButton>}</div>
                <ul className="divide-y divide-zinc-700/70 rounded-lg bg-zinc-800/60 px-3">
                  {group.map(({ e, name }) => { const a = attended(e.studentId, mine); return (
                    <li key={e.id} className="py-2">
                      <div className="flex items-center gap-3"><Avatar name={name} /><div className="min-w-0 flex-1"><Link to={`/students/${e.studentId}`} className="block truncate text-sm font-medium text-zinc-100 hover:underline">{name}</Link><p className="text-xs text-zinc-400">{[e.status, a.of > 0 && `came to ${a.came} of ${many(a.of, 'training')}`].filter(Boolean).join(', ')}</p></div>
                        {runs && <button type="button" className="btn-ghost h-8 px-2 text-xs" aria-label={`Remove ${name} from the batch`} onClick={() => { setSaid(''); setOut(e.id) }}><UserMinus size={14} aria-hidden="true" /> Remove</button>}</div>
                      {out === e.id && <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/[0.04] p-3 text-sm"><span className="min-w-0 flex-1 basis-56">Remove {name}? They stay in the competition, and their attendance stays.</span><span className="flex gap-2"><button type="button" className="btn-ghost" onClick={() => setOut('')}>Keep</button><button type="button" className="btn-primary" onClick={async () => { if (await update('entries', e.id, { batchId: '' })) { setOut(''); setSaid(`${name} is out of the batch.`) } }}>Yes, remove</button></span></div>}
                    </li>) })}
                </ul>
              </section>
              <section aria-label="Trainings ahead">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h3 className="font-display text-base font-bold tracking-tight">{ahead.length ? `${many(ahead.length, 'training')} ahead` : 'No trainings booked'}</h3>
                  {runs && batch.status === 'Active' && <CardButton strong={!ahead.length && group.length > 0} onClick={() => go('book')}><CalendarPlus size={14} aria-hidden="true" /> Book trainings</CardButton>}</div>
                {ahead.length > 0 && <ul className="flex flex-wrap gap-2">{ahead.map((p) => <li key={p.id}><button type="button" className="rounded-full bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700" onClick={() => onOpenPractice(p.id)}>{fmtDate(p.date)}, {p.start}</button></li>)}</ul>}
              </section>
              {runs && (mode === 'delete' ? <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/[0.04] p-3 text-sm"><span>Delete this batch? The students stay in the competition.</span><span className="flex gap-2"><button type="button" className="btn-ghost" onClick={() => go('view')}>Keep it</button><button type="button" className="btn-primary" onClick={async () => { if (await remove('batches', batch.id)) onClose() }}>Yes, delete</button></span></div>
                : <div className="flex flex-wrap justify-between gap-2">{heads('competitions') && !practices.some((p) => p.batchId === batch.id) ? <button type="button" className="btn text-rose-400 hover:bg-rose-500/10" onClick={() => go('delete')}>Delete</button> : <span />}<button type="button" className="btn-ghost" onClick={() => go('edit')}><Pencil size={14} aria-hidden="true" /> Edit the batch</button></div>)}
            </div>
          )}
    </Modal>
  )
}
