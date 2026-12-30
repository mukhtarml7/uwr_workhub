import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'
// Daily plan and report: everyone plans their to-dos, ticks them off and sends a short report.
// Managers (admin, ops admin) get a team view with completion, blockers and a 14-day trend.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Send, CheckCircle2, AlertTriangle, CalendarCheck, ListChecks, Users, Check, MessageSquareText, Clock } from 'lucide-react'
import { useStore } from '../data/store'
import { Avatar, PageHeader, EmptyState, Pills } from '../components/ui'
import { today, addDaysIso, fmtDate, mondayOf } from '../data/dates'
import { HEAT, blockerOf, finishedOn, heatCell, lastDays, isWeekend, periodStats } from '../data/daily'
import { byDue } from '../data/asks'
import { isTrainer, takes } from '../data/training'
import { dayItems, latestList } from '../data/todos'
import { progress } from '../data/outline'
import { isHead } from '../data/teams'
import { GROWTH_TEAMS } from '../data/nav'
import { GivenByMe, GivenToMe, StillAssigned } from '../components/Assigned'
import TodoPad, { Outline } from '../components/TodoPad'

const dayLabel = (iso) => new Date(iso + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' })
const timeOf = (iso) => (iso ? new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : '')

function DateNav({ date, setDate }) {
  const t0 = today()
  return (
    <div className="flex flex-wrap items-center gap-1">
      <button className="btn h-9 w-9 justify-center border border-zinc-700 p-0 text-zinc-300 hover:bg-white/5" onClick={() => setDate(addDaysIso(date, -1))} aria-label="Previous day"><ChevronLeft size={16} /></button>
      <input aria-label="Date" type="date" value={date} max={t0} onChange={(e) => e.target.value && setDate(e.target.value)} className="input h-9 w-40" />
      <button className="btn h-9 w-9 justify-center border border-zinc-700 p-0 text-zinc-300 hover:bg-white/5 disabled:opacity-40" disabled={date >= t0} onClick={() => setDate(addDaysIso(date, 1))} aria-label="Next day"><ChevronRight size={16} /></button>
      {date !== t0 && <button className="btn h-9 border border-zinc-700 text-zinc-300 hover:bg-white/5" onClick={() => setDate(t0)}>Today</button>}
    </div>
  )
}

/** Things the app already knows about my day: sessions held and issues finished. */
function useFacts(memberId, date) {
  const { sessions, activity, tasks, students, issueKey, teamActions = [] } = useStore()
  return useMemo(() => {
    const studentName = (id) => students.find((s) => s.id === id)?.name ?? 'Student'
    const mySessions = sessions.filter((s) => takes(s, memberId) && s.date === date && s.status !== 'Cancelled').sort((a, b) => a.start.localeCompare(b.start))
    const closed = activity.filter((a) => a.actorId === memberId && a.field === 'status' && a.newValue === 'Done' && String(a.createdAt).slice(0, 10) === date)
    const closedIssues = [...new Set(closed.map((a) => a.taskId))].map((id) => tasks.find((t) => t.id === id)).filter(Boolean)
    const dueIssues = tasks.filter((t) => t.assigneeId === memberId && t.status !== 'Done' && t.type !== 'Epic' && t.due && t.due <= addDaysIso(date, 1))
    return {
      sessions: mySessions.map((s) => ({ ...s, label: `Session: ${studentName(s.studentId)} ${s.start}` })),
      held: mySessions.filter((s) => s.status === 'Completed').length,
      closedIssues: closedIssues.map((t) => ({ ...t, label: `${issueKey(t)} ${t.title}` })), dueIssues: dueIssues.map((t) => ({ ...t, label: `${issueKey(t)} ${t.title}` })),
      // Open actions from meeting minutes for this week.
      meetingActions: teamActions.filter((a) => a.ownerId === memberId && !['Done', 'Missed'].includes(a.status) && (!a.due || a.due <= addDaysIso(mondayOf(date), 4)))
        .map((a) => ({ ...a, label: a.action })),
    }
  }, [sessions, activity, tasks, students, issueKey, teamActions, memberId, date])
}

/** The part of the report that writes itself, without saying the same thing twice. */
function useWritten(memberId, date) {
  const { dayLists } = useStore()
  const facts = useFacts(memberId, date)
  const done = dayItems(dayLists, memberId, date).filter((i) => i.done)
  const rows = [
    ...done.map((i) => ({ id: i.id, text: i.title })),
    ...facts.sessions.filter((x) => x.status === 'Completed').map((x) => ({ id: x.id, text: x.label })),
    ...facts.closedIssues.map((x) => ({ id: x.id, text: x.label })),
  ]
  return rows.filter((r, i) => rows.findIndex((x) => x.text === r.text) === i)
}

function MyDay({ date, setDate }) {
  const { me, members, amOwner, dailyReports, add, update } = useStore()
  const report = dailyReports.find((r) => r.memberId === me && r.date === date)
  const facts = useFacts(me, date)
  const [summary, setSummary] = useState(report?.summary ?? '')
  const [blockers, setBlockers] = useState(report?.blockers ?? '')
  const [hours, setHours] = useState(report?.hours ?? '')
  const creating = useRef(null)

  // Reload the text boxes when the day changes.
  useEffect(() => {
    setSummary(report?.summary ?? ''); setBlockers(report?.blockers ?? ''); setHours(report?.hours ?? '') // eslint-disable-line react-hooks/set-state-in-effect
  }, [date, report?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const save = async (patch) => {
    if (report) return update('dailyReports', report.id, patch)
    if (!creating.current) creating.current = add('dailyReports', { memberId: me, date, items: [], summary: '', blockers: '', ...patch }).finally(() => { creating.current = null })
    return creating.current
  }
  const submit = () => save({ summary, blockers, hours: hours === '' ? '' : Number(hours), submittedAt: new Date().toISOString(), autoSent: false })
  const suggestions = [...facts.sessions, ...facts.dueIssues, ...facts.meetingActions]
  // What the report says without anyone typing: finished to-dos, classes held and project tasks closed.
  const written = useWritten(me, date)
  const t0 = today()
  // Everyone who may read this person's list, by the same rule the database uses.
  const row = members.find((m) => m.id === me), owner = members.find((m) => m.isOwner)
  const heads = members.filter((m) => m.id !== me && (m.id === row?.managerId || (GROWTH_TEAMS.includes(m.team) && isHead(m) && !isHead(row) && (row?.alsoTeams || []).includes(m.team))))
  const readers = ['you', ...heads.map((m) => m.name), owner?.name].filter(Boolean)

  return (
    <div className="space-y-6">
        <GivenToMe />
        <GivenByMe />
        <TodoPad suggestions={suggestions} sees={amOwner || readers.length < 2 ? 'Only you can see these.' : `Only ${readers.slice(0, -1).join(', ')} and ${readers.at(-1)} can see these.`} />

        {!amOwner && <section id="item-report" className="anim-item panel p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-xl font-bold tracking-tight text-zinc-100">{date === t0 ? 'End-of-day report' : `Report for ${dayLabel(date)}`}</h2>
            <DateNav date={date} setDate={setDate} />
          </div>
          <p className="mb-4 text-sm text-zinc-500">{report?.submittedAt ? `${report.autoSent ? 'Sent by itself' : 'Sent'} at ${timeOf(report.submittedAt)}. You can still add to it.`
            : date === t0 ? 'This writes itself as you finish to-dos, and sends itself at 8 PM Dubai time. Add anything else below.' : 'Not sent.'}</p>
          <ul className="mb-4 space-y-1.5 rounded-lg bg-zinc-800/60 p-4 text-sm" aria-label="Written for you">
            {written.length ? written.map((w) => <li key={w.id} className="flex items-start gap-2 text-zinc-200"><CheckCircle2 size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-emerald-400" /><span className="min-w-0 break-words">{w.text}</span></li>)
              : <li className="text-zinc-500">Nothing finished yet. Tick off a to-do and it appears here.</li>}
          </ul>
          <div className="space-y-3">
            <div><label className="label" htmlFor="dr-sum">Anything to add?</label>
              <textarea id="dr-sum" rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} onBlur={() => summary !== (report?.summary ?? '') && save({ summary })} className="input" placeholder="Work that was not on your list, students’ progress, ideas" /></div>
            <div><label className="label" htmlFor="dr-blk">Blockers or help needed</label>
              <textarea id="dr-blk" rows={2} value={blockers} onChange={(e) => setBlockers(e.target.value)} onBlur={() => blockers !== (report?.blockers ?? '') && save({ blockers })} className="input" placeholder="What stops you from finishing? Leave empty if nothing." /></div>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="w-32"><label className="label" htmlFor="dr-hrs">Hours worked</label>
                <input id="dr-hrs" type="number" min="0" max="24" step="0.5" value={hours} onChange={(e) => setHours(e.target.value)} onBlur={() => String(hours) !== String(report?.hours ?? '') && save({ hours: hours === '' ? '' : Number(hours) })} className="input" /></div>
              <button onClick={submit} className="btn-primary"><Send size={15} aria-hidden="true" /> {report?.submittedAt ? 'Update report' : 'Send now'}</button>
            </div>
            {report?.managerNote && (
              <div className="rounded-lg border border-brand-500/30 bg-brand-500/10 p-3 text-sm text-zinc-200">
                <p className="mb-1 flex items-center gap-1.5 text-xs font-medium text-brand-400"><MessageSquareText size={13} /> Manager's note</p>{report.managerNote}
              </div>
            )}
          </div>
        </section>}
    </div>
  )
}

const Legend = () => (
  <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-zinc-500">
    {HEAT.map(([n, l, c]) => <span key={n} className="flex items-center gap-1"><span className={`h-3 w-3 rounded-sm ${c}`} /> {l}</span>)}
  </div>
)

function Tile({ label, value, hint, icon: Icon, tone, on, onClick }) {
  const body = (<>
    <span className="flex items-center justify-between"><span className="text-[13px] text-zinc-400">{label}</span><Icon size={16} aria-hidden="true" className={tone} /></span>
    <span className="mt-2 block text-[26px] font-semibold tabular-nums tracking-tight text-zinc-100">{value}</span>
    {hint && <span className="block text-xs text-zinc-500">{hint}</span>}
  </>)
  return onClick
    ? <button type="button" aria-pressed={on} onClick={onClick} className={`anim-item panel lift block p-4 text-left ${on ? 'ring-2 ring-brand-500' : ''}`}>{body}</button>
    : <div className="anim-item panel p-4">{body}</div>
}

function TeamRow({ m, report, date }) {
  const { update, me, todoLists, dayLists, asks } = useStore()
  const facts = useFacts(m.id, date)
  const [open, setOpen] = useState(useSearchParams()[0].get('show') === m.id)
  const [note, setNote] = useState(report?.managerNote ?? '')
  const items = dayItems(dayLists, m.id, date), done = items.filter((i) => i.done)
  const list = latestList(todoLists, m.id), p = list ? progress(list.lines) : { total: 0, done: 0 }
  const assigned = asks.filter((a) => a.memberId === m.id && !a.doneAt).sort(byDue)
  const pct = p.total ? Math.round((p.done / p.total) * 100) : null
  const any = report || items.length > 0 || p.total > 0
  const status = report?.submittedAt ? { t: `${report.autoSent ? 'Sent by itself' : 'Sent'} ${timeOf(report.submittedAt)}`, c: 'bg-emerald-500/10 text-emerald-400' }
    : any ? { t: 'Not sent yet', c: 'bg-amber-500/10 text-amber-400' } : { t: 'Nothing yet', c: 'bg-zinc-800 text-zinc-400' }
  return (
    <>
      <tr id={`item-${m.id}`} onClick={() => setOpen((o) => !o)} className="cursor-pointer border-t border-zinc-800 hover:bg-white/[0.03]">
        <td className="stack-main py-3 pl-4 pr-2"><div className="flex items-center gap-2.5"><Avatar name={m.name} /><div><button type="button" aria-expanded={open} className="block min-h-6 text-left text-sm font-medium text-zinc-200 hover:underline">{m.name}</button><p className="text-xs text-zinc-500">{m.role}</p></div></div></td>
        <td data-label="Report" className="px-2"><span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${status.c}`}>{status.t}</span></td>
        <td data-label="Finished" className="px-2 text-sm tabular-nums text-zinc-300">{done.length || '–'}</td>
        <td data-label="Their list" className="w-40 px-2">
          {pct == null ? !assigned.length && <span className="text-xs text-zinc-500">–</span> : (
            <div className="flex items-center gap-2"><div className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-800"><div className="h-full rounded-full bg-brand-500" style={{ width: `${pct}%` }} /></div><span className="whitespace-nowrap text-right text-xs tabular-nums text-zinc-300">{p.done} of {p.total}</span></div>
          )}
          {assigned.length > 0 && <span className="block whitespace-nowrap text-xs text-zinc-300">{assigned.length} assigned</span>}
        </td>
        <td data-label="Sessions" className={`px-2 text-sm tabular-nums text-zinc-300 ${facts.sessions.length ? '' : 'stack-blank'}`}>{facts.sessions.length ? `${facts.held}/${facts.sessions.length}` : '–'}</td>
        <td data-label="Hours" className={`px-2 text-sm tabular-nums text-zinc-300 ${report?.hours !== '' && report?.hours != null ? '' : 'stack-blank'}`}>{report?.hours !== '' && report?.hours != null ? `${report.hours}h` : '–'}</td>
        <td className="pr-4 pl-2">{blockerOf(report) ? <span className="flex items-center gap-1 text-xs text-rose-400"><AlertTriangle size={13} /> Blocker</span> : report?.reviewedAt ? <span className="flex items-center gap-1 text-xs text-zinc-500"><Check size={13} /> Reviewed</span> : null}</td>
      </tr>
      {open && (
        <tr className="bg-zinc-900/40"><td colSpan={7} className="px-4 pb-4 pt-1">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-4">
              <StillAssigned asks={assigned} />
              <div><h3 className="mb-1.5 text-sm font-semibold text-zinc-200">Finished that day</h3>
                <ul className="space-y-1">
                  {done.map((i) => <li key={i.id} className="flex items-start gap-2 text-sm text-zinc-300"><CheckCircle2 size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-emerald-400" />{i.title}</li>)}
                  {!done.length && <li className="text-sm text-zinc-500">Nothing ticked off.</li>}
                </ul></div>
              {p.total > 0 && <div><h3 className="mb-1.5 text-sm font-semibold text-zinc-200">{list.title}</h3><Outline lines={list.lines} /></div>}
            </div>
            {!report ? <p className="text-sm text-zinc-500">No report sent yet.</p> : <div className="space-y-2 text-sm">
              {report.summary && <p className="text-zinc-300"><span className="text-xs font-medium text-zinc-500">Added: </span>{report.summary}</p>}
              {blockerOf(report) && <p className="text-rose-300"><span className="text-xs font-medium text-zinc-500">Blockers: </span>{report.blockers}</p>}
              <textarea aria-label="Note to them (optional)" rows={2} value={note} onChange={(e) => setNote(e.target.value)} onClick={(e) => e.stopPropagation()} placeholder="Note to them (optional)" className="input" />
              <button onClick={(e) => { e.stopPropagation(); update('dailyReports', report.id, { managerNote: note, reviewerId: me, reviewedAt: new Date().toISOString() }) }} className="btn-primary"><Check size={15} /> {report.reviewedAt ? 'Save note' : 'Mark reviewed'}</button>
            </div>}
          </div>
        </td></tr>
      )}
    </>
  )
}

function TeamView({ date, setDate }) {
  const { me, members, dailyReports, dayLists, amOwner, seesDay } = useStore()
  const [who, setWho] = useState('all')
  const [only, setOnly] = useState('')
  const mine = members.filter((m) => m.id !== me && seesDay(m.id))
  const people = mine.filter((m) => who === 'all' || (who === 'trainers' ? isTrainer(m) : !m.managerId))
  const ids = new Set(people.map((p) => p.id))
  const dayReports = dailyReports.filter((r) => r.date === date && ids.has(r.memberId))
  const sent = dayReports.filter((r) => r.submittedAt)
  const rows = people.filter((m) => { const r = dayReports.find((x) => x.memberId === m.id); return only === 'unsent' ? !r?.submittedAt : only === 'blockers' ? blockerOf(r) : true })
  const total = (d) => people.reduce((n, m) => n + finishedOn(dayLists, m.id, d), 0)
  const days = lastDays(date, 14).filter((d) => !isWeekend(d))
  const trend = days.map((d) => {
    const rs = dailyReports.filter((r) => r.date === d && ids.has(r.memberId))
    return { d, n: total(d), sent: rs.filter((r) => r.submittedAt).length }
  })
  const most = Math.max(1, ...trend.map((t) => t.n))
  const ranked = people.map((m) => ({ m, ...periodStats(dailyReports, dayLists, m.id, days) }))

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <DateNav date={date} setDate={setDate} />
        {amOwner && <Pills label="Who" value={who} onChange={setWho} options={[['all', 'Everyone'], ['heads', 'Report to me'], ['trainers', 'Trainers']]} />}
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Tile label="Reports sent" value={`${sent.length}/${people.length}`} hint={`${people.length - sent.length} still to send. ${only === 'unsent' ? 'Showing only them.' : 'Click to see who.'}`} on={only === 'unsent'} onClick={() => setOnly(only === 'unsent' ? '' : 'unsent')} icon={Send} tone="text-brand-400" />
        <Tile label="To-dos finished" value={total(date)} hint={date === today() ? 'So far today' : 'That day'} icon={ListChecks} tone="text-emerald-400" />
        <Tile label="Blockers" value={dayReports.filter((r) => blockerOf(r)).length} hint={only === 'blockers' ? 'Showing only these people.' : 'Click to see who.'} on={only === 'blockers'} onClick={() => setOnly(only === 'blockers' ? '' : 'blockers')} icon={AlertTriangle} tone="text-rose-400" />
        <Tile label="Hours logged" value={dayReports.reduce((n, r) => n + (Number(r.hours) || 0), 0)} hint="From sent reports" icon={Clock} tone="text-amber-400" />
      </div>

      <section className="anim-item panel overflow-x-auto">
        <div className="flex flex-wrap items-center justify-between gap-x-4 p-5 pb-3"><h2 className="font-display text-base font-bold tracking-tight text-zinc-100">{dayLabel(date)}</h2><p className="text-xs text-zinc-500">Click a row to see the list and leave a note</p></div>
        {people.length === 0 ? <div className="p-5 pt-0"><EmptyState text="Nobody here yet. Choose who sees a person’s day on the Team page." /></div> : (
          <table className="stack-table w-full min-w-[760px] text-left">
            <thead><tr className="text-xs text-zinc-500"><th className="pb-2 pl-4 font-medium">Person</th><th className="px-2 pb-2 font-medium">Report</th><th className="px-2 pb-2 font-medium">Finished</th><th className="px-2 pb-2 font-medium">Their list</th><th className="px-2 pb-2 font-medium">Sessions</th><th className="px-2 pb-2 font-medium">Hours</th><th className="pb-2 pr-4 pl-2 font-medium"><span className="sr-only">Notes</span></th></tr></thead>
            <tbody>{rows.length === 0 && <tr className="border-t border-zinc-800"><td colSpan={7} className="p-4 text-sm text-zinc-500">{only === 'unsent' ? 'Everyone has sent their report.' : 'Nobody has a blocker that day.'} <button type="button" onClick={() => setOnly('')} className="min-h-6 font-medium text-brand-400 underline underline-offset-4">Show everyone</button></td></tr>}{rows.map((m) => <TeamRow key={m.id + date} m={m} date={date} report={dailyReports.find((r) => r.memberId === m.id && r.date === date)} />)}</tbody>
          </table>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-5">
        <section className="anim-item panel p-5 lg:col-span-3">
          <h2 className="font-display text-base font-bold tracking-tight text-zinc-100">Finished to-dos, last 2 weeks</h2>
          <p className="mb-4 text-xs text-zinc-500">How many each person ticked off, per working day</p>
          <div className="overflow-x-auto">
            <table className="w-full border-separate border-spacing-1">
              <thead><tr><th><span className="sr-only">Person</span></th>{days.map((d) => <th key={d} className="text-[10px] font-normal text-zinc-500">{new Date(d + 'T00:00:00').toLocaleDateString(undefined, { day: 'numeric' })}</th>)}<th className="pl-2 text-right text-[11px] font-medium text-zinc-500">Total</th></tr></thead>
              <tbody>
                {ranked.map(({ m, done, sent: n }) => (
                  <tr key={m.id}>
                    <td className="whitespace-nowrap pr-2 text-xs text-zinc-300">{m.name}</td>
                    {days.map((d) => {
                      const r = dailyReports.find((x) => x.memberId === m.id && x.date === d), p = finishedOn(dayLists, m.id, d)
                      return <td key={d}><button onClick={() => setDate(d)} title={`${m.name}, ${dayLabel(d)}: ${p} finished${r && !r.submittedAt ? ' (not sent)' : ''}`} className={`block h-6 w-full min-w-5 rounded ${heatCell(p)} ${d === date ? 'ring-2 ring-brand-400' : ''} hover:opacity-80`} /></td>
                    })}
                    <td className="pl-2 text-right text-xs font-semibold tabular-nums text-zinc-200" title={`${n} reports sent`}>{done}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Legend />
        </section>

        <section className="anim-item panel p-5 lg:col-span-2">
          <h2 className="font-display text-base font-bold tracking-tight text-zinc-100">Whole team by day</h2>
          <p className="mb-4 text-xs text-zinc-500">To-dos finished</p>
          <div className="flex h-40 items-end gap-1.5">
            {trend.map((t) => (
              <button type="button" key={t.d} onClick={() => setDate(t.d)} aria-label={`Show ${dayLabel(t.d)}, ${t.n} finished`} className="group relative flex h-full flex-1 flex-col justify-end">
                <span className={`block w-full rounded-t ${t.d === date ? 'bg-brand-500' : 'bg-zinc-600'} transition group-hover:bg-brand-500`} style={{ height: `${Math.max((t.n / most) * 100, 2)}%` }} />
                <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-zinc-100 px-2 py-1 text-[11px] text-zinc-900 shadow group-hover:block">{fmtDate(t.d)}: {t.n} finished, {t.sent} reports sent</span>
              </button>
            ))}
          </div>
          <div className="mt-2 flex justify-between text-[11px] text-zinc-500"><span>{fmtDate(days[0])}</span><span>{fmtDate(days[days.length - 1])}</span></div>
        </section>
      </div>
    </div>
  )
}

export default function Daily() {
  const { me, members, seesDay, amOwner } = useStore()
  const [params, setParams] = useSearchParams()
  const leads = members.some((m) => m.id !== me && seesDay(m.id))
  const view = leads && params.get('view') === 'team' ? 'team' : 'me'
  const asked = params.get('date') || ''
  const [date, setDate] = useState(/^\d{4}-\d{2}-\d{2}$/.test(asked) && asked <= today() ? asked : today())
  return (
    <>
      <PageHeader title="My day" subtitle={amOwner ? 'Your to-dos, and how everyone’s day is going.' : 'Your to-dos and your end-of-day report.'}
        action={leads && (
          <SegmentedControl label="Whose day" value={view} onChange={(v) => setParams(v === 'team' ? { view: 'team' } : {})}>
            <SegmentedControlItem value="me" label="My day" icon={<CalendarCheck size={15} />} />
            <SegmentedControlItem value="team" label="Team" icon={<Users size={15} />} />
          </SegmentedControl>
        )} />
      {view === 'team' ? <TeamView date={date} setDate={setDate} /> : <MyDay date={date} setDate={setDate} />}
    </>
  )
}
