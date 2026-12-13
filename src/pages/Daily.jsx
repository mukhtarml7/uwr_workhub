// Daily plan and report: everyone plans their to-dos, ticks them off and sends a short report.
// Managers (admin, ops admin) get a team view with completion, blockers and a 14-day trend.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Plus, Trash2, Send, CheckCircle2, Circle, AlertTriangle, CalendarCheck, ListChecks, Sparkles, Users, Check, MessageSquareText, Clock } from 'lucide-react'
import { useStore } from '../data/store'
import { Avatar, PageHeader, EmptyState } from '../components/ui'
import { today, addDaysIso, fmtDate } from '../data/dates'
import { newItem, reportScore, scoreWord, scoreTone, heatCell, lastDays, isWeekend, periodStats } from '../data/daily'
import { isTrainer } from '../data/training'
import { celebrate } from '../data/celebrate'

const dayLabel = (iso) => new Date(iso + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' })
const timeOf = (iso) => (iso ? new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : '')

function Ring({ pct, size = 84 }) {
  const r = (size - 10) / 2, c = 2 * Math.PI * r, v = pct ?? 0
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth="8" className="stroke-zinc-800" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth="8" strokeLinecap="round" stroke="url(#dr-grad)" strokeDasharray={c} strokeDashoffset={c * (1 - v / 100)} style={{ transition: 'stroke-dashoffset .6s ease' }} />
        <defs><linearGradient id="dr-grad" x1="0" x2="1"><stop offset="0" stopColor="#6366f1" /><stop offset="1" stopColor="#a855f7" /></linearGradient></defs>
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-lg font-bold tabular-nums text-zinc-100">{pct == null ? '–' : `${pct}%`}</span>
    </div>
  )
}

function DateNav({ date, setDate }) {
  const t0 = today()
  return (
    <div className="flex items-center gap-1">
      <button className="btn h-9 w-9 justify-center border border-zinc-700 p-0 text-zinc-300 hover:bg-white/5" onClick={() => setDate(addDaysIso(date, -1))} aria-label="Previous day"><ChevronLeft size={16} /></button>
      <input type="date" value={date} max={t0} onChange={(e) => e.target.value && setDate(e.target.value)} className="input h-9 w-40" />
      <button className="btn h-9 w-9 justify-center border border-zinc-700 p-0 text-zinc-300 hover:bg-white/5 disabled:opacity-40" disabled={date >= t0} onClick={() => setDate(addDaysIso(date, 1))} aria-label="Next day"><ChevronRight size={16} /></button>
      {date !== t0 && <button className="btn h-9 border border-zinc-700 text-zinc-300 hover:bg-white/5" onClick={() => setDate(t0)}>Today</button>}
    </div>
  )
}

/** Things the app already knows about my day: sessions held and issues finished. */
function useFacts(memberId, date) {
  const { sessions, activity, tasks, students, issueKey } = useStore()
  return useMemo(() => {
    const studentName = (id) => students.find((s) => s.id === id)?.name ?? 'Student'
    const mySessions = sessions.filter((s) => s.trainerId === memberId && s.date === date && s.status !== 'Cancelled').sort((a, b) => a.start.localeCompare(b.start))
    const closed = activity.filter((a) => a.actorId === memberId && a.field === 'status' && a.newValue === 'Done' && String(a.createdAt).slice(0, 10) === date)
    const closedIssues = [...new Set(closed.map((a) => a.taskId))].map((id) => tasks.find((t) => t.id === id)).filter(Boolean)
    const dueIssues = tasks.filter((t) => t.assigneeId === memberId && t.status !== 'Done' && t.type !== 'Epic' && t.due && t.due <= addDaysIso(date, 1))
    return {
      sessions: mySessions.map((s) => ({ ...s, label: `Session: ${studentName(s.studentId)} ${s.start}` })),
      held: mySessions.filter((s) => s.status === 'Completed').length,
      closedIssues, dueIssues: dueIssues.map((t) => ({ ...t, label: `${issueKey(t)} ${t.title}` })),
    }
  }, [sessions, activity, tasks, students, issueKey, memberId, date])
}

function MyDay({ date, setDate }) {
  const { me, dailyReports, add, update } = useStore()
  const report = dailyReports.find((r) => r.memberId === me && r.date === date)
  const facts = useFacts(me, date)
  const [text, setText] = useState('')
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
  const items = report?.items ?? []
  const setItems = (next) => save({ items: next })
  const addText = (t) => { if (t.trim() && !items.some((i) => i.text === t.trim())) setItems([...items, newItem(t)]) }
  const toggle = (id) => {
    const next = items.map((i) => (i.id === id ? { ...i, done: !i.done } : i))
    setItems(next)
    if (next.length && next.every((i) => i.done) && !items.every((i) => i.done)) celebrate()
  }
  const score = reportScore(report)
  const submit = () => save({ summary, blockers, hours: hours === '' ? '' : Number(hours), submittedAt: new Date().toISOString() })
  const suggestions = [...facts.sessions, ...facts.dueIssues].filter((s) => !items.some((i) => i.text === s.label)).slice(0, 6)
  const t0 = today()
  const week = lastDays(date, 14).filter((d) => !isWeekend(d))

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <section className="anim-item panel p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-zinc-100">{date === t0 ? "Today's plan" : `Plan for ${dayLabel(date)}`}</h2>
              <p className="text-xs text-zinc-500">Add what you'll do, tick it off as you go, then send your report at the end of the day.</p>
            </div>
            <DateNav date={date} setDate={setDate} />
          </div>

          <form onSubmit={(e) => { e.preventDefault(); addText(text); setText('') }} className="mb-3 flex gap-2">
            <input value={text} onChange={(e) => setText(e.target.value)} maxLength={200} placeholder="Add a to-do, e.g. Prepare kits for Grade 6 class" className="input" />
            <button className="btn-primary shrink-0" disabled={!text.trim()}><Plus size={16} /> Add</button>
          </form>

          {suggestions.length > 0 && (
            <div className="mb-4 flex flex-wrap items-center gap-1.5">
              <span className="mr-1 flex items-center gap-1 text-xs text-zinc-500"><Sparkles size={12} /> Quick add:</span>
              {suggestions.map((s) => (
                <button key={s.id} onClick={() => addText(s.label)} className="rounded-full border border-zinc-700 px-2.5 py-1 text-xs text-zinc-300 transition hover:border-brand-500 hover:text-brand-400">+ {s.label}</button>
              ))}
            </div>
          )}

          {items.length === 0 ? <EmptyState text="No to-dos yet. Add the first one above." /> : (
            <ul className="divide-y divide-zinc-800">
              {items.map((i) => (
                <li key={i.id} className="group flex items-center gap-3 py-2.5">
                  <button onClick={() => toggle(i.id)} aria-label={i.done ? 'Mark not done' : 'Mark done'} className={i.done ? 'text-emerald-400' : 'text-zinc-500 hover:text-zinc-300'}>
                    {i.done ? <CheckCircle2 size={20} /> : <Circle size={20} />}
                  </button>
                  <span className={`flex-1 text-sm ${i.done ? 'text-zinc-500 line-through' : 'text-zinc-200'}`}>{i.text}</span>
                  <button onClick={() => setItems(items.filter((x) => x.id !== i.id))} aria-label="Remove" className="text-zinc-600 opacity-0 transition hover:text-rose-400 group-hover:opacity-100"><Trash2 size={15} /></button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="anim-item panel p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-semibold text-zinc-100">End-of-day report</h2>
            {report?.submittedAt
              ? <span className="flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-400"><Check size={13} /> Sent {timeOf(report.submittedAt)}</span>
              : <span className="rounded-full bg-zinc-800 px-2.5 py-1 text-xs text-zinc-400">Not sent yet</span>}
          </div>
          <div className="space-y-3">
            <div><label className="label" htmlFor="dr-sum">What did you achieve?</label>
              <textarea id="dr-sum" rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} onBlur={() => report && summary !== report.summary && save({ summary })} className="input" placeholder="Sessions delivered, students' progress, anything finished…" /></div>
            <div><label className="label" htmlFor="dr-blk">Blockers or help needed</label>
              <textarea id="dr-blk" rows={2} value={blockers} onChange={(e) => setBlockers(e.target.value)} onBlur={() => report && blockers !== report.blockers && save({ blockers })} className="input" placeholder="Leave empty if none" /></div>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="w-32"><label className="label" htmlFor="dr-hrs">Hours worked</label>
                <input id="dr-hrs" type="number" min="0" max="24" step="0.5" value={hours} onChange={(e) => setHours(e.target.value)} className="input" /></div>
              <button onClick={submit} className="btn-primary"><Send size={15} /> {report?.submittedAt ? 'Update report' : 'Send report'}</button>
            </div>
            {report?.managerNote && (
              <div className="rounded-xl border border-brand-500/30 bg-brand-500/10 p-3 text-sm text-zinc-200">
                <p className="mb-1 flex items-center gap-1.5 text-xs font-medium text-brand-400"><MessageSquareText size={13} /> Manager's note</p>{report.managerNote}
              </div>
            )}
          </div>
        </section>
      </div>

      <div className="space-y-6">
        <section className="anim-item panel p-5">
          <div className="flex items-center gap-4">
            <Ring pct={score.pct} />
            <div>
              <p className={`text-sm font-semibold ${scoreTone(score.pct)}`}>{scoreWord(score.pct)}</p>
              <p className="text-xs text-zinc-500">{score.done} of {score.planned} to-dos done</p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 text-center">
            <div className="rounded-xl bg-zinc-800/60 p-3"><p className="text-xl font-semibold tabular-nums text-zinc-100">{facts.held}<span className="text-sm text-zinc-500">/{facts.sessions.length}</span></p><p className="text-[11px] text-zinc-500">Sessions held</p></div>
            <div className="rounded-xl bg-zinc-800/60 p-3"><p className="text-xl font-semibold tabular-nums text-zinc-100">{facts.closedIssues.length}</p><p className="text-[11px] text-zinc-500">Issues finished</p></div>
          </div>
        </section>

        <section className="anim-item panel p-5">
          <h2 className="mb-3 text-sm font-semibold text-zinc-200">My last two weeks</h2>
          <div className="flex gap-1">
            {week.map((d) => {
              const r = dailyReports.find((x) => x.memberId === me && x.date === d), p = reportScore(r).pct
              return <button key={d} onClick={() => setDate(d)} title={`${dayLabel(d)}: ${p == null ? 'no plan' : `${p}% done`}${r?.submittedAt ? '' : r ? ' (not sent)' : ''}`}
                className={`h-9 flex-1 rounded-md ${heatCell(p)} ${d === date ? 'ring-2 ring-brand-400 ring-offset-2 ring-offset-zinc-900' : ''} transition hover:opacity-80`} />
            })}
          </div>
          <div className="mt-2 flex justify-between text-[11px] text-zinc-500"><span>{fmtDate(week[0])}</span><span>{fmtDate(week[week.length - 1])}</span></div>
          <Legend />
        </section>
      </div>
    </div>
  )
}

const Legend = () => (
  <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-zinc-500">
    <span className="flex items-center gap-1"><span className="h-3 w-3 rounded-sm bg-zinc-800" /> No plan</span>
    {[[10, '<25%'], [40, '25–49%'], [60, '50–69%'], [80, '70–89%'], [95, '90%+']].map(([p, l]) => (
      <span key={l} className="flex items-center gap-1"><span className={`h-3 w-3 rounded-sm ${heatCell(p)}`} /> {l}</span>
    ))}
  </div>
)

function Tile({ label, value, hint, icon: Icon, tone }) {
  return (
    <div className="anim-item panel p-4">
      <div className="flex items-center justify-between"><p className="text-[13px] text-zinc-400">{label}</p><Icon size={16} className={tone} /></div>
      <p className="mt-2 text-[26px] font-semibold tabular-nums tracking-tight text-zinc-100">{value}</p>
      {hint && <p className="text-xs text-zinc-500">{hint}</p>}
    </div>
  )
}

function TeamRow({ m, report, date }) {
  const { update, me } = useStore()
  const facts = useFacts(m.id, date)
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState(report?.managerNote ?? '')
  const s = reportScore(report)
  const status = report?.submittedAt ? { t: `Sent ${timeOf(report.submittedAt)}`, c: 'bg-emerald-500/10 text-emerald-400' }
    : report ? { t: 'Planned, not sent', c: 'bg-amber-500/10 text-amber-400' } : { t: 'Nothing yet', c: 'bg-zinc-800 text-zinc-400' }
  return (
    <>
      <tr onClick={() => report && setOpen((o) => !o)} className={`border-t border-zinc-800 ${report ? 'cursor-pointer hover:bg-white/[0.03]' : ''}`}>
        <td className="py-3 pl-4 pr-2"><div className="flex items-center gap-2.5"><Avatar name={m.name} /><div><p className="text-sm font-medium text-zinc-200">{m.name}</p><p className="text-xs text-zinc-500">{m.role}</p></div></div></td>
        <td className="px-2"><span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${status.c}`}>{status.t}</span></td>
        <td className="px-2 text-sm tabular-nums text-zinc-300">{s.planned ? `${s.done}/${s.planned}` : '–'}</td>
        <td className="w-40 px-2">
          {s.pct == null ? <span className="text-xs text-zinc-500">–</span> : (
            <div className="flex items-center gap-2"><div className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-800"><div className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500" style={{ width: `${s.pct}%` }} /></div><span className={`w-9 text-right text-xs font-semibold tabular-nums ${scoreTone(s.pct)}`}>{s.pct}%</span></div>
          )}
        </td>
        <td className="px-2 text-sm tabular-nums text-zinc-300">{facts.sessions.length ? `${facts.held}/${facts.sessions.length}` : '–'}</td>
        <td className="px-2 text-sm tabular-nums text-zinc-300">{report?.hours !== '' && report?.hours != null ? `${report.hours}h` : '–'}</td>
        <td className="pr-4 pl-2">{report?.blockers?.trim() ? <span className="flex items-center gap-1 text-xs text-rose-400"><AlertTriangle size={13} /> Blocker</span> : report?.reviewedAt ? <span className="flex items-center gap-1 text-xs text-zinc-500"><Check size={13} /> Reviewed</span> : null}</td>
      </tr>
      {open && report && (
        <tr className="bg-zinc-900/40"><td colSpan={7} className="px-4 pb-4 pt-1">
          <div className="grid gap-4 md:grid-cols-2">
            <ul className="space-y-1.5">
              {report.items.map((i) => <li key={i.id} className="flex items-center gap-2 text-sm">{i.done ? <CheckCircle2 size={16} className="text-emerald-400" /> : <Circle size={16} className="text-zinc-500" />}<span className={i.done ? 'text-zinc-300' : 'text-zinc-500'}>{i.text}</span></li>)}
            </ul>
            <div className="space-y-2 text-sm">
              {report.summary && <p className="text-zinc-300"><span className="text-xs font-medium text-zinc-500">Achieved: </span>{report.summary}</p>}
              {report.blockers && <p className="text-rose-300"><span className="text-xs font-medium text-zinc-500">Blockers: </span>{report.blockers}</p>}
              <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} onClick={(e) => e.stopPropagation()} placeholder="Note to them (optional)" className="input" />
              <button onClick={(e) => { e.stopPropagation(); update('dailyReports', report.id, { managerNote: note, reviewerId: me, reviewedAt: new Date().toISOString() }) }} className="btn-primary"><Check size={15} /> {report.reviewedAt ? 'Save note' : 'Mark reviewed'}</button>
            </div>
          </div>
        </td></tr>
      )}
    </>
  )
}

function TeamView({ date, setDate }) {
  const { members, dailyReports } = useStore()
  const [who, setWho] = useState('trainers')
  const people = members.filter((m) => (who === 'trainers' ? isTrainer(m) : true) || dailyReports.some((r) => r.memberId === m.id && r.date === date))
  const ids = new Set(people.map((p) => p.id))
  const dayReports = dailyReports.filter((r) => r.date === date && ids.has(r.memberId))
  const sent = dayReports.filter((r) => r.submittedAt)
  const planned = dayReports.reduce((n, r) => n + r.items.length, 0)
  const done = dayReports.reduce((n, r) => n + r.items.filter((i) => i.done).length, 0)
  const days = lastDays(date, 14).filter((d) => !isWeekend(d))
  const trend = days.map((d) => {
    const rs = dailyReports.filter((r) => r.date === d && ids.has(r.memberId))
    const p = rs.reduce((n, r) => n + r.items.length, 0), dn = rs.reduce((n, r) => n + r.items.filter((i) => i.done).length, 0)
    return { d, pct: p ? Math.round((dn / p) * 100) : null, sent: rs.filter((r) => r.submittedAt).length }
  })
  const ranked = people.map((m) => ({ m, ...periodStats(dailyReports, m.id, days) }))

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <DateNav date={date} setDate={setDate} />
        <div className="flex rounded-lg border border-zinc-700 p-0.5 text-sm">
          {[['trainers', 'Trainers'], ['all', 'Everyone']].map(([k, l]) => <button key={k} onClick={() => setWho(k)} className={`rounded-md px-3 py-1.5 ${who === k ? 'bg-zinc-800 font-medium text-zinc-100' : 'text-zinc-400'}`}>{l}</button>)}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Tile label="Reports sent" value={`${sent.length}/${people.length}`} hint={`${people.length - sent.length} still to send`} icon={Send} tone="text-brand-400" />
        <Tile label="Team completion" value={planned ? `${Math.round((done / planned) * 100)}%` : '–'} hint={`${done} of ${planned} to-dos done`} icon={ListChecks} tone="text-emerald-400" />
        <Tile label="Blockers" value={dayReports.filter((r) => r.blockers?.trim()).length} hint="Open a row to read them" icon={AlertTriangle} tone="text-rose-400" />
        <Tile label="Hours logged" value={dayReports.reduce((n, r) => n + (Number(r.hours) || 0), 0)} hint="From sent reports" icon={Clock} tone="text-amber-400" />
      </div>

      <section className="anim-item panel overflow-x-auto">
        <div className="flex items-center justify-between p-5 pb-3"><h2 className="text-sm font-semibold text-zinc-200">{dayLabel(date)}</h2><p className="text-xs text-zinc-500">Click a row to see the to-dos and leave a note</p></div>
        {people.length === 0 ? <div className="p-5 pt-0"><EmptyState text="No trainers yet. Tick 'Also takes training sessions?' on people under Team." /></div> : (
          <table className="w-full min-w-[760px] text-left">
            <thead><tr className="text-xs text-zinc-500"><th className="pb-2 pl-4 font-medium">Person</th><th className="px-2 pb-2 font-medium">Report</th><th className="px-2 pb-2 font-medium">Done</th><th className="px-2 pb-2 font-medium">Completion</th><th className="px-2 pb-2 font-medium">Sessions</th><th className="px-2 pb-2 font-medium">Hours</th><th className="pb-2 pr-4 pl-2 font-medium" /></tr></thead>
            <tbody>{people.map((m) => <TeamRow key={m.id + date} m={m} date={date} report={dailyReports.find((r) => r.memberId === m.id && r.date === date)} />)}</tbody>
          </table>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-5">
        <section className="anim-item panel p-5 lg:col-span-3">
          <h2 className="text-sm font-semibold text-zinc-200">Productivity, last 2 weeks</h2>
          <p className="mb-4 text-xs text-zinc-500">Share of planned to-dos each person finished, per working day</p>
          <div className="overflow-x-auto">
            <table className="w-full border-separate border-spacing-1">
              <thead><tr><th />{days.map((d) => <th key={d} className="text-[10px] font-normal text-zinc-500">{new Date(d + 'T00:00:00').toLocaleDateString(undefined, { day: 'numeric' })}</th>)}<th className="pl-2 text-right text-[11px] font-medium text-zinc-500">Avg</th></tr></thead>
              <tbody>
                {ranked.map(({ m, pct, sent: n }) => (
                  <tr key={m.id}>
                    <td className="whitespace-nowrap pr-2 text-xs text-zinc-300">{m.name}</td>
                    {days.map((d) => {
                      const r = dailyReports.find((x) => x.memberId === m.id && x.date === d), p = reportScore(r).pct
                      return <td key={d}><button onClick={() => setDate(d)} title={`${m.name}, ${dayLabel(d)}: ${p == null ? 'no plan' : `${p}% done`}${r && !r.submittedAt ? ' (not sent)' : ''}`} className={`block h-6 w-full min-w-5 rounded ${heatCell(p)} ${d === date ? 'ring-2 ring-brand-400' : ''} hover:opacity-80`} /></td>
                    })}
                    <td className={`pl-2 text-right text-xs font-semibold tabular-nums ${scoreTone(pct)}`} title={`${n} reports sent`}>{pct == null ? '–' : `${pct}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Legend />
        </section>

        <section className="anim-item panel p-5 lg:col-span-2">
          <h2 className="text-sm font-semibold text-zinc-200">Team completion by day</h2>
          <p className="mb-4 text-xs text-zinc-500">All planned to-dos, % done</p>
          <div className="flex h-40 items-end gap-1.5">
            {trend.map((t) => (
              <div key={t.d} className="group relative flex h-full flex-1 flex-col justify-end">
                <div className={`rounded-t ${t.d === date ? 'bg-violet-500' : 'bg-indigo-400'} transition group-hover:bg-violet-500`} style={{ height: `${Math.max(t.pct ?? 0, 2)}%` }} />
                <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-zinc-100 px-2 py-1 text-[11px] text-zinc-900 shadow group-hover:block">{fmtDate(t.d)}: {t.pct == null ? 'no plans' : `${t.pct}%`} · {t.sent} sent</span>
              </div>
            ))}
          </div>
          <div className="mt-2 flex justify-between text-[11px] text-zinc-500"><span>{fmtDate(days[0])}</span><span>{fmtDate(days[days.length - 1])}</span></div>
        </section>
      </div>
    </div>
  )
}

export default function Daily() {
  const { isOps } = useStore()
  const [params, setParams] = useSearchParams()
  const view = isOps && params.get('view') === 'team' ? 'team' : 'me'
  const [date, setDate] = useState(today())
  return (
    <>
      <PageHeader title="Daily report" subtitle="Plan the day, tick off to-dos, send a short report. Managers see the whole team."
        action={isOps && (
          <div className="flex rounded-xl border border-zinc-700 bg-zinc-900 p-1 text-sm">
            <button onClick={() => setParams({})} className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 ${view === 'me' ? 'bg-gradient-to-r from-indigo-500 to-violet-500 font-medium text-snow' : 'text-zinc-400'}`}><CalendarCheck size={15} /> My day</button>
            <button onClick={() => setParams({ view: 'team' })} className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 ${view === 'team' ? 'bg-gradient-to-r from-indigo-500 to-violet-500 font-medium text-snow' : 'text-zinc-400'}`}><Users size={15} /> Team</button>
          </div>
        )} />
      {view === 'team' ? <TeamView date={date} setDate={setDate} /> : <MyDay date={date} setDate={setDate} />}
      {!isOps && <p className="mt-6 text-xs text-zinc-500">Your manager can see your plan and report.</p>}
    </>
  )
}
