// Performance: a trainer sees what they did, the points they lost and why, and what parents say. Whoever leads trainers sees them all,
// fills in the weekly check and reads the ratings. The numbers come from wh_performance in the database, the points from data/performance.js.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowRight, CalendarCheck, Check, CheckCircle2, ClipboardCheck, ListChecks, Mail, Rocket, Star, Trophy, TrendingDown, TrendingUp, Minus } from 'lucide-react'
import { useStore } from '../data/store'
import { supabase } from '../data/supabase'
import { connectGoogle, ratingCall } from '../data/google'
import { Avatar, EmptyState, PageHeader, Pills, Ring } from '../components/ui'
import { Bar, MonthNav, Stat } from '../components/growth'
import { addDaysIso, fmtDate, fmtDay, mondayOf, toIso } from '../data/dates'
import { monthStart, nextMonth } from '../data/growth'
import { checkWeek, demoFacts, discipline, doneShare, isLow, nextSteps, QUESTIONS, ratersOf, score, stars, taughtIn, teaches } from '../data/performance'
import { isTrainer } from '../data/training'

const TREND = { Better: [TrendingUp, 'text-emerald-400'], Same: [Minus, 'text-zinc-400'], Slipping: [TrendingDown, 'text-amber-400'] }
const H2 = 'font-display text-lg font-bold tracking-tight text-zinc-100'
const pct = (n) => (n == null ? '–' : `${n}%`)
const dayOf = (iso) => (iso ? toIso(new Date(iso)) : '')

/** The numbers of everybody I may see, for one month: [{ memberId, month, week, lastWeek }]. */
function usePerformance(month) {
  const store = useStore(), { live, me, rates, previewing, checks, ratings, sessions, trials, asks } = store
  const [got, setGot] = useState({ rows: null, error: '' })
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('wh_performance', { p_month: month })
    setGot({ month, rows: data ?? [], error: error ? 'The numbers could not be loaded. Refresh the page to try again.' : '' })
  }, [month])
  // Counted again when something it counts has changed, once it has been quiet for a moment.
  useEffect(() => { if (!live) return undefined; const t = setTimeout(load, 300); return () => clearTimeout(t) }, [live, load, checks, ratings, sessions, trials, asks])
  const demo = useMemo(() => {
    if (live) return null
    const end = addDaysIso(nextMonth(month), -1), week = mondayOf()
    return store.members.filter((m) => (m.id === me && isTrainer(m)) || (rates(m.id) && teaches(m, store.demoDb))).sort((a, b) => a.name.localeCompare(b.name))
      .map((m) => ({ memberId: m.id, month: demoFacts(store.demoDb, m.id, month, end), week: demoFacts(store.demoDb, m.id, week, addDaysIso(week, 6)), lastWeek: demoFacts(store.demoDb, m.id, addDaysIso(week, -7), addDaysIso(week, -1)) }))
  }, [live, month, store, me, rates])
  if (!live) return { rows: demo, error: '' }
  // In a preview the answer is still the owner's: keep what the previewed person would get.
  return { rows: got.month === month && got.rows ? got.rows.filter((r) => !previewing || r.memberId === me || rates(r.memberId)) : null, error: got.error }
}

/** What parents say about one person. The trainer's own comes without names from the database. */
function useSummary(id) {
  const { live, me, previewing, ratingsOf } = useStore()
  const own = live && !previewing && id === me
  const [mine, setMine] = useState(null)
  useEffect(() => { if (own) supabase.rpc('wh_my_ratings').then(({ data }) => setMine(data ?? { n: 0 })) }, [own])
  return own ? mine ?? { n: 0 } : ratingsOf(id)
}

export const Stars = ({ n, size = 15 }) => (
  <span className="inline-flex items-center gap-1" role="img" aria-label={`${n} of 5 stars`}>
    <span className="font-semibold tabular-nums text-zinc-100">{Number(n).toFixed(1)}</span>
    <span className="inline-flex" aria-hidden="true">{[1, 2, 3, 4, 5].map((i) => <Star key={i} size={size} className={i <= Math.round(n) ? 'fill-sun text-sun' : 'text-zinc-600'} />)}</span>
  </span>
)

const PartRow = ({ p }) => (
  <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 py-2.5 text-sm">
    <span className="text-zinc-200">{p.label}<span className="block text-xs text-zinc-500">{p.says}</span></span>
    <span className="tabular-nums text-zinc-400">{p.got == null ? 'Not counted yet' : <><span className="font-semibold text-zinc-100">{p.got}</span> of {p.max}</>}</span>
    {p.got != null && <span className="col-span-2"><Bar pct={(p.got / p.max) * 100} tone={p.got / p.max < 0.6 ? 'bg-amber-500' : 'bg-brand-500'} /></span>}
  </li>
)

function Checks({ checks }) {
  const { memberName } = useStore()
  if (!checks.length) return <p className="mt-2 text-sm text-zinc-500">No weekly check yet.</p>
  return (
    <ul className="mt-2 divide-y divide-zinc-800">
      {checks.slice(0, 6).map((c) => { const [Icon, tone] = TREND[c.trend] ?? TREND.Same; return (
        <li key={c.id} id={`item-${c.id}`} className="py-2.5 text-sm">
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1"><span className="font-medium text-zinc-200">Week of {fmtDate(c.weekStart)}</span><span className="tabular-nums text-zinc-100"><strong>{c.work}</strong> of 5</span><span className={`inline-flex items-center gap-1 ${tone}`}><Icon size={14} aria-hidden="true" />{c.trend}</span><span className="text-xs text-zinc-500">{memberName(c.byId)}</span></span>
          {c.note && <span className="mt-0.5 block text-zinc-400">{c.note}</span>}
        </li>
      ) })}
    </ul>
  )
}

/** Everything about one trainer. `own`: they are looking at themselves. */
function Person({ row, own, month }) {
  const { checks: all } = useStore()
  const checks = all.filter((c) => c.memberId === row.memberId).sort((a, b) => b.weekStart.localeCompare(a.weekStart))
  const said = useSummary(row.memberId), f = row.month, d = discipline(f), todo = doneShare(f.todos), now = month === monthStart()
  const steps = now ? nextSteps(row, { check: checks[0], ratings: said }) : [], total = score(f)
  const starts = f.since > month
  return (
    <div className="grid gap-5">
      <div className="stat-grid grid grid-cols-2 gap-4 lg:grid-cols-3 2xl:grid-cols-6">
        {now && <Stat label="Classes this week" value={row.week.classes} hint={`${row.week.booked} booked, ${row.week.hours} hours done`} icon={CalendarCheck} tone="text-brand-400" to={own ? '/sessions' : `/sessions?trainer=${row.memberId}`} />}
        <Stat label="Classes this month" value={f.classes} hint={`${f.booked} booked, ${f.hours} hours done`} icon={CalendarCheck} tone="text-sky-400" />
        <Stat label="To-dos finished" value={pct(todo)} hint={todo == null ? 'None due this month' : `${f.todos.done} done, ${f.todos.open} past the date`} icon={ListChecks} tone="text-amber-400" to={own ? '/daily' : undefined} />
        <Stat label="Competitions" value={f.competitions} hint="Coached this month or coming up" icon={Trophy} tone="text-violet-400" to="/competitions" />
        <Stat label="Trials that joined" value={f.trials.joined} hint={`of ${f.trials.taught} taught in 3 months`} icon={Rocket} tone="text-rose-400" />
        <Stat label="Rating from parents" value={f.parents.avg == null ? '–' : Number(f.parents.avg).toFixed(1)} hint={f.parents.avg == null ? `${f.parents.n} of the 3 answers it needs` : `${f.parents.n} answers in 3 months`} icon={Star} tone="text-amber-400" />
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-2">
        <div className="grid gap-5">
        <section aria-labelledby="pf-points" className="anim-item panel p-5">
          <div className="flex items-start justify-between gap-4">
            <div><h2 id="pf-points" className={H2}>Reports and discipline</h2>
              <p className="text-sm text-zinc-500">{starts ? `Points count from ${fmtDay(f.since)}.` : 'On the same day gives every point, late gives half, missing gives none.'}</p></div>
            {d.of > 0 && <Ring pct={(d.got / d.of) * 100} size={64} label={`${d.got} of ${d.of} points`}><span className="text-sm">{d.got}</span></Ring>}
          </div>
          {d.of > 0 && <p className="mt-1 text-sm text-zinc-300"><strong className="tabular-nums text-zinc-100">{d.got}</strong> of {d.of} points this month</p>}
          <ul className="mt-2 divide-y divide-zinc-800">{d.parts.map((p) => <PartRow key={p.key} p={p} />)}</ul>
          {d.lost.length > 0 ? (
            <div className="mt-3 rounded-lg bg-sun/20 p-3.5">
              <h3 className="text-sm font-semibold text-zinc-100">Points lost</h3>
              <ul className="mt-1 space-y-1 text-sm text-zinc-200">{d.lost.map((l) => <li key={l.key} className="flex justify-between gap-4"><span>{l.text}</span><span className="tabular-nums font-semibold">−{l.points}</span></li>)}</ul>
              {f.reports.open.length > 0 && <ul className="mt-2 flex flex-wrap gap-1.5">{f.reports.open.slice(0, 12).map((o) => <li key={o.id + o.date}><Link to={o.to} className="inline-flex min-h-7 items-center rounded-full bg-zinc-900 px-3 text-xs font-medium text-zinc-100 underline-offset-2 hover:underline">{own ? 'Send' : 'Missing'}: {fmtDate(o.date)}</Link></li>)}</ul>}
            </div>
          ) : d.of > 0 && <p className="mt-3 flex items-center gap-2 text-sm font-semibold text-emerald-400"><CheckCircle2 size={17} aria-hidden="true" /> No points lost this month</p>}
        </section>
        {!own && <section aria-labelledby="pf-score" className="anim-item panel p-5">
          <div className="flex items-start justify-between gap-4"><div><h2 id="pf-score" className={H2}>Score of the month</h2><p className="text-sm text-zinc-500">Still being tested, so only managers see it. Parts without numbers are left out.</p></div>
            {total.total != null && <Ring pct={total.total} size={64} label={`${total.total} of 100`}><span className="text-sm">{total.total}</span></Ring>}</div>
          <ul className="mt-2 divide-y divide-zinc-800">{total.parts.map((p) => <PartRow key={p.key} p={p} />)}</ul>
        </section>}
        </div>

        <div className="grid gap-5">
          {now && <section aria-labelledby="pf-next" className="anim-item panel p-5">
            <h2 id="pf-next" className={H2}>What to do next</h2>
            {steps.length ? <ol className="mt-2 divide-y divide-zinc-800">{steps.map((s, i) => <li key={s.text} className="flex items-start gap-3 py-2.5 text-sm text-zinc-200"><span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-500 text-xs font-semibold text-on-brand">{i + 1}</span><span>{s.text}{s.to && own && <Link to={s.to} className="ml-2 inline-flex min-h-6 items-center gap-1 font-medium text-brand-400 underline underline-offset-4">Open <ArrowRight size={13} aria-hidden="true" /></Link>}</span></li>)}</ol>
              : <p className="mt-2 text-sm text-zinc-400">Nothing is open. Keep going like this.</p>}
          </section>}
          <section aria-labelledby="pf-checks" className="anim-item panel p-5"><h2 id="pf-checks" className={H2}>Weekly checks</h2><Checks checks={checks} /></section>
        <section aria-labelledby="pf-parents" className="anim-item panel p-5">
          <h2 id="pf-parents" className={H2}>What parents say</h2>
          {said.n < 3 ? <p className="mt-2 text-sm text-zinc-400">{said.n === 0 ? 'No answers yet.' : `${said.n} ${said.n === 1 ? 'answer' : 'answers'} so far.`} Stars and comments show here once 3 parents or schools have answered.</p> : <>
            <ul className="mt-2 divide-y divide-zinc-800">{QUESTIONS.map(([k, text]) => <li key={k} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm text-zinc-200"><span className="first-letter:uppercase">{own ? text.replace('is on', 'being on').replace('enjoys', 'enjoying').replace('takes', 'taking').replace('explains', 'explaining').replace('shows', 'showing') : text}</span><Stars n={said[k]} /></li>)}</ul>
            {said.comments.length > 0 && <ul className="mt-3 space-y-2">{said.comments.slice(0, 6).map((c, i) => <li key={i} className="rounded-lg bg-zinc-800/60 px-3.5 py-2.5 text-sm text-zinc-200">“{c}”</li>)}</ul>}
          </>}
          <p className="mt-3 text-xs text-zinc-500">Asked by email after 6 classes and at the end of a course, a competition or a program. {own ? 'Names are not shown to you.' : ''}</p>
        </section>
        </div>

      </div>
    </div>
  )
}

function Team({ rows, open }) {
  const { memberName, checks } = useStore()
  if (!rows.length) return <EmptyState text="Nobody teaches a class yet." />
  const head = ['Trainer', 'Classes, week', 'Classes, month', 'Reports missing', 'Points, reports', 'To-dos', 'Trials joined', 'Parents', 'Last check', 'Score, test']
  return (
    <section aria-label="Trainers" className="anim-item panel overflow-x-auto sm:pt-3">
      <table className="stack-table w-full min-w-[1000px] text-left text-sm">
        <thead><tr className="text-xs text-zinc-500">{head.map((h) => <th key={h} className="px-3 pb-2 font-medium first:pl-5 last:pr-5">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r) => {
          const f = r.month, d = discipline(f), s = score(f), last = checks.filter((c) => c.memberId === r.memberId).sort((a, b) => b.weekStart.localeCompare(a.weekStart))[0], name = memberName(r.memberId)
          const cells = [`${r.week.classes} of ${r.week.booked}`, f.classes, f.reports.missing || '0', d.of ? `${d.got} of ${d.of}` : '–', pct(doneShare(f.todos)), `${f.trials.joined} of ${f.trials.taught}`, f.parents.avg == null ? '–' : <Stars key="s" n={f.parents.avg} size={12} />, last ? `${last.work} of 5, ${fmtDate(last.weekStart)}` : '–', s.total ?? '–']
          return (
            <tr key={r.memberId} onClick={() => open(r.memberId)} className="cursor-pointer border-t border-zinc-800 transition hover:bg-white/[0.03]">
              <td className="stack-main py-2.5 pl-5 pr-3"><button type="button" className="flex min-h-8 items-center gap-2 text-left font-medium text-zinc-200 hover:underline"><Avatar name={name} size="h-7 w-7" />{name}</button></td>
              {cells.map((c, i) => <td key={head[i + 1]} data-label={head[i + 1]} className={`px-3 py-2.5 tabular-nums last:pr-5 ${i === 2 && f.reports.missing ? 'font-semibold text-rose-400' : i === 8 ? 'font-semibold text-zinc-100' : 'text-zinc-300'}`}>{c}</td>)}
            </tr>
          )
        })}</tbody>
      </table>
    </section>
  )
}

function CheckForm({ row, week, facts, check, waitingFor }) {
  const { memberName, add, update } = useStore()
  const [f, setF] = useState(null), [saved, setSaved] = useState(false), [open, setOpen] = useState(!waitingFor)
  const name = memberName(row.memberId), v = f ?? { work: check?.work ?? 0, trend: check?.trend ?? 'Same', note: check?.note ?? '' }
  const set = (patch) => { setSaved(false); setF({ ...v, ...patch }) }
  const needs = v.work > 0 && v.work <= 2 && !v.note.trim()
  const save = async (e) => {
    e.preventDefault()
    const ok = check ? await update('checks', check.id, { ...v, note: v.note.trim() }) : await add('checks', { memberId: row.memberId, weekStart: week, ...v, note: v.note.trim() })
    if (ok) { setF(null); setSaved(true) }
  }
  const says = [`${facts.classes} of ${facts.booked} classes done`, facts.reports.missing ? `${facts.reports.missing} ${facts.reports.missing === 1 ? 'report' : 'reports'} missing` : facts.reports.due ? 'every report in' : '', facts.reports.late ? `${facts.reports.late} late` : '', facts.todos.done + facts.todos.open ? `${doneShare(facts.todos)}% of to-dos done` : ''].filter(Boolean).join(', ')
  return (
    <li className="anim-item panel p-5" {...(f && { 'data-unsaved': true })}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3"><Avatar name={name} size="h-9 w-9" /><div><h3 className="font-medium text-zinc-100">{name}</h3><p className="text-sm text-zinc-500">{says}</p></div></div>
        {check && !f && <span role="status" className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-400"><Check size={16} aria-hidden="true" /> {saved ? 'Saved' : 'Done'}, {check.work} of 5</span>}
        {!check && !open && <span className="flex items-center gap-3 text-sm text-zinc-400">{waitingFor} fills this in<button type="button" className="btn-ghost h-8 border border-white/10 px-3 text-xs" onClick={() => setOpen(true)}>Do it myself</button></span>}
      </div>
      {(open || check) && <form onSubmit={save} className="mt-4 flex flex-wrap items-end gap-x-6 gap-y-3">
        <fieldset><legend className="label">Work, 1 to 5</legend><div className="flex gap-1.5">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" aria-pressed={v.work === n} aria-label={`${n} of 5 for ${name}`} onClick={() => set({ work: n })} className={`h-9 w-9 rounded-lg border text-sm font-semibold tabular-nums ${v.work === n ? 'border-transparent bg-sun text-on-sun' : 'border-zinc-700 text-zinc-300 hover:bg-white/5'}`}>{n}</button>)}</div></fieldset>
        <div><span className="label">Compared with before</span><Pills label={`Compared with before, ${name}`} value={v.trend} onChange={(trend) => set({ trend })} options={['Better', 'Same', 'Slipping'].map((t) => [t, t])} /></div>
        <div className="min-w-60 flex-1"><label className="label" htmlFor={`ck-${row.memberId}`}>One thing to work on{v.work > 0 && v.work <= 2 ? '' : ' (optional)'}</label><input id={`ck-${row.memberId}`} className="input" maxLength={300} value={v.note} onChange={(e) => set({ note: e.target.value })} aria-describedby={needs ? `ck-why-${row.memberId}` : undefined} />
          {needs && <p id={`ck-why-${row.memberId}`} className="mt-1 text-xs text-amber-400">Write what to work on when the rating is 1 or 2.</p>}</div>
        <button type="submit" className="btn-primary" disabled={!v.work || needs || !f}>{check ? 'Save change' : 'Save'}</button>
      </form>}
    </li>
  )
}

function WeeklyChecks({ rows, week, setWeek }) {
  const { members, checks, me, memberName } = useStore()
  const list = rows.map((r) => ({ r, facts: week === mondayOf() ? r.week : r.lastWeek, check: checks.find((c) => c.memberId === r.memberId && c.weekStart === week), raters: ratersOf(members.find((m) => m.id === r.memberId) ?? {}, members) }))
    .filter((x) => x.r.memberId !== me && (taughtIn(x.facts) || x.check)).sort((a, b) => Number(b.raters.includes(me)) - Number(a.raters.includes(me)))
  const left = list.filter((x) => !x.check).length
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-4"><Pills label="Week" value={week} onChange={setWeek} options={[[mondayOf(), 'This week'], [addDaysIso(mondayOf(), -7), 'Last week']]} />
        <p role="status" className="text-sm text-zinc-400">{!list.length ? '' : left ? `${left} of ${list.length} left. The reminder comes every working day from Thursday until it is done.` : 'Every weekly check of this week is in.'}</p></div>
      {list.length ? <ul className="grid gap-4">{list.map((x) => <CheckForm key={x.r.memberId + week} row={x.r} week={week} facts={x.facts} check={x.check} waitingFor={x.raters.includes(me) ? '' : x.raters.map(memberName).join(' and ')} />)}</ul> : <EmptyState text="Nobody taught in this week, so there is nothing to check." />}
    </>
  )
}

/** Only the owner: can WorkHub send the rating emails, and from which address. */
function Sending() {
  const { live } = useStore()
  const [st, setSt] = useState(null), [note, setNote] = useState('')
  useEffect(() => { if (live) ratingCall('status').then(setSt).catch(() => setSt({ why: 'WorkHub could not check the connection.' })) }, [live])
  const sample = async () => { setNote('Sending…'); try { setNote(`Sent to ${(await ratingCall('sample')).sent}.`) } catch (e) { setNote(e.message) } }
  const connect = () => connectGoogle({ mail: true, back: '/performance?view=ratings' }).catch((e) => setNote(e.message))
  return (
    <section aria-labelledby="pf-mail" className="anim-item panel mb-5 flex flex-wrap items-center justify-between gap-4 p-5">
      <div><h2 id="pf-mail" className="flex items-center gap-2 font-medium text-zinc-100"><Mail size={17} aria-hidden="true" /> Rating emails</h2>
        <p className="mt-1 text-sm text-zinc-400">{!live ? 'On the live site these go out by themselves from your Google account.' : !st ? 'Checking…' : st.ready ? `They go out by themselves from ${st.email}, with a reminder after 3 and 7 days.` : `Not sending yet. ${st.why} Until then the links wait here.`}</p>
        {note && <p role="status" className="mt-1 text-sm text-zinc-300">{note}</p>}</div>
      {live && st && (st.ready ? <button className="btn-ghost border border-white/10" onClick={sample}>Send me a sample</button> : <button className="btn-primary" onClick={connect}>Connect Google to send</button>)}
    </section>
  )
}

const stateOf = (r) => (r.answeredAt ? 'answered' : r.problem && !r.sends ? 'problem' : 'waiting')
function Ratings() {
  const { ratings, students, memberName, amOwner, live } = useStore()
  const shown = useSearchParams()[0].get('show')
  const [view, setView] = useState(() => { const r = ratings.find((x) => x.id === shown); return r ? stateOf(r) : 'answered' })
  const of = (s) => ratings.filter((r) => stateOf(r) === s)
  const rows = of(view).sort((a, b) => (b.answeredAt || b.createdAt).localeCompare(a.answeredAt || a.createdAt))
  const NOTHING = { answered: 'No answers yet.', waiting: 'No link is waiting for an answer.', problem: 'Every link could be sent.' }
  return (
    <>
      {amOwner && <Sending />}
      <div className="mb-4"><Pills label="Which ratings" value={view} onChange={setView} options={[['answered', 'Answered', of('answered').length], ['waiting', 'Waiting', of('waiting').length], ['problem', 'Not sent', of('problem').length]]} /></div>
      {!rows.length ? <EmptyState text={NOTHING[view]} /> : <ul className="panel divide-y divide-zinc-700/70 overflow-hidden">{rows.map((r) => {
        const s = students.find((x) => x.id === r.studentId)
        return (
          <li key={r.id} id={`item-${r.id}`} className="grid gap-x-6 gap-y-1.5 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_auto]">
            <div className="min-w-0 text-sm"><p className="font-medium text-zinc-100">{s ? <Link to={`/students/${s.id}`} className="hover:underline">{s.name}</Link> : r.about}</p>
              <p className="text-zinc-500">{[r.kind === 'Class 6' ? 'After 6 classes' : r.kind, s && r.about, r.trainerIds.map(memberName).join(' and ')].filter(Boolean).join(', ')}</p>
              {r.comment && <p className="mt-1 text-zinc-200">“{r.comment}”</p>}</div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm sm:flex-col sm:items-end">
              {r.answeredAt ? <><Stars n={stars(r)} />{isLow(r) && <span className="font-semibold text-rose-400">Low rating: call them</span>}{r.next && <span className={r.next === 'Yes' ? 'text-emerald-400' : 'font-medium text-amber-400'}>Would continue: {r.next.toLowerCase()}</span>}<span className="text-xs text-zinc-500">{fmtDate(dayOf(r.answeredAt))}</span></>
                : view === 'problem' ? <><span className="font-medium text-amber-400">{r.problem}</span>{s && /^No email/.test(r.problem) && <Link to={`/students/${s.id}`} className="min-h-6 text-brand-400 underline underline-offset-4">Add it</Link>}</>
                  : <span className="text-zinc-400">{r.sends ? `Sent ${fmtDate(dayOf(r.lastSentAt))}${r.sends > 1 ? `, ${r.sends} times` : ''}` : 'Goes out within the hour, by day'}</span>}
              {!live && !r.answeredAt && r.token && <a href={`/rate/${r.token}`} className="min-h-6 text-brand-400 underline underline-offset-4">Open the parent’s page</a>}
            </div>
          </li>
        )
      })}</ul>}
    </>
  )
}

export default function Performance() {
  const { me, myself, members, rates, memberName } = useStore()
  const [params, setParams] = useSearchParams()
  const [month, setMonth] = useState(monthStart())
  const { rows, error } = usePerformance(month)
  const leads = members.some((m) => isTrainer(m) && rates(m.id)), teach = !!myself && isTrainer(myself) && !myself.isOwner
  const views = [...(teach ? [['mine', 'Mine']] : []), ...(leads ? [['team', 'Trainers'], ['check', 'Weekly check'], ['ratings', 'Ratings']] : [])]
  // A link to my own weekly check opens my page; one without a view opens the trainers for whoever leads them.
  const asked = params.get('view'), view = views.some(([k]) => k === asked) ? asked : params.get('show') && teach ? 'mine' : leads ? 'team' : 'mine'
  const who = view === 'team' ? params.get('who') : view === 'mine' ? me : null
  const go = (patch) => setParams(patch)
  const asWeek = params.get('week'), week = [mondayOf(), addDaysIso(mondayOf(), -7)].includes(asWeek) ? asWeek : checkWeek()
  const one = who && rows?.find((r) => r.memberId === who)
  const mine = view === 'mine'
  return (
    <>
      <PageHeader title={mine && !leads ? 'My performance' : 'Performance'} subtitle={mine ? 'What you did, the points you lost and why, and what to do next.' : 'What each trainer did, the weekly check, and what parents say.'} />
      <div className="mb-5 flex flex-wrap items-center gap-4">
        {views.length > 1 && <Pills label="Section" value={view} onChange={(v) => go({ view: v })} options={views} />}
        {(mine || view === 'team') && <MonthNav month={month} setMonth={setMonth} />}
        {view === 'team' && rows?.length > 0 && <div className="flex items-center gap-2"><label htmlFor="pf-who" className="text-sm text-zinc-400">Trainer</label><select id="pf-who" className="input w-48" value={who ?? ''} onChange={(e) => go(e.target.value ? { view: 'team', who: e.target.value } : { view: 'team' })}><option value="">Everyone</option>{rows.filter((r) => r.memberId !== me).map((r) => <option key={r.memberId} value={r.memberId}>{memberName(r.memberId)}</option>)}</select></div>}
      </div>
      {error && <p role="alert" className="mb-4 text-sm text-rose-400">{error}</p>}
      {view === 'ratings' ? <Ratings /> : !rows ? <p role="status" className="py-10 text-center text-sm text-zinc-500">Counting…</p>
        : view === 'check' ? <WeeklyChecks rows={rows} week={week} setWeek={(w) => go({ view: 'check', week: w })} />
          : who ? (one ? <Person key={who} row={one} own={mine} month={month} /> : <EmptyState text={mine ? 'Your numbers show here after your first class.' : 'There are no numbers for this person.'} />)
            : <Team rows={rows.filter((r) => r.memberId !== me)} open={(id) => go({ view: 'team', who: id })} />}
      {view === 'check' && <p className="mt-5 flex items-center gap-2 text-sm text-zinc-500"><ClipboardCheck size={15} aria-hidden="true" /> The trainer reads the rating and what to work on in My performance.</p>}
    </>
  )
}
