// Free trials. Sales asks for one, Operations books it, the trainer reports on it.
import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Check, Plus, Sparkles, X } from 'lucide-react'
import { Avatar, Badge, Modal } from './ui'
import { TrainerPicker } from './SessionDialogs'
import { useStore } from '../data/store'
import { addDaysIso, fmtDate, today, toHm, toMin } from '../data/dates'
import { isTrainer, rankTrainers } from '../data/training'
import { leaveTill } from '../data/leave'
import { LeaveFlag } from './Leave'
import { TRIAL_LEVELS, isOpenTrial, slotText, trialDue, trialEnded, trialOf } from '../data/trials'

const Problem = ({ children }) => <p role="alert" className="text-sm font-medium text-rose-400">{children}</p>
const Choice = ({ on, onClick, children }) => <button type="button" aria-pressed={on} onClick={onClick} className={`rounded-md px-3 py-1.5 text-sm ${on ? 'bg-emerald-500/15 font-medium text-emerald-400' : 'bg-white/[0.04] text-zinc-400'}`}>{children}</button>
const useCourseName = () => {
  const { courses } = useStore()
  return (id) => courses.find((c) => c.id === id)?.name ?? ''
}
const CourseSelect = ({ id, value, onChange, empty }) => {
  const { courses } = useStore()
  return (
    <select id={id} className="input" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{empty}</option>
      {[...courses].sort((a, b) => a.name.localeCompare(b.name)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
    </select>
  )
}

/** Step 1, Sales: the course and the times that suit the parent. */
export function RequestTrial({ lead, onClose }) {
  const { add, update, error } = useStore()
  const [f, setF] = useState({ childName: lead.studentName || '', courseId: '', note: '' })
  const [times, setTimes] = useState([{ date: lead.trialDate >= today() ? lead.trialDate : addDaysIso(today(), 2), start: '16:00' }])
  const [problem, setProblem] = useState('')
  const setTime = (i, patch) => setTimes((ts) => ts.map((t, k) => (k === i ? { ...t, ...patch } : t)))
  const send = async (e) => {
    e.preventDefault()
    const ok = await add('trials', { leadId: lead.id, childName: f.childName.trim(), grade: lead.grade || '', parentName: lead.parentName || '', courseId: f.courseId, preferred: times.filter((t) => t.date), note: f.note.trim(), status: 'Requested' })
    // "Trial booked" is set when Operations confirms, not before.
    if (ok && ['New', 'Trial booked'].includes(lead.status)) update('leads', lead.id, { status: 'Contacted', trialDate: '' })
    if (ok) onClose(); else setProblem('The request was not sent. Try again.')
  }
  return (
    <Modal open title={`Request a trial for ${lead.studentName || lead.parentName}`} onClose={onClose}>
      <form onSubmit={send} className="space-y-4">
        <p className="text-sm text-zinc-400">Operations picks a free trainer and confirms the time. You get an alert to tell the parent.</p>
        {!lead.studentName && <div><label className="label" htmlFor="rt-child">Child’s name</label><input id="rt-child" required className="input" value={f.childName} onChange={(e) => setF({ ...f, childName: e.target.value })} /></div>}
        <div><label className="label" htmlFor="rt-course">Course to try</label><CourseSelect id="rt-course" value={f.courseId} onChange={(courseId) => setF({ ...f, courseId })} empty="Not sure yet" /></div>
        <fieldset>
          <legend className="label">Times the parent prefers</legend>
          <div className="space-y-2">
            {times.map((t, i) => (
              <div key={i} className="flex items-center gap-2">
                <input type="date" aria-label={`Preferred date ${i + 1}`} required min={today()} className="input" value={t.date} onChange={(e) => setTime(i, { date: e.target.value })} />
                <input type="time" aria-label={`Preferred time ${i + 1}`} required step="900" className="input" value={t.start} onChange={(e) => setTime(i, { start: e.target.value })} />
                <button type="button" className="btn-ghost p-2" disabled={times.length === 1} aria-label={`Remove time ${i + 1}`} onClick={() => setTimes((ts) => ts.filter((_, k) => k !== i))}><X size={16} /></button>
              </div>
            ))}
          </div>
          {times.length < 3 && <button type="button" className="mt-2 flex min-h-7 items-center gap-1 text-sm font-medium text-brand-400 hover:underline" onClick={() => setTimes((ts) => [...ts, { date: addDaysIso(ts.at(-1).date || today(), 1), start: ts.at(-1).start }])}><Plus size={14} /> Add another time</button>}
        </fieldset>
        <div><label className="label" htmlFor="rt-note">Anything the trainer should know (optional)</label><textarea id="rt-note" rows={2} className="input" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="e.g. has built with LEGO at school" /></div>
        {problem && <Problem>{error || problem}</Problem>}
        <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={onClose}>Cancel</button><button type="submit" className="btn-primary">Send request</button></div>
      </form>
    </Modal>
  )
}

/** Step 2, Operations: pick a free trainer and confirm. Also used to change a booked trial. */
export function BookTrial({ trial, onClose }) {
  const { members, availability, leave, sessions, trials, practices, update, memberName, error } = useStore()
  const courseName = useCourseName()
  const first = trial.preferred?.[0]
  const booked = trial.status === 'Booked'
  const [f, setF] = useState({ date: trial.date || first?.date || addDaysIso(today(), 1), start: trial.start || first?.start || '16:00', minutes: booked ? toMin(trial.end) - toMin(trial.start) : 60, trainerId: trial.trainerId || '', location: trial.location || '' })
  const [problem, setProblem] = useState('')
  const [asking, setAsking] = useState(false)
  const ctx = { availability, leave, sessions, trials, practices, ignoreId: trial.id }
  const trainers = members.filter((m) => isTrainer(m) || m.id === trial.trainerId)
  const rank = (date, start) => rankTrainers(trainers, date, start, toHm(toMin(start) + Number(f.minutes)), ctx)
  const end = toHm(toMin(f.start || '0:00') + Number(f.minutes))
  const ranked = rank(f.date, f.start || '0:00')
  const chosen = ranked.find((r) => r.m.id === f.trainerId), busy = chosen?.st === 'busy'
  const away = chosen?.st === 'leave' && !(booked && f.trainerId === trial.trainerId && f.date === trial.date)
  const lengths = [...new Set([30, 45, 60, 90, 120, Number(f.minutes)])].sort((a, b) => a - b)
  const save = async (patch) => { if (await update('trials', trial.id, patch)) onClose(); else setProblem('That did not save. Choose another time or trainer.') }
  const confirm = (e) => { e.preventDefault(); if (f.trainerId && !busy && !away) save({ status: 'Booked', trainerId: f.trainerId, date: f.date, start: f.start, end, location: f.location.trim() }) }
  return (
    <Modal open title={`${booked ? 'Change' : 'Book'} the trial for ${trial.childName}`} onClose={onClose}>
      <form onSubmit={confirm} className="space-y-4">
        <p className="text-sm text-zinc-400">{[trial.grade, courseName(trial.courseId) || 'course not chosen yet', `asked by ${memberName(trial.requestedBy)}`].filter(Boolean).join(', ')}{trial.note && <span className="mt-1 block text-zinc-200">{trial.note}</span>}</p>
        {trial.preferred?.length > 0 && (
          <div role="group" aria-label="Times the parent prefers">
            <p className="label">Times the parent prefers</p>
            <div className="flex flex-wrap gap-2">{trial.preferred.map((p, i) => {
              const free = rank(p.date, p.start || '16:00').filter((r) => r.st === 'free').length
              const on = f.date === p.date && f.start === p.start
              return (
                <button key={i} type="button" aria-pressed={on} onClick={() => setF({ ...f, date: p.date, start: p.start || '16:00' })} className={`rounded-lg border px-3 py-2 text-left text-sm ${on ? 'border-brand-500 bg-brand-500/10 text-zinc-100' : 'border-zinc-700 text-zinc-300 hover:bg-white/5'}`}>
                  <span className="block font-medium">{slotText(p)}</span>
                  <span className={`block text-xs ${free ? 'text-emerald-400' : 'text-zinc-500'}`}>{free ? `${free} trainer${free > 1 ? 's' : ''} free` : 'Nobody marked free'}</span>
                </button>
              )
            })}</div>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="col-span-2 sm:col-span-1"><label className="label" htmlFor="bt-date">Date</label><input id="bt-date" type="date" required min={booked ? undefined : today()} className="input" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></div>
          <div><label className="label" htmlFor="bt-start">Start</label><input id="bt-start" type="time" step="900" required className="input" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} /></div>
          <div><label className="label" htmlFor="bt-length">Length</label><select id="bt-length" className="input" value={f.minutes} onChange={(e) => setF({ ...f, minutes: e.target.value })}>{lengths.map((m) => <option key={m} value={m}>{m < 60 ? `${m} min` : `${m / 60} h`}</option>)}</select></div>
        </div>
        <div><p className="label">Trainer for {f.start}–{end}</p><TrainerPicker ranked={ranked} value={f.trainerId} onChange={(trainerId) => setF({ ...f, trainerId })} /></div>
        <div><label className="label" htmlFor="bt-place">Place or link</label><input id="bt-place" className="input" value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} placeholder="Room 2, school, or Meet link" /></div>
        {busy && <Problem>{memberName(f.trainerId)} already has a class or a trial then. Choose someone else or another time.</Problem>}
        {away && <Problem>{memberName(f.trainerId)} is on leave {leaveTill(chosen.away)}. Choose another trainer or day.</Problem>}
        {problem && <Problem>{error || problem}</Problem>}
        {asking ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/[0.04] p-3 text-sm"><span>Cancel this trial? Sales gets an alert.</span><span className="flex gap-2"><button type="button" className="btn-ghost" onClick={() => setAsking(false)}>Keep it</button><button type="button" className="btn-primary" onClick={() => save({ status: 'Cancelled' })}>Yes, cancel it</button></span></div>
        ) : (
          <div className="flex items-center justify-between gap-2"><button type="button" className="btn text-rose-400 hover:bg-rose-500/10" onClick={() => setAsking(true)}>Cancel trial</button><button type="submit" className="btn-primary" disabled={!f.trainerId || busy || away}>{booked ? 'Save the change' : 'Confirm trial'}</button></div>
        )}
      </form>
    </Modal>
  )
}

/** Step 3, the trainer: three quick answers. */
export function TrialReport({ trial, onClose, asked = false }) {
  const { update, error } = useStore()
  const [f, setF] = useState({ came: trial.status !== 'No-show', level: trial.level || '', report: trial.report || '', fitCourseId: trial.fitCourseId || trial.courseId || '' })
  const [problem, setProblem] = useState('')
  const save = async (e) => {
    e.preventDefault()
    if (f.came && !f.level) { setProblem('Choose how the child found it.'); return }
    const ok = await update('trials', trial.id, f.came ? { status: 'Done', level: f.level, report: f.report.trim(), fitCourseId: f.fitCourseId } : { status: 'No-show' })
    if (ok) onClose(); else setProblem(error || 'That did not save. Try again.')
  }
  return (
    <Modal open title={`Trial report, ${trial.childName}`} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        {asked && <p className="rounded-lg bg-sun px-3 py-2 text-sm font-medium text-on-sun">The trial has ended. Sales is waiting for this report before calling the parent.</p>}
        <p className="text-xs text-zinc-500">{fmtDate(trial.date)} {trial.start}–{trial.end}{trial.note && `, ${trial.note}`}</p>
        <div role="group" aria-label="Did the child come?"><p className="label">Did the child come?</p><div className="flex gap-1"><Choice on={f.came} onClick={() => setF({ ...f, came: true })}>Yes</Choice><Choice on={!f.came} onClick={() => setF({ ...f, came: false })}>No</Choice></div></div>
        {f.came && <>
          <div role="group" aria-label="How did they find it?"><p className="label">How did they find it?</p><div className="flex flex-wrap gap-1">{TRIAL_LEVELS.map((l) => <Choice key={l} on={f.level === l} onClick={() => setF({ ...f, level: l })}>{l}</Choice>)}</div></div>
          <div><label className="label" htmlFor="tr-report">How did the child do?</label><textarea id="tr-report" rows={3} required className="input" value={f.report} onChange={(e) => setF({ ...f, report: e.target.value })} placeholder="e.g. Built the car alone, needed help with loops" /></div>
          <div><label className="label" htmlFor="tr-fit">Which course fits best?</label><CourseSelect id="tr-fit" value={f.fitCourseId} onChange={(fitCourseId) => setF({ ...f, fitCourseId })} empty="Not sure" /></div>
        </>}
        <p className="text-xs text-zinc-500">{f.came ? 'Sales reads this before calling the parent within 48 hours.' : 'Sales gets an alert to call the parent and find a new time.'}</p>
        {problem && <Problem>{problem}</Problem>}
        <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={onClose}>{asked ? 'Later' : 'Cancel'}</button><button type="submit" className="btn-primary">{f.came ? 'Send report' : 'Save'}</button></div>
      </form>
    </Modal>
  )
}

/** Asks the trainer for the report as soon as their trial has ended, on every page they open, until it is in. */
export function TrialReportDue() {
  const { trials, me, previewing } = useStore()
  const { pathname } = useLocation()
  const [later, setLater] = useState('')
  const t = previewing ? null : trials.filter((x) => x.trainerId === me && trialEnded(x)).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))[0]
  if (!t || later === pathname) return null
  return <TrialReport key={t.id} trial={t} asked onClose={() => setLater(pathname)} />
}

/** One tap for whoever runs the classes: this time, with the first trainer who is free. The trial goes straight onto that trainer's schedule. */
function Approve({ t }) {
  const { members, availability, leave, sessions, trials, practices, update, memberName } = useStore()
  const [state, setState] = useState('')
  const slots = (t.preferred || []).filter((p) => p.date >= today()).map((p) => {
    const start = p.start || '16:00', end = toHm(toMin(start) + 60)
    const best = rankTrainers(members.filter(isTrainer), p.date, start, end, { availability, leave, sessions, trials, practices, ignoreId: t.id }).find((r) => r.st === 'free')
    return { p, start, end, who: best?.m }
  })
  const approve = async (s) => {
    setState('busy')
    const ok = await update('trials', t.id, { status: 'Booked', trainerId: s.who.id, date: s.p.date, start: s.start, end: s.end })
    if (!ok) setState('That time was just taken. Choose another one.')
  }
  const free = slots.filter((s) => s.who)
  return (<>
    {free.map((s) => <button key={s.p.date + s.start} type="button" className="btn-primary h-auto min-h-9 py-1.5 text-left" disabled={state === 'busy'} onClick={() => approve(s)} aria-label={`Approve ${slotText(s.p)} with ${memberName(s.who.id)}, for ${t.childName}`}><Check size={15} aria-hidden="true" /> Approve {slotText(s.p)} with {memberName(s.who.id)}</button>)}
    {!free.length && <p className="text-xs text-zinc-500">No trainer has marked these times free.</p>}
    {state && state !== 'busy' && <Problem>{state}</Problem>}
  </>)
}

/** Operations: requests from Sales that still need a trainer and a time. */
export function TrialRequests({ onOpen }) {
  const { trials, memberName, inGrowth } = useStore()
  const courseName = useCourseName()
  const [open, setOpen] = useState(null)
  const waiting = trials.filter((t) => t.status === 'Requested').sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''))
  return (
    <section aria-labelledby="trial-requests" className="anim-item panel mb-4 p-5">
      <h2 id="trial-requests" className="flex items-center gap-2 font-display text-base font-bold tracking-tight text-zinc-100"><Sparkles size={17} aria-hidden="true" /> {waiting.length || 'No'} trial{waiting.length === 1 ? '' : 's'} to book</h2>
      {!waiting.length && <p className="mt-1 text-sm text-zinc-500">Trials appear here when Sales presses Request trial on an enquiry. {inGrowth && <Link to="/sales" className="font-medium text-brand-400 underline underline-offset-4">Open Sales</Link>}</p>}
      {waiting.length > 0 && <ul className="mt-2 divide-y divide-zinc-800">
        {waiting.map((t) => (
          <li key={t.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 py-3">
            <div className="min-w-0 text-sm">
              <button type="button" onClick={() => onOpen(t.id)} className="min-h-6 text-left font-medium text-zinc-200 hover:underline">{t.childName}{t.grade && `, ${t.grade}`}</button>
              <p className="text-zinc-500">{courseName(t.courseId) || 'Course not chosen yet'}, asked by {memberName(t.requestedBy)}</p>
              {t.preferred?.length > 0 && <p className="text-zinc-400">Prefers {t.preferred.map(slotText).join(' or ')}</p>}
            </div>
            <div className="flex flex-wrap items-center gap-2"><Approve t={t} /><button className="btn border border-zinc-700 text-zinc-200 hover:bg-white/5" onClick={() => setOpen(t)} aria-label={`Choose trainer and time for ${t.childName}`}>Choose trainer and time</button></div>
          </li>
        ))}
      </ul>}
      {open && <BookTrial trial={open} onClose={() => setOpen(null)} />}
    </section>
  )
}

/** A trial in the week view. */
export function TrialCard({ t, onReport, onOpen }) {
  const { memberName, can, me } = useStore()
  const runs = can('classes')
  const courseName = useCourseName()
  const due = trialDue(t)
  return (
    <div className={`lift relative cursor-pointer rounded-lg bg-zinc-900 p-3 text-xs shadow-[var(--shadow-stock)] ${due ? 'ring-2 ring-amber-500' : ''}`}>
      <div className="flex flex-wrap items-center justify-between gap-1"><span className="font-semibold tabular-nums text-zinc-200">{t.start}–{t.end}</span><span className="rounded-full bg-sun px-2 py-0.5 text-[11px] font-semibold text-on-sun">Trial</span></div>
      <button type="button" onClick={() => onOpen(t.id)} className="mt-1 block w-full truncate text-left font-display text-base font-bold tracking-tight text-zinc-100 after:absolute after:inset-0 after:rounded-lg hover:underline">{t.childName}<span className="sr-only">, open the trial</span></button>
      <p className="truncate text-zinc-500">{[t.grade, courseName(t.courseId)].filter(Boolean).join(', ')}</p>
      <p className="mt-2 flex items-center gap-1.5 truncate text-zinc-400"><Avatar name={memberName(t.trainerId)} size="h-5 w-5" />{memberName(t.trainerId)}</p>
      <LeaveFlag x={t} className="mt-1.5" />
      {t.location && <p className="mt-1 truncate text-zinc-500">{t.location}</p>}
      {t.status !== 'Booked' && <p className="mt-2 text-zinc-300">{t.status === 'Done' ? `${t.level || 'Done'}. ${t.report}` : 'Did not come'}</p>}
      {due && (runs || t.trainerId === me) && <button onClick={() => onReport(t)} className="btn-primary relative z-10 mt-3 h-8 w-full justify-center whitespace-nowrap px-1 text-xs" aria-label={`Trial report for ${t.childName}`}>Trial report</button>}
    </div>
  )
}

/** Sales: where the trial of this enquiry stands. */
export function LeadTrial({ lead, onRequest }) {
  const { trials, update, memberName, mayEdit } = useStore()
  const edits = mayEdit('leads', lead)
  const courseName = useCourseName()
  const t = trialOf(trials, lead.id)
  const [asking, setAsking] = useState(false)
  const again = !t || ['Cancelled', 'No-show'].includes(t.status)
  if (!t && (!edits || ['Paid', 'Active', 'Lost'].includes(lead.status))) return null
  const where = t?.date ? `${slotText(t)} with ${memberName(t.trainerId)}${t.location ? `, ${t.location}` : ''}` : ''
  return (
    <section aria-labelledby="lead-trial" className="mb-5 rounded-lg bg-white/[0.04] p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="lead-trial" className="flex items-center gap-2 font-semibold text-zinc-100">Free trial {t && <Badge value={t.status} />}</h3>
        {again && edits && <button type="button" className="btn-primary" onClick={onRequest}>{t ? 'Request another trial' : 'Request trial'}</button>}
        {isOpenTrial(t) && edits && !asking && <button type="button" className="min-h-7 font-medium text-rose-400 hover:underline" onClick={() => setAsking(true)}>Cancel trial</button>}
      </div>
      {t?.status === 'Requested' && <p className="mt-1 text-zinc-400">{courseName(t.courseId) || 'Course not chosen yet'}. Operations is choosing a trainer and time.</p>}
      {t?.status === 'Booked' && <p className="mt-1 text-zinc-300">{where}. Tell the parent.</p>}
      {t?.status === 'No-show' && <p className="mt-1 text-zinc-400">{t.childName} did not come on {fmtDate(t.date)}.</p>}
      {t?.status === 'Done' && <div className="mt-1 space-y-1 text-zinc-300">
        <p>{t.level && `${t.level}. `}{t.report}</p>
        {t.fitCourseId && <p>Best course: {courseName(t.fitCourseId)}</p>}
        <p className="text-xs text-zinc-500">{t.studentId ? `${t.childName} is now a student. Operations books the classes.` : `Set the status to Paid once they pay: ${t.childName} becomes a student by itself.`}</p>
      </div>}
      {asking && isOpenTrial(t) && <div className="mt-2 flex flex-wrap items-center gap-2"><span className="text-zinc-200">Cancel this trial?</span><button type="button" className="btn-ghost" onClick={() => setAsking(false)}>Keep it</button><button type="button" className="btn-primary" onClick={() => { update('trials', t.id, { status: 'Cancelled' }); setAsking(false) }}>Yes, cancel it</button></div>}
    </section>
  )
}
