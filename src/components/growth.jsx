// Building blocks shared by the Sales and Marketing pages.
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Plus, ChevronLeft, ChevronRight, Send, Check, MessageSquareText } from 'lucide-react'
import { useStore } from '../data/store'
import { Badge, Modal, RecordForm, EmptyState, Avatar, Pills } from './ui'
import { ViewToggle, useView } from './ui/card'
import { ACTION_STATUSES } from '../data/constants'
import { fmtDate, addDaysIso, today } from '../data/dates'
import { monthLabel, nextMonth, prevMonth, targetRows, thisWeek } from '../data/growth'

/** Tabs kept in the URL (?tab=) so a link opens the right tab. */
export function useTab(tabs) {
  const [params, setParams] = useSearchParams()
  const tab = tabs.some((t) => t.key === params.get('tab')) ? params.get('tab') : tabs[0].key
  return [tab, (k) => setParams(k === tabs[0].key ? {} : { tab: k })]
}

export const Tabs = ({ tabs, tab, setTab }) => <div className="mb-5"><Pills label="Section" value={tab} onChange={setTab} options={tabs.map(({ key, label, count }) => [key, label, count || undefined])} /></div>

const CHIP = { 'text-brand-400': '#8fe0b8', 'text-emerald-400': '#8fe0b8', 'text-rose-400': '#ffab7a', 'text-amber-400': '#ffcf45', 'text-violet-400': '#c3b3f5', 'text-sky-400': '#8ccbf5' }
/** A number worth knowing, with its icon on a coloured tile. */
export function Stat({ label, value, hint, icon: Icon, tone = '', warn, to, onClick, pressed }) {
  const body = (<>
    <span className="flex items-start justify-between gap-2">
      <span className="text-sm text-zinc-400">{label}</span>
      {Icon && <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-on-sun" style={{ background: CHIP[tone] || CHIP['text-sky-400'] }}><Icon size={19} aria-hidden="true" /></span>}
    </span>
    <span className={`figure mt-1 block text-3xl ${warn ? 'text-rose-400' : 'text-zinc-100'}`}>{value}</span>
    {hint && <span className="mt-1 block text-xs text-zinc-500">{hint}</span>}
  </>)
  const cls = 'anim-item lift panel block h-full p-4'
  if (onClick) return <button type="button" aria-pressed={pressed} onClick={onClick} className={`${cls} w-full text-left ${pressed ? 'ring-2 ring-brand-500' : ''}`}>{body}</button>
  return to ? <Link to={to} className={cls}>{body}</Link> : <div className={cls}>{body}</div>
}

export const useOptions = () => {
  const { programs, members } = useStore()
  return {
    programOpts: programs.filter((p) => p.active !== false).sort((a, b) => a.sort - b.sort).map((p) => ({ value: p.id, label: p.name })),
    memberOpts: members.map((m) => ({ value: m.id, label: m.name })),
  }
}

// Only whoever is in charge of the area deletes its records. Mirrors the "_lead_deletes" policies.
const AREA_OF = { leads: 'sales', campaigns: 'marketing', mktContent: 'marketing', activities: 'marketing', websiteLog: 'marketing' }
/** What I may do with the rows of a Sales or Marketing table, and its form fields: with "own only" I am the only owner to choose. */
export function useRights(collection, fields = []) {
  const { mayEdit, heads, level, me, memberName } = useStore()
  const area = AREA_OF[collection], own = area && level(area) === 'own', col = collection === 'websiteLog' ? 'doneBy' : 'ownerId'
  return {
    edits: (row) => mayEdit(collection, row), deletes: (row) => (area ? heads(area) : mayEdit(collection, row)),
    fields: own ? fields.map((f) => (f.name === col ? { ...f, options: [{ value: me, label: memberName(me) }], allowEmpty: false } : f)) : fields,
    defaults: own ? { [col]: me } : {},
  }
}

/**
 * A table of records with add / edit in a modal.
 * picture: { label, show(rows, open) } draws the records in a way that fits them; the table stays one press away.
 * columns: [{ key, label, render?(row), className? }], fields: RecordForm fields.
 */
export function CrudTable({ collection, rows, columns, fields: allFields, title, hint, addLabel = 'Add', picture, defaults = {}, toForm = (r) => r, fromForm = (d) => d, empty = 'Nothing here yet.', extra, rowClass, before, onSave }) {
  const { add, update, remove } = useStore()
  const [editing, setEditing] = useState(null)
  const views = picture ? [['picture', picture.label], ['table', 'Table']] : [['table', 'Table']]
  const [view, setView] = useView(collection, views)
  const { edits, deletes, fields, defaults: mine } = useRights(collection, allFields)
  const locked = !!editing && editing !== 'new' && !edits(editing)
  const save = (d) => {
    const data = fromForm(d)
    if (onSave) onSave(editing === 'new' ? null : editing, data)
    else if (editing === 'new') add(collection, data); else update(collection, editing.id, data)
    setEditing(null)
  }
  return (
    <section>
      <h2 className="font-display text-xl font-bold tracking-tight">{title}</h2>{hint && <p className="mt-0.5 max-w-3xl text-sm text-zinc-500">{hint}</p>}
      <div className="mb-4 mt-4 flex flex-wrap items-center gap-3">{extra}{edits() && <button className="btn-primary" onClick={() => setEditing('new')}><Plus size={15} /> {addLabel}</button>}{picture && <ViewToggle view={view} setView={setView} options={views} />}</div>
      {rows.length === 0 ? <EmptyState text={empty} /> : view === 'picture' ? picture.show(rows, setEditing) : (
        <div className="panel overflow-x-auto sm:pt-3">
          <table className="stack-table w-full min-w-[720px] text-left text-sm">
            <thead><tr className="text-xs text-zinc-500">{columns.map((c) => <th key={c.key} className={`px-3 pb-2 font-medium first:pl-5 last:pr-5 ${c.className ?? ''}`}>{c.label}</th>)}</tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} onClick={() => setEditing(r)} className={`cursor-pointer border-t border-zinc-800 transition hover:bg-white/[0.03] ${rowClass?.(r) ?? ''}`}>
                  {columns.map((c, i) => {
                    const cell = c.render ? c.render(r) : r[c.key] || <span className="text-zinc-500">–</span>
                    // The first cell is a real button, so the row opens from the keyboard and screen readers too.
                    return <td key={c.key} data-label={c.main ? undefined : c.label} className={`${c.main ? 'stack-main ' : cell === '' || cell === '–' ? 'stack-blank ' : ''}px-3 py-2.5 align-middle text-zinc-300 first:pl-5 last:pr-5 ${c.className ?? ''}`}>{i === 0 ? <button type="button" className="min-h-6 text-left hover:underline">{cell}</button> : cell}</td>
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Modal open={!!editing} title={editing === 'new' ? addLabel : locked ? title : `Edit ${title.toLowerCase().replace(/s$/, '')}`} onClose={() => setEditing(null)}>
        {editing && editing !== 'new' && before?.(editing, () => setEditing(null))}
        {editing && <RecordForm fields={fields} readOnly={locked} initial={editing === 'new' ? { ...defaults, ...mine } : toForm(editing)} onSubmit={save}
          onDelete={editing !== 'new' && deletes(editing) ? () => { remove(collection, editing.id); setEditing(null) } : undefined} />}
      </Modal>
    </section>
  )
}

export function MonthNav({ month, setMonth }) {
  return (
    <div className="flex items-center gap-1">
      <button className="btn h-9 w-9 justify-center border border-zinc-700 p-0 text-zinc-300 hover:bg-white/5" onClick={() => setMonth(prevMonth(month))} aria-label="Previous month"><ChevronLeft size={16} /></button>
      <span className="w-36 text-center text-sm font-medium text-zinc-200">{monthLabel(month)}</span>
      <button className="btn h-9 w-9 justify-center border border-zinc-700 p-0 text-zinc-300 hover:bg-white/5" onClick={() => setMonth(nextMonth(month))} aria-label="Next month"><ChevronRight size={16} /></button>
    </div>
  )
}

const Bar = ({ pct, tone = 'bg-brand-500' }) => (
  <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800"><div className={`h-full rounded-full ${tone}`} style={{ width: `${Math.max(0, Math.min(100, pct ?? 0))}%` }} /></div>
)

/** Monthly targets per program. Sales sets focus and enrolment targets; Marketing sets the conversion rate. */
export function TargetsTable({ mode, month, setMonth }) {
  const { programs, targets, leads, add, update, mayEdit } = useStore()
  const edits = mayEdit('targets')
  const rows = targetRows(programs, targets, leads, month)
  const save = (r, patch) => (r.t ? update('targets', r.t.id, patch) : add('targets', { month, programId: r.program.id, focus: false, enrolmentTarget: 0, conversionRate: 0.3, ...patch }))
  const num = (v) => Math.max(0, Number(v) || 0)
  return (
    <section className="anim-item panel overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 p-5 pb-3">
        <div>
          <h2 className="font-display text-base font-bold tracking-tight text-zinc-100">Monthly targets</h2>
          <p className="text-xs text-zinc-500">{mode === 'sales' ? 'Agree 2 or 3 focus programs and a target for each with Mukhtar on the 1st. Numbers count from the lead log.' : 'Enquiry target = enrolment target ÷ conversion rate. Start at 30% until you have real numbers.'}</p>
        </div>
        <MonthNav month={month} setMonth={setMonth} />
      </div>
      <div className="overflow-x-auto">
        <table className="stack-table w-full min-w-[820px] text-left text-sm">
          <thead><tr className="text-xs text-zinc-500">
            <th className="pb-2 pl-5 font-medium">Program</th><th className="px-3 pb-2 font-medium">Focus</th><th className="px-3 pb-2 font-medium">Target</th>
            {mode === 'sales'
              ? <><th className="px-3 pb-2 font-medium">Enquiries</th><th className="px-3 pb-2 font-medium">Enrolled (paid)</th><th className="px-3 pb-2 font-medium">Lost</th><th className="w-48 px-3 pb-2 font-medium">% of target</th><th className="pb-2 pr-5 pl-3 font-medium">Main reason lost</th></>
              : <><th className="px-3 pb-2 font-medium">Conversion</th><th className="px-3 pb-2 font-medium">Enquiry target</th><th className="w-48 px-3 pb-2 font-medium">Enquiries so far</th><th className="px-3 pb-2 font-medium">Enrolled</th><th className="pb-2 pr-5 pl-3 font-medium">Enquiry gap</th></>}
          </tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.program.id + month} className={`border-t border-zinc-800 ${r.focus ? 'bg-brand-500/[0.04]' : ''}`}>
                <td className="stack-main py-2.5 pl-5 font-medium text-zinc-200">{r.program.name}</td>
                <td data-label="Focus" className="px-3">
                  {mode === 'sales' && edits
                    ? <button onClick={() => save(r, { focus: !r.focus })} className={`rounded-full px-2 py-0.5 text-xs font-medium ${r.focus ? 'bg-brand-500/15 text-brand-400' : 'bg-zinc-800 text-zinc-500'}`}>{r.focus ? 'Focus' : 'No'}</button>
                    : r.focus ? <span className="rounded-full bg-brand-500/15 px-2 py-0.5 text-xs font-medium text-brand-400">Focus</span> : <span className="text-xs text-zinc-500">No</span>}
                </td>
                <td data-label="Target" className="px-3">
                  {mode === 'sales' && edits
                    ? <input aria-label="Target" type="number" min="0" defaultValue={r.target || ''} onBlur={(e) => num(e.target.value) !== r.target && save(r, { enrolmentTarget: num(e.target.value) })} className="input h-8 w-20" />
                    : <span className="tabular-nums">{r.target || '–'}</span>}
                </td>
                {mode === 'sales' ? <>
                  <td data-label="Enquiries" className="px-3 tabular-nums">{r.enquiries}</td>
                  <td data-label="Enrolled (paid)" className="px-3 font-semibold tabular-nums text-zinc-100">{r.enrolled}</td>
                  <td data-label="Lost" className="px-3 tabular-nums">{r.lost}</td>
                  <td data-label="% of target" className="px-3">{r.pct == null ? <span className="text-xs text-zinc-500">Set a target</span> : <div className="flex items-center gap-2"><Bar pct={r.pct} tone={r.pct >= 100 ? 'bg-emerald-500' : 'bg-brand-500'} /><span className="w-10 text-right text-xs font-semibold tabular-nums">{r.pct}%</span></div>}</td>
                  <td data-label="Main reason lost" className="pr-5 pl-3 text-xs text-zinc-400">{r.mainReason || '–'}</td>
                </> : <>
                  <td data-label="Conversion" className="px-3"><div className="flex items-center gap-1"><input aria-label="Conversion rate, percent" disabled={!edits} type="number" min="1" max="100" defaultValue={Math.round(r.rate * 100)} onBlur={(e) => { const v = Math.min(100, Math.max(1, Number(e.target.value) || 30)) / 100; if (v !== r.rate) save(r, { conversionRate: v }) }} className="input h-8 w-16" /><span className="text-xs text-zinc-500">%</span></div></td>
                  <td data-label="Enquiry target" className="px-3 font-semibold tabular-nums text-zinc-100">{r.enquiryTarget || '–'}</td>
                  <td data-label="Enquiries so far" className="px-3">{r.enquiryTarget ? <div className="flex items-center gap-2"><Bar pct={(r.enquiries / r.enquiryTarget) * 100} /><span className="w-8 text-right text-xs tabular-nums">{r.enquiries}</span></div> : <span className="tabular-nums">{r.enquiries}</span>}</td>
                  <td data-label="Enrolled" className="px-3 tabular-nums">{r.enrolled}</td>
                  <td data-label="Enquiry gap" className={`pr-5 pl-3 font-semibold tabular-nums ${r.enquiryGap ? 'text-amber-400' : 'text-emerald-400'}`}>{r.enquiryTarget ? r.enquiryGap || 'Met' : '–'}</td>
                </>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

/** Monday-review actions for a team. */
export function ActionsPanel({ team }) {
  const { teamActions, memberName, update, mayEdit } = useStore()
  const { memberOpts } = useOptions()
  const rows = teamActions.filter((a) => a.team === team).sort((a, b) => (b.weekOf || '').localeCompare(a.weekOf || '') || (a.due || '').localeCompare(b.due || ''))
  const t0 = today()
  return (
    <CrudTable collection="teamActions" title="Actions" hint="Agreed in the Monday review. Go through last week's at the start of every meeting." addLabel="Add action"
      rows={rows} defaults={{ team, weekOf: thisWeek(), status: 'Not started' }} fromForm={(d) => ({ ...d, team })}
      fields={[
        { name: 'action', label: 'Action', required: true, full: true },
        { name: 'ownerId', label: 'Owner', type: 'select', options: memberOpts, allowEmpty: true },
        { name: 'due', label: 'Due', type: 'date' },
        { name: 'weekOf', label: 'Week of', type: 'date' },
        { name: 'status', label: 'Status', type: 'select', options: ACTION_STATUSES },
        { name: 'notes', label: 'Notes', type: 'textarea' },
      ]}
      columns={[
        { key: 'weekOf', label: 'Week of', render: (r) => fmtDate(r.weekOf) },
        { key: 'action', label: 'Action', main: true, render: (r) => <span className="font-medium text-zinc-200">{r.action}</span> },
        { key: 'ownerId', label: 'Owner', render: (r) => (r.ownerId ? <span className="flex items-center gap-2"><Avatar name={memberName(r.ownerId)} size="h-6 w-6" />{memberName(r.ownerId)}</span> : '–') },
        { key: 'due', label: 'Due', render: (r) => <span className={r.due && r.due < t0 && !['Done', 'Missed'].includes(r.status) ? 'font-medium text-rose-400' : ''}>{r.due ? fmtDate(r.due) : '–'}</span> },
        { key: 'status', label: 'Status', render: (r) => (
          <select aria-label="Status" disabled={!mayEdit('teamActions', r)} value={r.status} onClick={(e) => e.stopPropagation()} onChange={(e) => update('teamActions', r.id, { status: e.target.value })} className="input h-8 w-36 py-0 text-xs">{ACTION_STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
        ) },
        { key: 'notes', label: 'Notes', render: (r) => (r.notes ? <span className="text-xs text-zinc-500">{r.notes}</span> : '') },
      ]} />
  )
}

/**
 * Weekly report for a team: numbers fill themselves, the team types the rest by Sunday 6 pm,
 * and the owner / ops admins review it.
 */
export function WeeklyReportPanel({ team, numbersFor, numberLabels, questions }) {
  const { teamReports, add, update, me, isOps, memberName, mayEdit } = useStore()
  const edits = mayEdit('teamReports')
  const [week, setWeek] = useState(thisWeek())
  const report = teamReports.find((r) => r.team === team && r.weekStart === week)
  const live = numbersFor(week)
  const nums = report?.submittedAt ? { ...live, ...report.numbers } : live
  const [answers, setAnswers] = useState(report?.answers ?? {})
  const [shownFor, setShownFor] = useState(week + (report?.id ?? ''))
  if (shownFor !== week + (report?.id ?? '')) { setShownFor(week + (report?.id ?? '')); setAnswers(report?.answers ?? {}) }
  const [note, setNote] = useState('')
  const submit = () => {
    const data = { answers, numbers: live, submittedBy: me, submittedAt: new Date().toISOString() }
    if (report) update('teamReports', report.id, data); else add('teamReports', { team, weekStart: week, ...data })
  }
  const history = teamReports.filter((r) => r.team === team && r.submittedAt).sort((a, b) => b.weekStart.localeCompare(a.weekStart))
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <section className="anim-item panel p-5 lg:col-span-2">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="font-display text-base font-bold tracking-tight text-zinc-100">Weekly report: {team}</h2><p className="text-xs text-zinc-500">Due Sunday 6 pm. Numbers fill themselves; type the rest.</p></div>
          <div className="flex items-center gap-1">
            <button className="btn h-9 w-9 justify-center border border-zinc-700 p-0 text-zinc-300 hover:bg-white/5" onClick={() => setWeek(addDaysIso(week, -7))} aria-label="Previous week"><ChevronLeft size={16} /></button>
            <span className="w-36 text-center text-sm font-medium text-zinc-200">Week of {fmtDate(week)}</span>
            <button className="btn h-9 w-9 justify-center border border-zinc-700 p-0 text-zinc-300 hover:bg-white/5 disabled:opacity-40" disabled={week >= thisWeek()} onClick={() => setWeek(addDaysIso(week, 7))} aria-label="Next week"><ChevronRight size={16} /></button>
          </div>
        </div>
        <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {numberLabels.map(([k, label, fmt]) => (
            <div key={k} className="rounded-lg bg-zinc-800/60 p-3"><p className="text-lg font-semibold tabular-nums text-zinc-100">{fmt ? fmt(nums[k]) : nums[k] ?? 0}</p><p className="text-[11px] text-zinc-500">{label}</p></div>
          ))}
        </div>
        <div className="space-y-3">
          {questions.map(([k, label, rows = 2]) => (
            <div key={k}><label className="label" htmlFor={`q-${k}`}>{label}</label>
              <textarea id={`q-${k}`} readOnly={!edits} rows={rows} value={answers[k] ?? ''} onChange={(e) => setAnswers({ ...answers, [k]: e.target.value })} className="input" /></div>
          ))}
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-zinc-500">{report?.submittedAt ? `Sent by ${memberName(report.submittedBy)}, ${new Date(report.submittedAt).toLocaleString(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' })}` : 'Not sent yet'}</p>
            {edits && <button onClick={submit} className="btn-primary"><Send size={15} /> {report?.submittedAt ? 'Update report' : 'Send to Mukhtar'}</button>}
          </div>
          {report?.reviewNote && <div className="rounded-lg border border-brand-500/30 bg-brand-500/10 p-3 text-sm text-zinc-200"><p className="mb-1 flex items-center gap-1.5 text-xs font-medium text-brand-400"><MessageSquareText size={13} /> Review</p>{report.reviewNote}</div>}
          {isOps && edits && report?.submittedAt && (
            <div className="flex gap-2 border-t border-zinc-800 pt-3">
              <input aria-label="Decision or note for the team" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Decision or note for the team" className="input" />
              <button onClick={() => { update('teamReports', report.id, { reviewNote: note || report.reviewNote || 'Reviewed', reviewedAt: new Date().toISOString() }); setNote('') }} className="btn-primary shrink-0"><Check size={15} /> {report.reviewedAt ? 'Save' : 'Mark reviewed'}</button>
            </div>
          )}
        </div>
      </section>
      <section className="anim-item panel p-5">
        <h2 className="mb-3 font-display text-base font-bold tracking-tight text-zinc-100">Past reports</h2>
        {history.length === 0 ? <p className="text-sm text-zinc-500">None yet.</p> : (
          <ul className="space-y-2">
            {history.slice(0, 12).map((r) => (
              <li key={r.id}><button onClick={() => setWeek(r.weekStart)} className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition hover:bg-white/5 ${r.weekStart === week ? 'bg-white/5' : ''}`}>
                <span className="text-zinc-200">Week of {fmtDate(r.weekStart)}</span>
                {r.reviewedAt ? <Badge value="Checked" /> : <Badge value="New" />}
              </button></li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
