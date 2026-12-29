// Sales: every enquiry to a paid, active student. Built from the UWR Sales Team weekly operating guide.
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useOpenParam } from '../components/useOpenParam'
import { PhoneCall, Users, Target, FileText, ListChecks, LayoutGrid, Inbox, CheckCircle2, Banknote, AlertTriangle, Clock, MessageCircle, Search } from 'lucide-react'
import { useStore } from '../data/store'
import { PageHeader, Badge, Avatar, Modal, RecordForm } from '../components/ui'
import { Tabs, useTab, Stat, CrudTable, TargetsTable, ActionsPanel, WeeklyReportPanel, useOptions, useRights } from '../components/growth'
import { LEAD_STATUSES, LEAD_SOURCES, REASONS_LOST, OPEN_LEAD } from '../data/constants'
import { LeadTrial, RequestTrial } from '../components/TrialDialogs'
import { callBy, canRequest, isOpenTrial, trialOf } from '../data/trials'
import { today, addDaysIso, fmtDate } from '../data/dates'
import { aed, followUpsDue, uncontacted, unpaid, unpaidDays, leadStats, monthStart, nextMonth, targetRows, weekRange, slowContact, isOpen } from '../data/growth'

const TABS = [
  { key: 'today', label: 'Today', icon: PhoneCall },
  { key: 'leads', label: 'Lead log', icon: Users },
  { key: 'pipeline', label: 'Pipeline', icon: LayoutGrid },
  { key: 'targets', label: 'Targets', icon: Target },
  { key: 'report', label: 'Weekly report', icon: FileText },
  { key: 'actions', label: 'Actions', icon: ListChecks },
]

// Message templates from the guide, filled in for one lead.
const TEMPLATES = {
  first: (l, p, me) => `Hi ${l.parentName || 'there'}, this is ${me} from Unique World Robotics. Thank you for your interest in ${p} for ${l.studentName || 'your child'}. I tried calling you; when is a good time to talk? We'd love to invite ${l.studentName || 'your child'} for a free trial class this week.`,
  trial: (l, p) => `Hi ${l.parentName || 'there'}, thank you for bringing ${l.studentName || 'your child'} to the trial today. The ${p} batch runs [days/time], and the fee is AED ${l.fee || '[amount]'} for [duration]. Shall I reserve a seat? Seats in this batch are limited.`,
  referral: (l, p) => `Hi ${l.parentName || 'there'}, we're so happy with ${l.studentName || 'your child'}'s progress in ${p}. If you know any other families whose children would enjoy robotics, we'd be grateful if you could share our details. Referred friends get a free trial class.`,
}
const waLink = (phone, text) => `https://wa.me/${String(phone).replace(/[^\d]/g, '')}?text=${encodeURIComponent(text)}`
const templateFor = (l) => (['Trial done', 'Follow-up'].includes(l.status) ? 'trial' : ['Paid', 'Active'].includes(l.status) ? 'referral' : 'first')

function useLeadFields() {
  const { programOpts, memberOpts } = useOptions()
  const { campaigns } = useStore()
  return [
    { name: 'parentName', label: 'Parent name', required: true },
    { name: 'studentName', label: 'Student name' },
    { name: 'grade', label: 'Grade / age' },
    { name: 'phone', label: 'Phone', placeholder: '+971 50 123 4567' },
    { name: 'programId', label: 'Program', type: 'select', options: programOpts, allowEmpty: true },
    { name: 'source', label: 'Source (how did you hear about us?)', type: 'select', options: LEAD_SOURCES },
    { name: 'campaignId', label: 'Campaign', type: 'select', options: campaigns.map((c) => ({ value: c.id, label: c.name })), allowEmpty: true },
    { name: 'ownerId', label: 'Owner', type: 'select', options: memberOpts, allowEmpty: true },
    { name: 'status', label: 'Status', type: 'select', options: LEAD_STATUSES },
    { name: 'enquiryDate', label: 'Enquiry date', type: 'date', required: true },
    { name: 'trialDate', label: 'Trial / demo date', type: 'date' },
    { name: 'nextFollowUp', label: 'Next follow-up', type: 'date' },
    { name: 'fee', label: 'Fee (AED)', type: 'number', step: '1' },
    { name: 'reasonLost', label: 'Reason lost (if Lost)', type: 'select', options: REASONS_LOST, allowEmpty: true },
    { name: 'notes', label: 'Notes for the next call', type: 'textarea' },
  ]
}
const fromLeadForm = (d) => ({ ...d, fee: d.fee === 0 || d.fee === '' ? '' : Number(d.fee), nextFollowUp: ['Paid', 'Active', 'Lost'].includes(d.status) ? '' : d.nextFollowUp })

function LeadRow({ l, programName, onOpen, onTrial }) {
  const { update, memberName, me, trials, mayEdit } = useStore()
  const trial = trialOf(trials, l.id)
  const edits = mayEdit('leads', l)
  const canAsk = canRequest(l, trial)
  const t0 = today()
  const late = isOpen(l) && l.nextFollowUp && l.nextFollowUp < t0
  const text = TEMPLATES[templateFor(l)](l, programName, memberName(me))
  return (
    <li className="flex flex-wrap items-center gap-3 py-3">
      <button onClick={onOpen} className="min-w-0 flex-1 basis-full text-left sm:basis-0">
        <p className="text-sm font-medium text-zinc-200 sm:truncate">{l.parentName}{l.studentName && <span className="text-zinc-500">, {l.studentName}{l.grade && `, ${l.grade}`}</span>}</p>
        <p className="text-xs text-zinc-500 sm:truncate">{programName}, {l.source}, {l.status === 'New' ? `enquired ${fmtDate(l.enquiryDate)}` : `follow-up ${fmtDate(l.nextFollowUp)}`}{late && <span className="ml-1 font-medium text-rose-400">late</span>}</p>
      </button>
      <Badge value={isOpenTrial(trial) && trial.status === 'Requested' ? 'Trial requested' : canAsk && l.status === 'Trial booked' ? 'Trial not requested' : l.status} />
      <div className="flex flex-wrap items-center gap-1">
        {canAsk && edits && <button onClick={() => onTrial(l)} className="btn h-8 border border-zinc-700 px-2.5 text-xs text-zinc-300 hover:bg-white/5">Request trial</button>}
        {l.phone && <a href={`tel:${l.phone}`} className="btn h-8 border border-zinc-700 px-2 text-zinc-300 hover:bg-white/5" title="Call"><PhoneCall size={14} /></a>}
        {l.phone && <a href={waLink(l.phone, text)} target="_blank" rel="noreferrer" className="btn h-8 border border-zinc-700 px-2 text-emerald-400 hover:bg-white/5" title="WhatsApp with the guide's template"><MessageCircle size={14} /></a>}
        {edits && l.status === 'New' && <button onClick={() => update('leads', l.id, { status: 'Contacted', nextFollowUp: addDaysIso(t0, 2) })} className="btn h-8 border border-zinc-700 px-2.5 text-xs text-zinc-300 hover:bg-white/5">Contacted</button>}
        {edits && <button onClick={() => update('leads', l.id, { nextFollowUp: addDaysIso(t0, 2) })} className="btn h-8 border border-zinc-700 px-2.5 text-xs text-zinc-300 hover:bg-white/5" title="Move the follow-up 2 days on">+2 days</button>}
      </div>
    </li>
  )
}

/** Trials the trainer has reported on: the parent is called within 48 hours. */
function TrialCalls({ rows, openLead }) {
  const { courses, update, memberName, me, mayEdit } = useStore()
  return (
    <section aria-labelledby="trial-calls" className="anim-item panel p-5">
      <h2 id="trial-calls" className="font-display text-base font-bold tracking-tight text-zinc-100">Trials done, call the parent <span className="ml-1 text-zinc-500">{rows.length}</span></h2>
      <ul className="divide-y divide-zinc-800">{rows.map(({ l, t }) => {
        const by = callBy(t), course = courses.find((c) => c.id === (t.fitCourseId || t.courseId))?.name
        return (
          <li key={l.id} className="flex flex-wrap items-center gap-3 py-3">
            <button onClick={() => openLead(l)} className="min-w-0 flex-1 basis-full text-left sm:basis-0">
              <p className="text-sm font-medium text-zinc-200">{l.parentName}<span className="text-zinc-500">, {t.childName}</span></p>
              <p className="text-sm text-zinc-300">{t.level && `${t.level}. `}{t.report}</p>
              <p className={`text-xs ${by.late ? 'font-medium text-rose-400' : 'text-zinc-500'}`}>{by.text}{by.late && ' (late)'}{course && `, best course: ${course}`}</p>
            </button>
            <div className="flex items-center gap-1">
              {l.phone && <a href={`tel:${l.phone}`} className="btn h-8 border border-zinc-700 px-2 text-zinc-300 hover:bg-white/5" title="Call" aria-label={`Call ${l.parentName}`}><PhoneCall size={14} /></a>}
              {l.phone && <a href={waLink(l.phone, TEMPLATES.trial(l, course || 'robotics', memberName(me)))} target="_blank" rel="noreferrer" className="btn h-8 border border-zinc-700 px-2 text-emerald-400 hover:bg-white/5" title="WhatsApp with the guide's template" aria-label={`WhatsApp ${l.parentName}`}><MessageCircle size={14} /></a>}
              {mayEdit('leads', l) && <button onClick={() => update('leads', l.id, { status: 'Follow-up', nextFollowUp: addDaysIso(today(), 2) })} className="btn h-8 border border-zinc-700 px-2.5 text-xs text-zinc-300 hover:bg-white/5" aria-label={`Called ${l.parentName}`}>Called</button>}
            </div>
          </li>
        )
      })}</ul>
    </section>
  )
}

function Today({ openLead, onTrial }) {
  const { leads, programs, targets, trials } = useStore()
  const t0 = today(), month = monthStart(t0)
  const pName = (id) => programs.find((p) => p.id === id)?.name ?? 'No program'
  const due = followUpsDue(leads, t0).sort((a, b) => a.nextFollowUp.localeCompare(b.nextFollowUp))
  const fresh = uncontacted(leads, t0)
  const trialCalls = leads.filter((l) => l.status === 'Trial done').map((l) => ({ l, t: trialOf(trials, l.id) })).filter((x) => x.t?.status === 'Done').sort((a, b) => (a.t.reportAt || '').localeCompare(b.t.reportAt || ''))
  // Marked "Trial booked" by hand: Operations has not been asked yet.
  const notAsked = leads.filter((l) => l.status === 'Trial booked' && canRequest(l, trialOf(trials, l.id)))
  const calls = [...notAsked, ...fresh, ...due.filter((l) => !fresh.includes(l) && !notAsked.includes(l) && !trialCalls.some((x) => x.l === l))]
  const owed = unpaid(leads).sort((a, b) => unpaidDays(b) - unpaidDays(a))
  const s = leadStats(leads, month, nextMonth(month))
  const focus = targetRows(programs, targets, leads, month).filter((r) => r.focus)
  const noFollowUp = leads.filter((l) => isOpen(l) && !l.nextFollowUp)
  const lostNoReason = leads.filter((l) => l.status === 'Lost' && !l.reasonLost)
  return (
    <div className="space-y-6">
      <div className="stat-grid grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Stat label="Enquiries this month" value={s.enquiries} hint={`${s.trials} trials done`} icon={Inbox} tone="text-brand-400" to="/sales?tab=leads&status=all" />
        <Stat label="Enrolled (paid)" value={s.enrolled} hint={s.conversion == null ? 'No decisions yet' : `${Math.round(s.conversion * 100)}% of decided leads`} icon={CheckCircle2} tone="text-emerald-400" to="/sales?tab=leads&status=Paid" />
        <Stat label="Fees collected" value={aed(s.collected)} hint="Paid this month" icon={Banknote} tone="text-emerald-400" to="/sales?tab=leads&status=Paid" />
        <Stat label="Not contacted in 24h" value={fresh.length} hint="First call within 24 hours" icon={Clock} tone="text-rose-400" warn={fresh.length > 0} to="/sales?tab=leads&status=New" />
        <Stat label="Fees unpaid" value={aed(owed.reduce((n, l) => n + (Number(l.fee) || 0), 0))} hint={`${owed.length} ${owed.length === 1 ? 'family' : 'families'}, ${owed.filter((l) => unpaidDays(l) > 14).length} past 14 days`} icon={AlertTriangle} tone="text-amber-400" warn={owed.some((l) => unpaidDays(l) > 14)} to="/sales?tab=leads&status=Enrolled%20-%20unpaid" />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
        {trialCalls.length > 0 && <TrialCalls rows={trialCalls} openLead={openLead} />}
        <section className="anim-item panel p-5">
          <h2 className="font-display text-base font-bold tracking-tight text-zinc-100">Call today <span className="ml-1 text-zinc-500">{calls.length}</span></h2>
          <p className="text-xs text-zinc-500">New enquiries first, then everyone whose follow-up is due. Call first; WhatsApp if no answer.</p>
          {calls.length === 0 ? <p className="py-8 text-center text-sm text-zinc-500">Nobody to call today.</p> : (
            <ul className="divide-y divide-zinc-800">{calls.map((l) => <LeadRow key={l.id} l={l} programName={pName(l.programId)} onOpen={() => openLead(l)} onTrial={onTrial} />)}</ul>
          )}
        </section>
        </div>
        <div className="space-y-6">
          <section className="anim-item panel p-5">
            <h2 className="mb-3 font-display text-base font-bold tracking-tight text-zinc-100">Focus programs, {new Date().toLocaleDateString(undefined, { month: 'long' })}</h2>
            {focus.length === 0 ? <p className="text-sm text-zinc-500">No focus programs set. Pick 2 or 3 under Targets.</p> : focus.map((r) => (
              <Link key={r.program.id} to="/sales?tab=targets" className="-mx-2 mb-1 block rounded-lg px-2 py-1.5 hover:bg-white/[0.04]">
                <div className="mb-1 flex justify-between text-sm"><span className="text-zinc-300">{r.program.name}</span><span className="tabular-nums text-zinc-400">{r.enrolled}/{r.target || '?'}</span></div>
                <div className="h-2 overflow-hidden rounded-full bg-zinc-800"><div className="h-full rounded-full bg-brand-500" style={{ width: `${Math.min(100, r.pct ?? 0)}%` }} /></div>
              </Link>
            ))}
          </section>
          <section className="anim-item panel p-5">
            <h2 className="mb-1 font-display text-base font-bold tracking-tight text-zinc-100">Unpaid fees</h2>
            <p className="mb-3 text-xs text-zinc-500">Reminder day 1, call after 7 days, escalate to Mukhtar after 14.</p>
            {owed.length === 0 ? <p className="text-sm text-zinc-500">All fees paid.</p> : (
              <ul className="space-y-2">{owed.map((l) => { const d = unpaidDays(l); return (
                <li key={l.id}><button onClick={() => openLead(l)} className="flex w-full items-center justify-between text-left text-sm">
                  <span className="truncate text-zinc-300">{l.parentName}</span>
                  <span className={`shrink-0 text-xs font-medium ${d > 14 ? 'text-rose-400' : d > 7 ? 'text-amber-400' : 'text-zinc-500'}`}>{aed(l.fee)}, {d}d{d > 14 ? ', escalate' : d > 7 ? ', call' : ''}</span>
                </button></li>) })}</ul>
            )}
          </section>
          {(noFollowUp.length > 0 || lostNoReason.length > 0) && (
            <section className="anim-item panel border-amber-500/30 p-5">
              <h2 className="mb-2 text-sm font-semibold text-amber-400">Lead log hygiene</h2>
              {noFollowUp.length > 0 && <p className="text-sm text-zinc-300">{noFollowUp.length} open lead{noFollowUp.length > 1 ? 's have' : ' has'} no next follow-up date.</p>}
              {lostNoReason.length > 0 && <p className="text-sm text-zinc-300">{lostNoReason.length} lost lead{lostNoReason.length > 1 ? 's have' : ' has'} no reason.</p>}
            </section>
          )}
        </div>
      </div>
    </div>
  )
}

function Pipeline({ openLead, moveLead }) {
  const { leads, programs, mayEdit } = useStore()
  const pName = (id) => programs.find((p) => p.id === id)?.name ?? ''
  const cols = [...OPEN_LEAD, 'Paid']
  const since = addDaysIso(today(), -60)
  return (
    <div className="flex gap-3 overflow-x-auto pb-3">
      {cols.map((c) => {
        const items = leads.filter((l) => l.status === c && (c !== 'Paid' || (l.closedDate || '') >= since))
        return (
          <div key={c} className="w-64 shrink-0">
            <div className="mb-2 flex items-center justify-between px-1"><Badge value={c} /><span className="text-xs tabular-nums text-zinc-500">{items.length}{c === 'Paid' && ', 60 days'}</span></div>
            <div className="space-y-2">
              {items.map((l) => (
                <div key={l.id} className="anim-item panel p-3">
                  <button onClick={() => openLead(l)} className="block w-full text-left">
                    <p className="truncate text-sm font-medium text-zinc-200">{l.parentName}</p>
                    <p className="truncate text-xs text-zinc-500">{l.studentName}, {pName(l.programId)}</p>
                  </button>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className={`text-[11px] ${l.nextFollowUp && l.nextFollowUp < today() ? 'text-rose-400' : 'text-zinc-500'}`}>{l.nextFollowUp ? `Next ${fmtDate(l.nextFollowUp)}` : l.fee ? aed(l.fee) : l.source}</span>
                    <select disabled={!mayEdit('leads', l)} value={l.status} onChange={(e) => moveLead(l, e.target.value)} className="input h-7 w-28 py-0 text-[11px] max-sm:h-9 max-sm:w-36" aria-label="Move to">
                      {LEAD_STATUSES.map((s) => <option key={s}>{s}</option>)}
                    </select>
                  </div>
                </div>
              ))}
              {!items.length && <div className="rounded-lg border border-dashed border-zinc-800 p-4 text-center text-xs text-zinc-500">Empty</div>}
            </div>
          </div>
        )
      })}
    </div>
  )
}

function LeadLog({ onTrial, moveLead, saveLead }) {
  const { leads, programs, memberName, mayEdit } = useStore()
  const fields = useLeadFields()
  const { programOpts } = useOptions()
  const asked = useSearchParams()[0].get('status')
  const [status, setStatus] = useState(asked === 'all' || LEAD_STATUSES.includes(asked) ? asked : 'open')
  const [program, setProgram] = useState('')
  const [q, setQ] = useState('')
  const t0 = today()
  const pName = (id) => programs.find((p) => p.id === id)?.name ?? '–'
  const rows = useMemo(() => leads
    .filter((l) => (status === 'open' ? isOpen(l) : status === 'all' ? true : l.status === status))
    .filter((l) => !program || l.programId === program)
    .filter((l) => !q || `${l.parentName} ${l.studentName} ${l.phone}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (b.enquiryDate || '').localeCompare(a.enquiryDate || '')), [leads, status, program, q])
  return (
    <CrudTable collection="leads" title="Lead log" hint="Every enquiry, one row each. Keep it up to date daily: it drives every number." addLabel="New enquiry"
      before={(l, close) => <LeadTrial lead={l} onRequest={() => { close(); onTrial(l) }} />}
      rows={rows} fields={fields} fromForm={fromLeadForm} onSave={saveLead}
      defaults={{ enquiryDate: t0, status: 'New', source: 'Instagram', nextFollowUp: t0 }}
      extra={<>
        <div className="relative"><Search size={14} className="absolute top-2.5 left-2.5 text-zinc-500" /><input aria-label="Search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="input h-9 w-40 pl-8" /></div>
        <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className="input h-9 w-40"><option value="open">Open leads</option><option value="all">All</option>{LEAD_STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
        <select aria-label="Program" value={program} onChange={(e) => setProgram(e.target.value)} className="input h-9 w-48"><option value="">All programs</option>{programOpts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
      </>}
      empty="No enquiries match."
      columns={[
        { key: 'enquiryDate', label: 'Enquiry', render: (l) => fmtDate(l.enquiryDate) },
        { key: 'parentName', label: 'Parent / student', main: true, render: (l) => <div><p className="font-medium text-zinc-200">{l.parentName}</p><p className="text-xs text-zinc-500">{l.studentName}{l.grade && `, ${l.grade}`}</p></div> },
        { key: 'programId', label: 'Program', render: (l) => <span className="text-xs">{pName(l.programId)}</span> },
        { key: 'source', label: 'Source' },
        { key: 'ownerId', label: 'Owner', render: (l) => (l.ownerId ? <Avatar name={memberName(l.ownerId)} size="h-6 w-6" /> : '–') },
        { key: 'status', label: 'Status', render: (l) => <select aria-label={`Status of ${l.parentName}`} disabled={!mayEdit('leads', l)} value={l.status} onClick={(e) => e.stopPropagation()} onChange={(e) => moveLead(l, e.target.value)} className="input h-8 w-36 py-0 text-xs">{LEAD_STATUSES.map((s) => <option key={s}>{s}</option>)}</select> },
        { key: 'nextFollowUp', label: 'Next follow-up', render: (l) => (isOpen(l) ? (l.nextFollowUp ? <span className={l.nextFollowUp < t0 ? 'font-medium text-rose-400' : l.nextFollowUp === t0 ? 'font-medium text-amber-400' : ''}>{fmtDate(l.nextFollowUp)}</span> : <span className="text-xs font-medium text-amber-400">Missing</span>) : <span className="text-zinc-500">–</span>) },
        { key: 'fee', label: 'Fee', render: (l) => (l.fee ? aed(l.fee) : '–') },
        { key: 'reasonLost', label: 'Reason lost', render: (l) => (l.status === 'Lost' ? l.reasonLost || <span className="text-xs text-amber-400">Add reason</span> : '') },
      ]} />
  )
}

export default function Sales() {
  const { leads, trials, update, add, sees } = useStore()
  const [month, setMonth] = useState(monthStart())
  const [leadId, setLeadId] = useOpenParam('lead')
  const lead = leads.find((l) => l.id === leadId) || null
  const setLead = (l) => setLeadId(l?.id || '')
  const [asking, setAsking] = useState(null)
  const fields = useLeadFields()
  const due = followUpsDue(leads).length + uncontacted(leads).filter((l) => !l.nextFollowUp || l.nextFollowUp > today()).length
  // Targets and the team's weekly report are for people who see all of Sales.
  const tabs = TABS.filter((t) => sees('sales') || !['targets', 'report'].includes(t.key)).map((t) => (t.key === 'today' ? { ...t, count: due } : t))
  const [tab, setTab] = useTab(tabs)
  // Choosing "Trial booked" without a trial opens the request, so Operations always hears about it.
  const wantsTrial = (row, status) => status === 'Trial booked' && (!row || canRequest({ ...row, status }, trialOf(trials, row.id)))
  const moveLead = (l, status) => { if (wantsTrial(l, status)) setAsking(l); else update('leads', l.id, { status }) }
  const saveLead = async (row, data) => {
    const ask = wantsTrial(row, data.status)
    const next = ask ? { ...data, status: row && row.status !== 'Trial booked' ? row.status : 'Contacted' } : data
    const saved = row ? (await update('leads', row.id, next)) && { ...row, ...next } : await add('leads', next)
    if (ask && saved) setAsking(saved)
  }
  const numbersFor = (week) => {
    const [from, to] = weekRange(week)
    const s = leadStats(leads, from, to)
    return { enquiries: s.enquiries, trials: s.trials, enrolled: s.enrolled, lost: s.lost, collected: s.collected,
      overdue: unpaid(leads).reduce((n, l) => n + (Number(l.fee) || 0), 0), slow: slowContact(leads, from, to).length }
  }
  return (
    <>
      <PageHeader title="Sales" subtitle="Every enquiry to a paid, active student. First call within 24 hours, follow up within 48 hours of a trial." />
      <Tabs tabs={tabs} tab={tab} setTab={setTab} />
      {tab === 'today' && <Today openLead={setLead} onTrial={setAsking} />}
      {tab === 'leads' && <LeadLog onTrial={setAsking} moveLead={moveLead} saveLead={saveLead} />}
      {tab === 'pipeline' && <Pipeline openLead={setLead} moveLead={moveLead} />}
      {tab === 'targets' && <TargetsTable mode="sales" month={month} setMonth={setMonth} />}
      {tab === 'report' && <WeeklyReportPanel team="Sales" numbersFor={numbersFor}
        numberLabels={[['enquiries', 'Enquiries'], ['trials', 'Trials done'], ['enrolled', 'Enrolled (paid)'], ['lost', 'Did not enrol'], ['collected', 'Fees collected', aed], ['overdue', 'Fees overdue', aed], ['slow', 'Waited > 48h for contact']]}
        questions={[['win', 'Top win'], ['challenge', 'Top challenge and the proposed fix', 3], ['need', 'What you need from Mukhtar']]} />}
      {tab === 'actions' && <ActionsPanel team="Sales" />}
      {asking && <RequestTrial lead={asking} onClose={() => setAsking(null)} />}
      <LeadModal lead={lead} onTrial={(l) => { setLead(null); setAsking(l) }} onClose={() => setLead(null)} fields={fields} save={(d) => { saveLead(lead, fromLeadForm(d)); setLead(null) }} />
    </>
  )
}

function LeadModal({ lead, onTrial, onClose, fields: allFields, save }) {
  const { remove } = useStore()
  const { edits, deletes, fields } = useRights('leads', allFields)
  return (
    <Modal open={!!lead} title={lead?.parentName || 'Lead'} onClose={onClose}>
      {lead?.id && <LeadTrial lead={lead} onRequest={() => onTrial(lead)} />}
      {lead && <RecordForm fields={fields} initial={lead} onSubmit={save} readOnly={!edits(lead)} onDelete={deletes(lead) ? () => { remove('leads', lead.id); onClose() } : undefined} />}
    </Modal>
  )
}
