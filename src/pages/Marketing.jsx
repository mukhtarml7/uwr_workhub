// Marketing: enough good enquiries for Sales to hit each program's target.
// Built from the UWR Marketing Team weekly operating guide. Success = enquiries that become paid students.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { BarChart3, Target, CalendarDays, Megaphone, Trophy, Globe, FileText, ListChecks, Inbox, CheckCircle2, Wallet, Send, BadgeCheck } from 'lucide-react'
import { useStore } from '../data/store'
import { PageHeader, Badge, DateLeaf } from '../components/ui'
import { CardButton } from '../components/ui/card'
import { PathLine } from '../components/Tracks'
import { Tabs, useTab, Stat, CrudTable, TargetsTable, ActionsPanel, WeeklyReportPanel, useOptions } from '../components/growth'
import { MKT_CHANNELS, MKT_CONTENT_TYPES, MKT_CONTENT_STATUSES, WEB_CHANGES, WEB_STATUSES, ACTIVITY_TYPES, STAGE_STATUSES, LEAD_SOURCES } from '../data/constants'
import { DAY_NAMES, today, addDaysIso, fmtDate, mondayOf } from '../data/dates'
import { aed, isEnrolled, leadStats, monthStart, nextMonth, targetRows, weekRange } from '../data/growth'

const TABS = [
  { key: 'overview', label: 'Overview', icon: BarChart3 },
  { key: 'targets', label: 'Targets', icon: Target },
  { key: 'content', label: 'Content calendar', icon: CalendarDays },
  { key: 'campaigns', label: 'Campaigns', icon: Megaphone },
  { key: 'activities', label: 'Challenges & activities', icon: Trophy },
  { key: 'website', label: 'Website', icon: Globe },
  { key: 'report', label: 'Weekly report', icon: FileText },
  { key: 'actions', label: 'Actions', icon: ListChecks },
]
const HEALTH_CHECK = ['No past events, expired offers or old dates', 'Every link and button works (WhatsApp, forms, social)', 'Fast on a phone; images compressed', 'Program details, ages and schedules match Sales', 'No typos, placeholder text or duplicate pages', 'Recent photos, every student has parent consent', 'Contact details and location correct', 'Enquiry form tested end to end']

/** Enquiries and enrolments a campaign brought in, from leads tagged with it. */
const campaignStats = (c, leads) => {
  const mine = leads.filter((l) => l.campaignId === c.id)
  const enrolled = mine.filter(isEnrolled).length
  return { enquiries: mine.length, enrolled, cpe: mine.length ? c.spent / mine.length : null, cpen: enrolled ? c.spent / enrolled : null }
}

function Overview() {
  const { leads, programs, targets, mktContent, campaigns, activities } = useStore()
  const t0 = today(), month = monthStart(t0), to = nextMonth(month)
  const s = leadStats(leads, month, to)
  const rows = targetRows(programs, targets, leads, month)
  const focus = rows.filter((r) => r.focus)
  const enquiryTarget = focus.reduce((n, r) => n + r.enquiryTarget, 0)
  const spent = campaigns.filter((c) => (c.startDate || '') < to && (!c.endDate || c.endDate >= month)).reduce((n, c) => n + c.spent, 0)
  const wk = mondayOf(t0), wkEnd = addDaysIso(wk, 7)
  const weekPosts = mktContent.filter((c) => c.date >= wk && c.date < wkEnd)
  const published = weekPosts.filter((c) => c.status === 'Published').length
  const ahead = mktContent.filter((c) => c.date > t0 && c.date <= addDaysIso(t0, 14))
  const bySource = LEAD_SOURCES.map((src) => {
    const mine = leads.filter((l) => l.source === src)
    return { src, enquiries: mine.filter((l) => l.enquiryDate >= month && l.enquiryDate < to).length, enrolled: mine.filter((l) => isEnrolled(l) && l.closedDate >= month && l.closedDate < to).length }
  }).filter((x) => x.enquiries || x.enrolled).sort((a, b) => b.enrolled - a.enrolled || b.enquiries - a.enquiries)
  const maxSrc = Math.max(1, ...bySource.map((x) => x.enquiries))
  const upcoming = activities.filter((a) => a.startDate && a.startDate >= addDaysIso(t0, -7) && a.startDate <= addDaysIso(t0, 42)).sort((a, b) => a.startDate.localeCompare(b.startDate))
  return (
    <div className="space-y-6">
      <div className="stat-grid grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Stat label="Enquiries this month" value={s.enquiries} hint={enquiryTarget ? `Target ${enquiryTarget} for focus programs` : 'Set targets with Sales'} icon={Inbox} tone="text-brand-400" to="/sales?tab=leads&status=all" />
        <Stat label="Became paid students" value={s.enrolled} hint="From the Sales lead log" icon={CheckCircle2} tone="text-emerald-400" to="/sales?tab=leads&status=Paid" />
        <Stat label="Campaign spend" value={aed(spent)} hint={s.enquiries ? `${aed(spent / s.enquiries)} per enquiry` : 'No enquiries yet'} icon={Wallet} tone="text-amber-400" to="/marketing?tab=campaigns" />
        <Stat label="Posts this week" value={`${published}/${weekPosts.length}`} hint="Standard: at least 4 a week" icon={Send} tone="text-violet-400" warn={weekPosts.length < 4} to="/marketing?tab=content" />
        <Stat label="Planned 2 weeks ahead" value={ahead.length} hint={`${ahead.filter((c) => c.status === 'Ready').length} ready`} icon={CalendarDays} tone="text-sky-400" warn={ahead.length < 8} to="/marketing?tab=content" />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="anim-item panel p-5">
          <h2 className="font-display text-base font-bold tracking-tight text-zinc-100">Which channel brings students?</h2>
          <p className="mb-4 text-xs text-zinc-500">This month: enquiries by source (bar) and how many became paid students</p>
          {bySource.length === 0 ? <p className="text-sm text-zinc-500">No enquiries this month yet.</p> : (
            <div className="space-y-2.5">{bySource.map((x) => (
              <div key={x.src} className="grid grid-cols-[110px_1fr_90px] items-center gap-3 text-sm">
                <span className="truncate text-zinc-300">{x.src}</span>
                <div className="h-5 overflow-hidden rounded bg-zinc-800" title={`${x.enquiries} enquiries, ${x.enrolled} enrolled`}><div className="h-full rounded bg-brand-500" style={{ width: `${(x.enquiries / maxSrc) * 100}%` }} /></div>
                <span className="text-right text-xs tabular-nums text-zinc-400">{x.enquiries}, <span className="font-semibold text-emerald-400">{x.enrolled} paid</span></span>
              </div>
            ))}</div>
          )}
        </section>
        <section className="anim-item panel p-5">
          <h2 className="mb-3 font-display text-base font-bold tracking-tight text-zinc-100">Focus programs: enquiries vs target</h2>
          {focus.length === 0 ? <p className="text-sm text-zinc-500">No focus programs this month. Sales sets them under Targets.</p> : focus.map((r) => (
            <Link key={r.program.id} to="/marketing?tab=targets" className="-mx-2 mb-1 block rounded-lg px-2 py-1.5 hover:bg-white/[0.04]">
              <div className="mb-1 flex justify-between text-sm"><span className="text-zinc-300">{r.program.name}</span><span className="tabular-nums text-zinc-400">{r.enquiries}/{r.enquiryTarget || '?'}{r.enquiryGap ? <span className="ml-1 text-amber-400">({r.enquiryGap} short)</span> : null}</span></div>
              <div className="h-2 overflow-hidden rounded-full bg-zinc-800"><div className="h-full rounded-full bg-brand-500" style={{ width: `${r.enquiryTarget ? Math.min(100, (r.enquiries / r.enquiryTarget) * 100) : 0}%` }} /></div>
            </Link>
          ))}
        </section>
        <section className="anim-item panel p-5">
          <h2 className="mb-3 font-display text-base font-bold tracking-tight text-zinc-100">Campaigns: cost per result</h2>
          {campaigns.length === 0 ? <p className="text-sm text-zinc-500">No campaigns yet.</p> : (
            <table className="w-full text-sm"><thead><tr className="text-xs text-zinc-500"><th className="pb-2 text-left font-medium">Campaign</th><th className="pb-2 text-right font-medium">Enquiries</th><th className="pb-2 text-right font-medium">Paid</th><th className="pb-2 text-right font-medium">Per enquiry</th><th className="pb-2 text-right font-medium">Per enrolment</th></tr></thead>
              <tbody>{campaigns.map((c) => { const k = campaignStats(c, leads); return (
                <tr key={c.id} className="border-t border-zinc-800"><td className="py-2 text-zinc-200"><Link to="/marketing?tab=campaigns" className="inline-block min-h-6 hover:underline">{c.name}</Link></td><td className="text-right tabular-nums">{k.enquiries}</td><td className="text-right tabular-nums">{k.enrolled}</td><td className="text-right tabular-nums">{k.cpe == null ? '–' : aed(k.cpe)}</td><td className="text-right tabular-nums">{k.cpen == null ? '–' : aed(k.cpen)}</td></tr>) })}</tbody></table>
          )}
        </section>
        <section className="anim-item panel p-5">
          <h2 className="mb-1 font-display text-base font-bold tracking-tight text-zinc-100">Coming up: before, during, after</h2>
          <p className="mb-3 text-xs text-zinc-500">Campaigns start 4 weeks before; results go out within 48 hours.</p>
          {upcoming.length === 0 ? <p className="text-sm text-zinc-500">Nothing in the next 6 weeks.</p> : (
            <ul className="space-y-2.5">{upcoming.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="min-w-0"><Link to="/marketing?tab=activities" className="inline-block min-h-6 text-zinc-200 hover:underline">{a.name}</Link><span className="ml-2 text-xs text-zinc-500">{fmtDate(a.startDate)}</span></span>
                <span className="flex gap-1"><Badge value={a.beforeStatus} /><Badge value={a.duringStatus} /><Badge value={a.afterStatus} /></span>
              </li>
            ))}</ul>
          )}
        </section>
      </div>
    </div>
  )
}

const CHANNEL_TINT = (c = '') => `var(--color-tint-${([...c].reduce((n, x) => (n * 31 + x.charCodeAt(0)) >>> 0, 7) % 8) + 1})`
/** Posts on the day they go out, week by week, with a count against the 4 a week we aim for. */
function PostCalendar({ rows, open }) {
  const t0 = today(), now = mondayOf(t0)
  const weeks = [...new Set([now, addDaysIso(now, 7), ...rows.map((r) => mondayOf(r.date))])].sort()
  return (
    <div className="space-y-6">
      {weeks.map((w) => {
        const inWeek = rows.filter((r) => mondayOf(r.date) === w)
        return (
          <section key={w} className="anim-item">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2"><h3 className="font-display text-lg font-bold tracking-tight">{w === now ? 'This week' : w === addDaysIso(now, 7) ? 'Next week' : `Week of ${fmtDate(w)}`}</h3><p className={`text-sm ${inWeek.length < 4 && w >= now ? 'font-medium text-amber-400' : 'text-zinc-500'}`}>{inWeek.length} of 4 posts planned</p></div>
            <ol className="panel grid divide-y divide-zinc-700/70 overflow-hidden lg:grid-cols-7 lg:divide-x lg:divide-y-0">
              {DAY_NAMES.map((name, i) => {
                const d = addDaysIso(w, i), posts = inWeek.filter((r) => r.date === d)
                return (
                  <li key={d} className={`${posts.length ? '' : 'hidden lg:block'} min-w-0 p-3 lg:min-h-36 ${d === t0 ? 'bg-sun/20' : ''}`}>
                    <p className="mb-2 flex items-baseline gap-1.5 text-xs text-zinc-500"><span>{name}</span><span className="font-display text-base font-bold text-zinc-100">{Number(d.slice(8))}</span>{d === t0 && <span>today</span>}</p>
                    <ul className="space-y-2">{posts.map((r) => (
                      <li key={r.id}><button type="button" onClick={() => open(r)} className="block w-full rounded-md bg-zinc-800 p-2 text-left text-xs transition-colors hover:bg-zinc-700">
                        <span className="inline-block rounded-full px-2 py-0.5 text-[11px] font-medium text-on-sun" style={{ background: CHANNEL_TINT(r.channel) }}>{r.channel}</span>
                        <span className="my-1 block break-words text-sm font-medium leading-snug text-zinc-100">{r.topic}</span><span className="block text-zinc-400">{r.status}{r.enquiries ? `, ${r.enquiries} enquiries` : ''}</span></button></li>))}</ul>
                  </li>
                )
              })}
            </ol>
          </section>
        )
      })}
    </div>
  )
}

function ContentCalendar() {
  const { mktContent, programs, memberName } = useStore()
  const { programOpts, memberOpts } = useOptions()
  const [range, setRange] = useState('upcoming')
  const t0 = today()
  const rows = mktContent.filter((c) => (range === 'upcoming' ? c.date >= addDaysIso(t0, -7) : true)).sort((a, b) => a.date.localeCompare(b.date))
  const pName = (id) => programs.find((p) => p.id === id)?.name ?? '–'
  return (
    <CrudTable collection="mktContent" title="Content calendar" hint="Every post, ad, flyer and school email, planned 2 weeks ahead. At least 4 posts a week; one shows real students." addLabel="Plan content"
      picture={{ label: 'Calendar', show: (list, open) => <PostCalendar rows={list} open={open} /> }}
      rows={rows} defaults={{ date: addDaysIso(t0, 7), channel: 'Instagram', contentType: 'Post', status: 'Idea' }}
      extra={<select aria-label="Dates shown" value={range} onChange={(e) => setRange(e.target.value)} className="input h-9 w-36"><option value="upcoming">From last week</option><option value="all">Everything</option></select>}
      fields={[
        { name: 'topic', label: 'Topic / idea', required: true, full: true },
        { name: 'date', label: 'Date', type: 'date', required: true },
        { name: 'channel', label: 'Channel', type: 'select', options: MKT_CHANNELS },
        { name: 'programId', label: 'Program', type: 'select', options: programOpts, allowEmpty: true },
        { name: 'contentType', label: 'Content type', type: 'select', options: MKT_CONTENT_TYPES },
        { name: 'ownerId', label: 'Owner', type: 'select', options: memberOpts, allowEmpty: true },
        { name: 'status', label: 'Status', type: 'select', options: MKT_CONTENT_STATUSES },
        { name: 'link', label: 'Link (once live)', full: true },
        { name: 'enquiries', label: 'Enquiries generated', type: 'number' },
      ]}
      rowClass={(r) => (r.date === t0 ? 'bg-brand-500/[0.05]' : '')}
      columns={[
        { key: 'date', label: 'Date', render: (r) => <span className={r.date === t0 ? 'font-semibold text-brand-400' : ''}>{fmtDate(r.date)}</span> },
        { key: 'topic', label: 'Topic', main: true, render: (r) => <span className="font-medium text-zinc-200">{r.topic}</span> },
        { key: 'channel', label: 'Channel' },
        { key: 'contentType', label: 'Type' },
        { key: 'programId', label: 'Program', render: (r) => <span className="text-xs">{pName(r.programId)}</span> },
        { key: 'ownerId', label: 'Owner', render: (r) => (r.ownerId ? memberName(r.ownerId) : '–') },
        { key: 'status', label: 'Status', render: (r) => <Badge value={r.status} /> },
        { key: 'enquiries', label: 'Enquiries', render: (r) => r.enquiries || '–' },
      ]} />
  )
}

function Campaigns() {
  const { campaigns, leads, programs, isOps, update, mayEdit } = useStore()
  const { programOpts } = useOptions()
  const pName = (id) => programs.find((p) => p.id === id)?.name ?? '–'
  return (
    <CrudTable collection="campaigns" title="Campaigns" hint="One per key moment, briefed 4 weeks before. Enquiries and paid students count from leads tagged with the campaign." addLabel="New campaign"
      picture={{ label: 'Budget and results', show: (list, open) => (
        <ul className="grid gap-5 lg:grid-cols-2">{list.map((c) => { const k = campaignStats(c, leads), over = c.spent > c.budget; return (
          <li key={c.id} className="anim-item lift panel relative flex flex-col gap-5 p-5">
            <div className="flex items-start justify-between gap-3"><div><h3><button type="button" onClick={() => open(c)} className="card-open text-left font-display text-xl font-bold leading-snug tracking-tight text-zinc-100">{c.name}</button></h3><p className="text-sm text-zinc-500">{[c.programId && pName(c.programId), `${c.startDate ? fmtDate(c.startDate) : '?'} – ${c.endDate ? fmtDate(c.endDate) : '?'}`].filter(Boolean).join(', ')}</p></div>
              {c.approved ? <Badge value="Approved" /> : isOps && mayEdit('campaigns') ? <CardButton strong className="relative z-[2]" onClick={() => update('campaigns', c.id, { approved: true })} aria-label={`Approve ${c.name}`}>Approve</CardButton> : <span className="text-xs font-medium text-amber-400">Awaiting Mukhtar</span>}</div>
            <div><p className="flex justify-between gap-3 text-sm"><span className={`font-medium ${over ? 'text-rose-400' : 'text-zinc-200'}`}>{aed(c.spent)} spent</span><span className="text-zinc-500">of {aed(c.budget)}</span></p><span aria-hidden="true" className="mt-2 block h-3 overflow-hidden rounded-full bg-zinc-700"><span className={`block h-full rounded-full ${over ? 'bg-rose-500' : 'bg-sun'}`} style={{ width: `${c.budget ? Math.min(100, (c.spent / c.budget) * 100) : 0}%` }} /></span></div>
            <dl className="mt-auto grid grid-cols-2 gap-3 border-t border-zinc-700/70 pt-4 sm:grid-cols-4">{[['Enquiries', k.enquiries], ['Became paid', k.enrolled], ['Per enquiry', k.cpe == null ? '–' : aed(k.cpe)], ['Per paid student', k.cpen == null ? '–' : aed(k.cpen)]].map(([l, v]) => <div key={l} className="flex flex-col-reverse justify-end"><dt className="text-xs text-zinc-500">{l}</dt><dd className="figure text-xl text-zinc-100">{v}</dd></div>)}</dl>
          </li>) })}</ul>
      ) }}
      rows={[...campaigns].sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''))} defaults={{ startDate: addDaysIso(today(), 28) }}
      fromForm={(d) => ({ ...d, budget: Number(d.budget) || 0, spent: Number(d.spent) || 0 })}
      fields={[
        { name: 'name', label: 'Campaign', required: true, full: true },
        { name: 'programId', label: 'Program', type: 'select', options: programOpts, allowEmpty: true },
        { name: 'channels', label: 'Channels' },
        { name: 'startDate', label: 'Start', type: 'date' },
        { name: 'endDate', label: 'End', type: 'date' },
        { name: 'budget', label: 'Budget (AED)', type: 'number' },
        { name: 'spent', label: 'Spent (AED)', type: 'number' },
        { name: 'notes', label: 'Message, offer and notes', type: 'textarea' },
      ]}
      columns={[
        { key: 'name', label: 'Campaign', main: true, render: (c) => <span className="font-medium text-zinc-200">{c.name}</span> },
        { key: 'programId', label: 'Program', render: (c) => <span className="text-xs">{pName(c.programId)}</span> },
        { key: 'dates', label: 'Dates', render: (c) => <span className="text-xs">{c.startDate ? fmtDate(c.startDate) : '?'} – {c.endDate ? fmtDate(c.endDate) : '?'}</span> },
        { key: 'budget', label: 'Spent / budget', render: (c) => <span className={c.spent > c.budget ? 'font-medium text-rose-400' : ''}>{aed(c.spent)} / {aed(c.budget)}</span> },
        { key: 'enq', label: 'Enquiries', render: (c) => campaignStats(c, leads).enquiries },
        { key: 'paid', label: 'Paid', render: (c) => campaignStats(c, leads).enrolled },
        { key: 'cpe', label: 'Per enquiry', render: (c) => { const k = campaignStats(c, leads); return k.cpe == null ? '–' : aed(k.cpe) } },
        { key: 'cpen', label: 'Per enrolment', render: (c) => { const k = campaignStats(c, leads); return k.cpen == null ? '–' : aed(k.cpen) } },
        { key: 'approved', label: 'Brief', render: (c) => (c.approved ? <span className="flex items-center gap-1 text-xs text-emerald-400"><BadgeCheck size={14} /> Approved</span>
          : isOps && mayEdit('campaigns') ? <button onClick={(e) => { e.stopPropagation(); update('campaigns', c.id, { approved: true }) }} className="btn h-7 border border-zinc-700 px-2 text-xs text-zinc-300 hover:bg-white/5">Approve</button>
            : <span className="text-xs text-amber-400">Awaiting Mukhtar</span>) },
      ]} />
  )
}

function Activities() {
  const { activities, programs, memberName } = useStore()
  const { programOpts, memberOpts } = useOptions()
  const pName = (id) => programs.find((p) => p.id === id)?.name ?? '–'
  return (
    <CrudTable collection="activities" title="Challenges & activities" hint="Before: promote and drive sign-ups. During: live updates and photos (with consent). After: results within 48 hours, website, thank-yous." addLabel="Add activity"
      picture={{ label: 'Stages', show: (list, open) => (
        <ul className="panel divide-y divide-zinc-700/70 overflow-hidden">{list.map((a) => (
          <li key={a.id} className="anim-item relative grid gap-x-6 gap-y-4 p-5 transition-colors hover:bg-white/[0.03] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_6rem]">
            <div className="flex min-w-0 items-start gap-4">{a.startDate ? <DateLeaf date={a.startDate} /> : <span className="flex w-14 shrink-0 items-center justify-center rounded-md bg-zinc-800 py-5 text-xs text-zinc-400">No date</span>}
              <div className="min-w-0"><h3><button type="button" onClick={() => open(a)} className="card-open text-left font-display text-lg font-bold leading-snug tracking-tight text-zinc-100">{a.name}</button></h3><p className="text-sm text-zinc-500">{[a.type, a.programId && pName(a.programId), a.ownerId && memberName(a.ownerId)].filter(Boolean).join(', ')}</p></div></div>
            <PathLine label={`Stages of ${a.name}`} steps={[['Before', 'Promote it', a.beforeStatus], ['During', 'Live updates', a.duringStatus], ['After', 'Results and thank-yous', a.afterStatus]].map(([k, t, st], i, all) => ({ key: k, title: `${k}: ${t.toLowerCase()}`, note: st, state: st === 'Done' ? 'done' : st === 'In progress' ? 'now' : all.slice(0, i).every((x) => x[2] === 'Done') ? 'next' : 'later' }))} />
            <p className="text-sm text-zinc-500 lg:text-right"><span className="figure block text-xl text-zinc-100">{a.enquiries || 0}</span>enquiries, {a.enrolled || 0} paid</p>
          </li>))}</ul>
      ) }}
      rows={[...activities].sort((a, b) => (a.startDate || '9').localeCompare(b.startDate || '9'))} defaults={{ type: 'Event', beforeStatus: 'Not started', duringStatus: 'Not started', afterStatus: 'Not started' }}
      fields={[
        { name: 'name', label: 'Activity', required: true, full: true },
        { name: 'type', label: 'Type', type: 'select', options: ACTIVITY_TYPES },
        { name: 'programId', label: 'Program', type: 'select', options: programOpts, allowEmpty: true },
        { name: 'startDate', label: 'Start', type: 'date' },
        { name: 'endDate', label: 'End', type: 'date' },
        { name: 'ownerId', label: 'Owner', type: 'select', options: memberOpts, allowEmpty: true },
        { name: 'beforeStatus', label: 'Before (promote)', type: 'select', options: STAGE_STATUSES },
        { name: 'duringStatus', label: 'During (live)', type: 'select', options: STAGE_STATUSES },
        { name: 'afterStatus', label: 'After (results)', type: 'select', options: STAGE_STATUSES },
        { name: 'enquiries', label: 'Enquiries generated', type: 'number' },
        { name: 'enrolled', label: 'Enrolled', type: 'number' },
        { name: 'notes', label: 'Notes', type: 'textarea' },
      ]}
      columns={[
        { key: 'name', label: 'Activity', main: true, render: (a) => <div><p className="font-medium text-zinc-200">{a.name}</p><p className="text-xs text-zinc-500">{a.type}, {pName(a.programId)}</p></div> },
        { key: 'dates', label: 'Dates', render: (a) => <span className="text-xs">{a.startDate ? fmtDate(a.startDate) : 'TBC'}{a.endDate ? ` – ${fmtDate(a.endDate)}` : ''}</span> },
        { key: 'ownerId', label: 'Owner', render: (a) => (a.ownerId ? memberName(a.ownerId) : '–') },
        { key: 'before', label: 'Before', render: (a) => <Badge value={a.beforeStatus} /> },
        { key: 'during', label: 'During', render: (a) => <Badge value={a.duringStatus} /> },
        { key: 'after', label: 'After', render: (a) => <Badge value={a.afterStatus} /> },
        { key: 'res', label: 'Enquiries → paid', render: (a) => `${a.enquiries} → ${a.enrolled}` },
      ]} />
  )
}

function Website() {
  const { websiteLog, memberName } = useStore()
  const { memberOpts } = useOptions()
  const [checks, setChecks] = useState({})
  return (
    <div className="grid gap-6 xl:grid-cols-3">
      <div className="xl:col-span-2">
        <CrudTable collection="websiteLog" title="Website log" hint="Every change, plus the monthly health check. One person approves before it goes live; fee or policy changes go to Mukhtar first." addLabel="Log a change"
          rows={[...websiteLog].sort((a, b) => b.date.localeCompare(a.date))} defaults={{ date: today(), changeType: 'Update', status: 'Planned' }}
          fields={[
            { name: 'page', label: 'Page / section', required: true },
            { name: 'date', label: 'Date', type: 'date', required: true },
            { name: 'changeType', label: 'Type of change', type: 'select', options: WEB_CHANGES },
            { name: 'status', label: 'Status', type: 'select', options: WEB_STATUSES },
            { name: 'doneBy', label: 'Done by', type: 'select', options: memberOpts, allowEmpty: true },
            { name: 'approvedBy', label: 'Approved by', type: 'select', options: memberOpts, allowEmpty: true },
            { name: 'what', label: 'What changed', type: 'textarea' },
          ]}
          columns={[
            { key: 'date', label: 'Date', render: (w) => fmtDate(w.date) },
            { key: 'page', label: 'Page', main: true, render: (w) => <span className="font-medium text-zinc-200">{w.page}</span> },
            { key: 'changeType', label: 'Change' },
            { key: 'what', label: 'What', render: (w) => <span className="text-xs text-zinc-400">{w.what}</span> },
            { key: 'doneBy', label: 'Done / approved', render: (w) => <span className="text-xs">{w.doneBy ? memberName(w.doneBy) : '–'} / {w.approvedBy ? memberName(w.approvedBy) : <span className="text-amber-400">needs approval</span>}</span> },
            { key: 'status', label: 'Status', render: (w) => <Badge value={w.status} /> },
          ]} />
      </div>
      <section className="anim-item panel h-fit p-5">
        <h2 className="font-display text-base font-bold tracking-tight text-zinc-100">Monthly health check</h2>
        <p className="mb-3 text-xs text-zinc-500">Run on the 1st, then log it. Every Thursday: remove past items and send a test enquiry.</p>
        <ul className="space-y-2">{HEALTH_CHECK.map((h) => (
          <li key={h}><label className="flex cursor-pointer items-start gap-2 text-sm text-zinc-300"><input type="checkbox" checked={!!checks[h]} onChange={() => setChecks({ ...checks, [h]: !checks[h] })} className="mt-0.5 accent-brand-500" />{h}</label></li>
        ))}</ul>
        <p className="mt-3 text-xs text-zinc-500">{Object.values(checks).filter(Boolean).length}/{HEALTH_CHECK.length} checked</p>
      </section>
    </div>
  )
}

export default function Marketing() {
  const { leads, mktContent, sees } = useStore()
  // Numbers, targets and campaigns are for people who see all of Marketing.
  const tabs = TABS.filter((t) => sees('marketing') || ['content', 'activities', 'website', 'actions'].includes(t.key))
  const [tab, setTab] = useTab(tabs)
  const [month, setMonth] = useState(monthStart())
  const numbersFor = (week) => {
    const [from, to] = weekRange(week)
    const s = leadStats(leads, from, to)
    const wk = leads.filter((l) => l.enquiryDate >= from && l.enquiryDate < to)
    const by = (src) => wk.filter((l) => src.includes(l.source)).length
    const posts = mktContent.filter((c) => c.date >= from && c.date < to)
    return { enquiries: s.enquiries, instagram: by(['Instagram', 'Facebook']), whatsapp: by(['WhatsApp']), website: by(['Website']), schools: by(['School partner']), other: by(['Referral', 'Walk-in', 'Event', 'Other']),
      enrolled: wk.filter(isEnrolled).length, planned: posts.length, published: posts.filter((c) => c.status === 'Published').length }
  }
  return (
    <>
      <PageHeader title="Marketing" subtitle="Bring in enough good enquiries for every program's target. Success is enquiries that become paid students, not likes." />
      <Tabs tabs={tabs} tab={tab} setTab={setTab} />
      {tab === 'overview' && <Overview />}
      {tab === 'targets' && <TargetsTable mode="marketing" month={month} setMonth={setMonth} />}
      {tab === 'content' && <ContentCalendar />}
      {tab === 'campaigns' && <Campaigns />}
      {tab === 'activities' && <Activities />}
      {tab === 'website' && <Website />}
      {tab === 'report' && <WeeklyReportPanel team="Marketing" numbersFor={numbersFor}
        numberLabels={[['enquiries', 'Total enquiries'], ['instagram', 'Instagram / Facebook'], ['whatsapp', 'WhatsApp'], ['website', 'Website'], ['schools', 'School partners'], ['other', 'Referral / other'], ['enrolled', 'Enrolled from these'], ['published', 'Posts published'], ['planned', 'Posts planned']]}
        questions={[['spend', 'Spend this week (AED)', 1], ['best', 'Best result'], ['didnt', "What didn't work"], ['test', "This week's test and what it showed"], ['sales', 'What Sales said about lead quality'], ['need', 'What you need from Mukhtar']]} />}
      {tab === 'actions' && <ActionsPanel team="Marketing" />}
    </>
  )
}
