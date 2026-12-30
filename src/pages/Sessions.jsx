// The week's sessions. Ops admins book and see everyone; trainers see their own and log feedback.
import { useState } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight, CalendarOff, CalendarPlus, AlertCircle, Plus, Trophy } from 'lucide-react'
import { useStore } from '../data/store'
import { Avatar, Badge, PageHeader } from '../components/ui'
import CourseCover from '../components/CourseCover'
import { BookSession, SessionFeedback, BookingAlert } from '../components/SessionDialogs'
import { BookTrial, TrialCard, TrialReport, TrialRequests } from '../components/TrialDialogs'
import DayReports from '../components/DayReports'
import { SessionDetails, TrialDetails } from '../components/SessionDetails'
import { BatchCard, BatchClass } from '../components/Batches'
import { PracticeCard, PracticeDetails, PracticeForm } from '../components/Practice'
import { batchClasses } from '../data/batches'
import { isUnmarked, trainable } from '../data/practices'
import { LeaveFlag } from '../components/Leave'
import { leaveHalf, leaveOn } from '../data/leave'
import { useOpenParam } from '../components/useOpenParam'
import { trialDue } from '../data/trials'
import { addDaysIso, DAY_NAMES, fmtDate, mondayOf, today } from '../data/dates'
import { sessionDue, takes, trainersOf } from '../data/training'

export default function Sessions() {
  const store = useStore()
  const { leave, sessions, trials, practices, competitions, students, enrolments, courses, members, memberName, can, sees, me } = store
  const runs = can('classes'), all = sees('classes')
  const [params, setParams] = useSearchParams()
  const [openId, setOpenId] = useOpenParam()
  const openSession = sessions.find((x) => x.id === openId)
  const openTrial = trials.find((x) => x.id === openId)
  const [practiceId, setPracticeId] = useOpenParam('practice')
  const openPractice = practices.find((p) => p.id === practiceId)
  const [picked, setWeek] = useState('')
  const week = picked || mondayOf((params.get('class') || '').split('_')[1] || openSession?.date || openTrial?.date || openPractice?.date || params.get('date') || undefined)
  const openIt = (id) => { setWeek(week); setOpenId(id) }
  const closeIt = () => { setWeek(week); setOpenId('') }
  // ?class=batch_date_start is one class of a batch. The batches themselves are on their own page.
  const [classKey, setClassKey] = useOpenParam('class'), navigate = useNavigate()
  const openClass = classKey && batchClasses(sessions).find((c) => c.key === classKey)
  const show = (set) => { setWeek(week); setParams((p) => { const next = new URLSearchParams(p); ['open', 'class'].forEach((k) => next.delete(k)); Object.entries(set).forEach(([k, v]) => next.set(k, v)); return next }) }
  const [trainer, setTrainer] = useState(all ? params.get('trainer') || '' : me || '')
  // An alert about a trainer's finished day carries both: show what they wrote.
  const dayOf = params.get('trainer'), day = /^\d{4}-\d{2}-\d{2}$/.test(params.get('date') || '') && dayOf && (all || dayOf === me) ? params.get('date') : ''
  const closeDay = () => { setWeek(week); setParams((p) => { const next = new URLSearchParams(p); next.delete('trainer'); next.delete('date'); return next }, { replace: true }) }
  const [booking, setBooking] = useState('')
  const [feedback, setFeedback] = useState(null)
  const [report, setReport] = useState(null)
  const [training, setTraining] = useState(false)
  const [moving, setMoving] = useState(null)
  const t0 = today()
  // A class with several trainers is in the schedule of each; the report is asked of the main one.
  const mine = (x) => !trainer || takes(x, trainer), asked = (x) => !trainer || x.trainerId === trainer
  const inWeek = sessions.filter((x) => x.date >= week && x.date <= addDaysIso(week, 6) && mine(x) && x.status !== 'Cancelled')
  const trialsSeen = trials.filter((x) => x.date && x.status !== 'Cancelled' && (all || x.trainerId === me) && mine(x))
  const trialsInWeek = trialsSeen.filter((x) => x.date >= week && x.date <= addDaysIso(week, 6))
  const trialsOverdue = trialsSeen.filter((x) => trialDue(x) && x.date < week)
  const overdue = sessions.filter((x) => sessionDue(x, t0) && x.date < week && asked(x))
  const practicesSeen = practices.filter((x) => x.status !== 'Cancelled' && (all || can('competitions') || takes(x, me)) && mine(x))
  const practicesInWeek = practicesSeen.filter((x) => x.date >= week && x.date <= addDaysIso(week, 6)), unmarked = practicesSeen.filter((x) => isUnmarked(x) && x.date < week)
  const name = (id) => students.find((s) => s.id === id)?.name ?? 'Student'
  const courseOf = (x) => courses.find((c) => c.id === enrolments.find((e) => e.id === x.enrolmentId)?.courseId)
  const trainerIds = [...new Set([...sessions, ...(all ? trials : []), ...(all ? practices : [])].flatMap(trainersOf).filter(Boolean))]

  const Card = ({ x }) => {
    const due = sessionDue(x, t0)
    const canLog = runs || takes(x, me)
    const c = courseOf(x)
    return (
      <div className={`cover-host lift relative cursor-pointer overflow-hidden rounded-lg bg-zinc-900 text-xs shadow-[var(--shadow-stock)] ${due ? 'ring-2 ring-amber-500' : ''}`}>
        {c && <CourseCover course={c} className="h-14" />}
        <div className="p-3">
          <div className="flex flex-wrap items-center justify-between gap-1"><span className="font-semibold tabular-nums text-zinc-200">{x.start}–{x.end}</span>{x.status !== 'Scheduled' && <Badge value={x.status} />}</div>
          <button type="button" onClick={() => openIt(x.id)} className="mt-1 block w-full truncate text-left font-display text-base font-bold tracking-tight text-zinc-100 after:absolute after:inset-0 after:rounded-lg hover:underline">{name(x.studentId)}<span className="sr-only">, open the class</span></button>
          <p className="truncate text-zinc-500">{c?.name}</p>
          <p className="mt-2 flex items-center gap-1.5 truncate text-zinc-400"><Avatar name={memberName(x.trainerId)} size="h-5 w-5" />{memberName(x.trainerId)}</p>
          <LeaveFlag x={x} className="mt-1.5" />
          {x.location && <p className="mt-1 truncate text-zinc-500">{x.location}</p>}
          <BookingAlert x={x} compact />
          {canLog && due && <button onClick={() => setFeedback(x)} className="btn-primary relative z-10 mt-3 h-8 w-full justify-center whitespace-nowrap px-1 text-xs">Log feedback</button>}
        </div>
      </div>
    )
  }

  // Links in older alerts and in Google Calendar still point here.
  if (params.get('batch') || params.get('view') === 'batches') return <Navigate to={params.get('batch') ? `/batches?batch=${params.get('batch')}` : '/batches'} replace />
  return (
    <>
      <PageHeader title="Sessions" subtitle={runs ? 'Every student session this week. Book new ones with a live trainer availability check.' : all ? 'Every student session this week. You can look; whoever books classes changes them.' : 'Your sessions. Log feedback after each one: it builds the student’s report.'}
        action={<div className="flex flex-wrap items-center gap-2">
          <span className="step-group flex items-center gap-2"><button className="btn-ghost p-2" onClick={() => setWeek(addDaysIso(week, -7))} aria-label="Previous week"><ChevronLeft size={16} /></button>
          <span className="w-40 text-center text-sm font-medium">{fmtDate(week)} – {fmtDate(addDaysIso(week, 6))}</span>
          <button className="btn-ghost p-2" onClick={() => setWeek(addDaysIso(week, 7))} aria-label="Next week"><ChevronRight size={16} /></button></span>
          {trainable(store).length > 0 && <button className={runs ? 'btn-ghost h-9 border border-white/10 px-3 text-sm' : 'btn-primary'} onClick={() => setTraining(true)}><Trophy size={16} aria-hidden="true" /> Competition training</button>}
          {runs && <button className="btn-primary" onClick={() => setBooking(week > t0 ? week : t0)}><CalendarPlus size={16} /> Book session</button>}
        </div>} />
      {day && <DayReports trainer={dayOf} date={day} onOpen={openIt} onClose={closeDay} />}
      {runs && <TrialRequests onOpen={openIt} />}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <select aria-label="Trainer" className="input h-9 w-52" value={trainer} onChange={(e) => setTrainer(e.target.value)}>
          {all && <option value="">All trainers</option>}
          {[...new Set([me, ...trainerIds])].filter(Boolean).map((t) => <option key={t} value={t}>{memberName(t)}{t === me ? ' (me)' : ''}</option>)}
        </select>
        <span className="text-sm text-zinc-500">{inWeek.length} session{inWeek.length === 1 ? '' : 's'} this week, {inWeek.filter((x) => x.status === 'Completed').length} completed{trialsInWeek.length > 0 && `, ${trialsInWeek.length} trial${trialsInWeek.length === 1 ? '' : 's'}`}{practicesInWeek.length > 0 && `, ${practicesInWeek.length} competition training${practicesInWeek.length === 1 ? '' : 's'}`}</span>
      </div>
      {overdue.length + trialsOverdue.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/[0.06] px-4 py-3 text-sm text-amber-400">
          <AlertCircle size={16} /> {overdue.length + trialsOverdue.length} earlier session{overdue.length + trialsOverdue.length === 1 ? '' : 's'} still need feedback:
          {trialsOverdue.map((x) => <button key={x.id} onClick={() => setReport(x)} className="rounded bg-amber-500/15 px-2 py-0.5 text-xs font-medium hover:bg-amber-500/25">{x.childName} (trial), {fmtDate(x.date)}</button>)}
          {overdue.slice(0, 6).map((x) => <button key={x.id} onClick={() => setFeedback(x)} className="rounded bg-amber-500/15 px-2 py-0.5 text-xs font-medium hover:bg-amber-500/25">{name(x.studentId)}, {fmtDate(x.date)}</button>)}
        </div>
      )}
      {unmarked.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/[0.06] px-4 py-3 text-sm text-amber-400">
          <AlertCircle size={16} /> {unmarked.length} competition training{unmarked.length === 1 ? '' : 's'} without attendance:
          {unmarked.slice(0, 6).map((x) => <button key={x.id} onClick={() => setPracticeId(x.id)} className="min-h-6 rounded bg-amber-500/15 px-2 py-0.5 text-xs font-medium hover:bg-amber-500/25">{competitions.find((c) => c.id === x.competitionId)?.name}, {fmtDate(x.date)}</button>)}
        </div>
      )}
      <div className="grid gap-3 md:grid-cols-4 xl:grid-cols-7">
        {DAY_NAMES.map((d, i) => {
          const date = addDaysIso(week, i)
          const away = [...new Set(leave.map((l) => l.memberId))].filter((id) => !trainer || id === trainer).map((id) => leaveOn(leave, id, date)).filter(Boolean)
          const items = [...inWeek.filter((x) => !x.batchId), ...batchClasses(inWeek), ...trialsInWeek, ...practicesInWeek].filter((x) => x.date === date).sort((a, b) => a.start.localeCompare(b.start))
          return (
            <div key={d} className={`flex min-h-44 flex-col rounded-lg p-2 ${date === t0 ? 'bg-sun/25' : 'bg-zinc-800/60'}`}>
              <h2 className={`mb-2 flex items-baseline justify-between rounded-md px-2.5 py-1.5 text-sm font-medium ${date === t0 ? 'bg-sun text-on-sun' : 'text-zinc-400'}`}>{d}<span className={`font-display text-lg font-bold ${date === t0 ? '' : 'text-zinc-200'}`} title={fmtDate(date)}>{Number(date.slice(8))}</span></h2>
              {away.map((l) => <p key={l.id} className="mb-2 flex items-start gap-1.5 px-2.5 text-xs text-zinc-400"><CalendarOff size={13} className="mt-0.5 shrink-0" aria-hidden="true" /><span>{l.memberId === me ? 'You are' : `${memberName(l.memberId)} is`} on leave {leaveHalf(l)}</span></p>)}
              <div className="space-y-2">{items.map((x) => (x.trainerIds ? <PracticeCard key={x.id} p={x} onOpen={(id) => { setWeek(week); setPracticeId(id) }} /> : x.rows ? <BatchCard key={x.key} c={x} onOpen={(k) => show({ class: k })} /> : x.childName ? <TrialCard key={x.id} t={x} onReport={setReport} onOpen={openIt} /> : <Card key={x.id} x={x} />))}</div>
              {runs && date >= t0 ? <button type="button" onClick={() => setBooking(date)} aria-label={`Book a class on ${d} ${fmtDate(date)}`} className={`flex w-full items-center justify-center gap-1 rounded-lg border border-dashed border-zinc-500 py-2 text-xs font-medium text-zinc-400 transition-colors hover:border-brand-500 hover:bg-zinc-900 hover:text-zinc-100 ${items.length ? 'mt-2' : 'flex-1'}`}><Plus size={14} aria-hidden="true" /> Book a class</button>
                : !items.length && <p className="px-2.5 text-xs text-zinc-400">{date < t0 ? 'No classes' : away.some((l) => l.memberId === trainer) ? 'On leave' : 'Free'}</p>}
            </div>
          )
        })}
      </div>
      {openClass && <BatchClass key={classKey} c={openClass} onClose={() => { setWeek(week); setClassKey('') }} onReport={(x) => { setWeek(week); setClassKey(''); setFeedback(x) }} onOpenBatch={(id) => navigate(`/batches?batch=${id}`)} onOpenOne={(id) => show({ open: id })} onMoved={(date) => { setClassKey(''); setWeek(mondayOf(date)) }} />}
      {openPractice && <PracticeDetails key={practiceId} p={openPractice} onClose={() => { setWeek(week); setPracticeId('') }} onMoved={(date) => setWeek(mondayOf(date))} />}
      {training && <PracticeForm onClose={() => setTraining(false)} onDone={(date) => setWeek(mondayOf(date))} />}
      {booking && <BookSession open date={booking} onClose={() => setBooking('')} />}
      {openSession && <SessionDetails key={openId} x={openSession} onClose={closeIt} onMoved={(date) => setWeek(mondayOf(date))} onReport={(x) => { closeIt(); setFeedback(x) }} />}
      {openTrial && <TrialDetails t={openTrial} onClose={closeIt} onChange={(t) => { closeIt(); setMoving(t) }} onReport={(t) => { closeIt(); setReport(t) }} />}
      {feedback && <SessionFeedback session={feedback} onClose={() => setFeedback(null)} />}
      {report && <TrialReport trial={report} onClose={() => setReport(null)} />}
      {moving && <BookTrial trial={moving} onClose={() => setMoving(null)} />}
      {!members.length && null}
    </>
  )
}
