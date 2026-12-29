import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Plus, ChevronRight, Trash2, ArrowRightLeft, Sparkles, CalendarDays, Printer } from 'lucide-react'
import { Button } from '@astryxdesign/core/Button'
import { useStore } from '../data/store'
import { Avatar, DateLeaf, EmptyState, Modal, PageHeader, People, Ring } from '../components/ui'
import { TEAMS, ACTION_STATUSES } from '../data/constants'
import { teamsOf } from '../data/teams'
import { today, mondayOf, addDaysIso, fmtDate, DAY_NAMES } from '../data/dates'

// Regular meetings. Pick one and the teams and people fill in.
export const SERIES = [
  { title: 'Sales & Marketing weekly', teams: ['Sales', 'Marketing'] },
  { title: 'Operations weekly', teams: ['Operations'] },
  { title: 'Technical weekly', teams: ['Technical'] },
]
const AGENDA = '1. Last week\'s actions: done or carried over\n2. Numbers for last week\n3. What is coming up this week\n4. Blockers and decisions\n5. Actions for this week'

/** The week runs Monday to Friday (the weekend is Saturday and Sunday). */
export const fridayOf = (iso) => addDaysIso(mondayOf(iso), 4)

const firstName = (n = '') => n.split(/\s+/)[0].replace(/\.$/, '').toLowerCase()

/**
 * Pull actions out of the notes: lines that start with "@Name" or "Action:".
 * "@Noor call every new lead by Wed" gives Noor, "call every new lead", due Wednesday of that week.
 */
export function actionsFromNotes(notes, members, meetingDate) {
  const mon = mondayOf(meetingDate)
  return String(notes || '').split('\n').map((l) => l.replace(/^[-•*]\s*(\[\s?\]\s*)?/, '').trim()).flatMap((l) => {
    let m = l.match(/^@(\S+)\s+(.+)$/)
    let owner = null, text = ''
    if (m) { owner = members.find((x) => firstName(x.name) === m[1].replace(/[,:]$/, '').toLowerCase()); text = m[2] } else {
      m = l.match(/^(?:action|todo|to do)\s*[:-]\s*(.+)$/i)
      if (!m) return []
      text = m[1]
      const at = text.match(/@(\S+)/)
      if (at) { owner = members.find((x) => firstName(x.name) === at[1].replace(/[,:.]$/, '').toLowerCase()); text = text.replace(at[0], '').replace(/\s{2,}/g, ' ') }
    }
    let due = addDaysIso(mon, 4)
    const by = text.match(/\s*\bby\s+(mon|tue|wed|thu|fri)[a-z]*\.?\s*$/i)
    if (by) { due = addDaysIso(mon, DAY_NAMES.findIndex((d) => d.toLowerCase() === by[1].toLowerCase())); text = text.slice(0, by.index) }
    text = text.replace(/^[,:\s]+/, '').trim()
    return text ? [{ action: text.charAt(0).toUpperCase() + text.slice(1), ownerId: owner?.id || '', due }] : []
  })
}

function NewMeeting({ onClose }) {
  const { members, add, isOps, myTeam, myTeams } = useStore()
  const navigate = useNavigate()
  const series = SERIES.filter((s) => isOps || s.teams.some((t) => myTeams.includes(t)))
  const t0 = today()
  const [f, setF] = useState(() => {
    const s = series[0] || { title: '', teams: myTeam ? [myTeam] : [] }
    return { pick: s.title || 'custom', title: s.title, teams: s.teams, date: t0, attendees: members.filter((m) => teamsOf(m).some((t) => s.teams.includes(t))).map((m) => m.id) }
  })
  const pick = (title) => {
    const s = SERIES.find((x) => x.title === title)
    setF((p) => (s ? { ...p, pick: title, title: s.title, teams: s.teams, attendees: members.filter((m) => teamsOf(m).some((t) => s.teams.includes(t))).map((m) => m.id) } : { ...p, pick: 'custom', title: '' }))
  }
  const toggle = (k, v) => setF((p) => ({ ...p, [k]: p[k].includes(v) ? p[k].filter((x) => x !== v) : [...p[k], v] }))
  const save = async (e) => {
    e.preventDefault()
    const rec = await add('meetings', { title: f.title.trim(), teams: f.teams, date: f.date, attendees: f.attendees, agenda: AGENDA, notes: '', decisions: '' })
    onClose()
    if (rec?.id) navigate(`/meetings/${rec.id}`)
  }
  const teamChoices = isOps ? TEAMS : TEAMS.filter((t) => myTeams.includes(t))
  return (
    <form onSubmit={save} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="mt-series">Meeting</label>
          <select id="mt-series" className="input" value={f.pick} onChange={(e) => pick(e.target.value)}>
            {series.map((s) => <option key={s.title}>{s.title}</option>)}
            <option value="custom">Another meeting</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="mt-date">Date</label>
          <input id="mt-date" type="date" required className="input" value={f.date} onChange={(e) => setF((p) => ({ ...p, date: e.target.value }))} />
        </div>
      </div>
      {f.pick === 'custom' && (
        <div>
          <label className="label" htmlFor="mt-title">Name</label>
          <input id="mt-title" required className="input" placeholder="e.g. Camp planning" value={f.title} onChange={(e) => setF((p) => ({ ...p, title: e.target.value }))} />
        </div>
      )}
      <fieldset>
        <legend className="label">Teams</legend>
        <div className="flex flex-wrap gap-3">
          {teamChoices.map((t) => <label key={t} className="flex items-center gap-2 text-sm text-zinc-300"><input type="checkbox" checked={f.teams.includes(t)} onChange={() => toggle('teams', t)} /> {t}</label>)}
        </div>
      </fieldset>
      <fieldset>
        <legend className="label">Who attends</legend>
        <div className="grid max-h-48 gap-1.5 overflow-y-auto sm:grid-cols-2">
          {members.map((m) => <label key={m.id} className="flex items-center gap-2 text-sm text-zinc-300"><input type="checkbox" checked={f.attendees.includes(m.id)} onChange={() => toggle('attendees', m.id)} /> {m.name}<span className="text-xs text-zinc-500">{m.team}</span></label>)}
        </div>
      </fieldset>
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
        <button type="submit" className="btn-primary" disabled={!f.title.trim() || !f.teams.length}>Start minutes</button>
      </div>
    </form>
  )
}

/** My open actions from meetings, due this week or earlier. */
export function useMyMeetingActions() {
  const { teamActions, meetings, me } = useStore()
  const fri = fridayOf(today())
  return teamActions
    .filter((a) => a.ownerId === me && a.status !== 'Done' && a.status !== 'Missed' && (!a.due || a.due <= fri))
    .map((a) => ({ ...a, meeting: meetings.find((m) => m.id === a.meetingId) }))
    .sort((a, b) => (a.due || '9').localeCompare(b.due || '9'))
}

export default function Meetings() {
  const { meetings, teamActions, update, memberName } = useStore()
  const navigate = useNavigate()
  const [creating, setCreating] = useState(false)
  const mine = useMyMeetingActions()
  const t0 = today()
  const rows = [...meetings].sort((a, b) => b.date.localeCompare(a.date) || String(b.createdAt).localeCompare(String(a.createdAt)))
  return (
    <>
      <PageHeader title="Meetings" subtitle="Weekly team meetings. The minutes turn into this week's to-dos, and each meeting starts with last week's list."
        action={<Button variant="primary" label="New meeting" icon={<Plus size={16} />} onClick={() => setCreating(true)} />} />

      <section className="anim-item panel mb-6">
        <div className="px-5 pb-1 pt-4">
          <h2 className="font-display text-base font-bold tracking-tight text-zinc-100">Your actions this week</h2>
          <p className="text-xs text-zinc-500">From meeting minutes. They also show on Home and in your daily report.</p>
        </div>
        {mine.length ? (
          <ul className="divide-y divide-zinc-700/70">
            {mine.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block text-sm text-zinc-100">{a.action}</span>
                  <span className={`block text-xs ${a.due && a.due < t0 ? 'text-rose-400' : 'text-zinc-500'}`}>{a.due ? `Due ${fmtDate(a.due)}` : 'No date'}{a.meeting ? `, from ${a.meeting.title}` : ''}</span>
                </span>
                <label className="sr-only" htmlFor={`my-${a.id}`}>Status</label>
                <select id={`my-${a.id}`} className="input h-8 w-36 py-0 text-xs" value={a.status} onChange={(e) => update('teamActions', a.id, { status: e.target.value })}>{ACTION_STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
              </li>
            ))}
          </ul>
        ) : <p className="px-5 pb-5 pt-2 text-sm text-zinc-500">Nothing open for you this week.</p>}
      </section>

      <section className="anim-item panel">
        <h2 className="px-5 pb-1 pt-4 font-display text-base font-bold tracking-tight text-zinc-100">All meetings</h2>
        {rows.length ? (
          <ul className="divide-y divide-zinc-700/70">
            {rows.map((m) => {
              const acts = teamActions.filter((a) => a.meetingId === m.id)
              const done = acts.filter((a) => a.status === 'Done').length
              return (
                <li key={m.id}>
                  <button onClick={() => navigate(`/meetings/${m.id}`)} className="flex w-full items-center gap-4 px-5 py-3.5 text-left transition-colors hover:bg-white/[0.03]">
                    <DateLeaf date={m.date} tone={m.date === t0 ? 'var(--color-leaf)' : undefined} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-display text-lg sm:truncate font-bold tracking-tight text-zinc-100">{m.title}</span>
                      <span className="block truncate text-sm text-zinc-500">{m.teams.join(', ')}{m.notes ? '' : ', no minutes yet'}</span>
                    </span>
                    <span className="hidden sm:block"><People names={m.attendees.map(memberName)} max={4} /></span>
                    {acts.length ? <Ring pct={Math.round((done / acts.length) * 100)} size={48} label={`${done} of ${acts.length} actions done`}>{done}/{acts.length}</Ring> : <span className="w-12 text-center text-xs text-zinc-500">No actions</span>}
                    <ChevronRight size={16} className="text-zinc-500" aria-hidden="true" />
                  </button>
                </li>
              )
            })}
          </ul>
        ) : <div className="p-5"><EmptyState text={`No meetings yet. Start the first one with New meeting, for example the ${SERIES[0].title} on Monday.`} /></div>}
      </section>

      <Modal open={creating} title="New meeting" onClose={() => setCreating(false)} width={560}>
        <NewMeeting onClose={() => setCreating(false)} />
      </Modal>
    </>
  )
}

function ActionRow({ a, people, onCarry, onDelete }) {
  const { update, memberName } = useStore()
  const t0 = today()
  return (
    <li className="flex items-start gap-3 px-5 py-3">
      <Avatar name={memberName(a.ownerId)} size="h-7 w-7" />
      <span className="min-w-0 flex-1">
        <span className={`block text-sm ${a.status === 'Done' ? 'text-zinc-500 line-through' : 'text-zinc-100'}`}>{a.action}</span>
        <span className={`block text-xs ${a.due && a.due < t0 && a.status !== 'Done' ? 'text-rose-400' : 'text-zinc-500'}`}>{a.ownerId ? memberName(a.ownerId) : 'No owner'}{a.due ? `, due ${fmtDate(a.due)}` : ''}</span>
        <span className="mt-2 flex flex-wrap items-center gap-2">
          {people && (
            <>
              <label className="sr-only" htmlFor={`own-${a.id}`}>Owner</label>
              <select id={`own-${a.id}`} className="input h-8 w-36 py-0 text-xs" value={a.ownerId || ''} onChange={(e) => update('teamActions', a.id, { ownerId: e.target.value })}>
                <option value="">No owner</option>{people.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </>
          )}
          <label className="sr-only" htmlFor={`st-${a.id}`}>Status</label>
          <select id={`st-${a.id}`} className="input h-8 w-32 py-0 text-xs" value={a.status} onChange={(e) => update('teamActions', a.id, { status: e.target.value })}>{ACTION_STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
          {onCarry && a.status !== 'Done' && <button className="btn-ghost h-8 px-2 text-xs" onClick={() => onCarry(a)}><ArrowRightLeft size={14} aria-hidden="true" /> Carry over</button>}
          {onDelete && <button className="btn-ghost ml-auto h-8 px-2 text-zinc-500" aria-label={`Delete ${a.action}`} onClick={() => onDelete(a)}><Trash2 size={14} aria-hidden="true" /></button>}
        </span>
      </span>
    </li>
  )
}

export function MeetingDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { meetings, teamActions, members, memberName, add, update, remove, isOps, me } = useStore()
  const m = meetings.find((x) => x.id === id)
  const [text, setText] = useState({})
  const [draft, setDraft] = useState({ action: '', ownerId: '', due: '' })
  const [found, setFound] = useState(null)

  const earlier = useMemo(() => {
    if (!m) return []
    const prevIds = new Set(meetings.filter((x) => x.title === m.title && x.id !== m.id && (x.date < m.date || (x.date === m.date && String(x.createdAt) < String(m.createdAt)))).map((x) => x.id))
    const last = meetings.filter((x) => prevIds.has(x.id)).sort((a, b) => b.date.localeCompare(a.date))[0]
    // Everything from the last meeting, plus anything still open from older ones.
    return teamActions.filter((a) => prevIds.has(a.meetingId) && (a.meetingId === last?.id || !['Done', 'Missed'].includes(a.status)))
  }, [m, meetings, teamActions])

  if (!m) return <EmptyState text="This meeting is not available." />
  const mon = mondayOf(m.date), fri = fridayOf(m.date)
  const people = [...members].sort((a, b) => Number(m.attendees.includes(b.id)) - Number(m.attendees.includes(a.id)) || a.name.localeCompare(b.name))
  const actions = teamActions.filter((a) => a.meetingId === m.id).sort((a, b) => (a.due || '9').localeCompare(b.due || '9'))
  const teamFor = (ownerId) => {
    const t = members.find((x) => x.id === ownerId)?.team
    return TEAMS.includes(t) && (m.teams.includes(t) || !m.teams.length) ? t : (m.teams[0] || t || 'Operations')
  }
  const addAction = (a) => add('teamActions', { team: teamFor(a.ownerId), weekOf: mon, action: a.action, ownerId: a.ownerId, due: a.due || fri, status: 'Not started', notes: '', meetingId: m.id })
  const submit = (e) => { e.preventDefault(); if (!draft.action.trim()) return; addAction({ ...draft, action: draft.action.trim() }); setDraft({ action: '', ownerId: draft.ownerId, due: '' }) }
  const carry = (a) => update('teamActions', a.id, { meetingId: m.id, weekOf: mon, due: fri, status: a.status === 'Missed' ? 'Not started' : a.status })
  const value = (k) => (k in text ? text[k] : m[k])
  const saveText = (k) => { if (k in text && text[k] !== m[k]) update('meetings', m.id, { [k]: text[k] }) }
  const findActions = () => {
    const list = actionsFromNotes(value('notes'), members, m.date).filter((x) => !actions.some((a) => a.action === x.action))
    setFound(list)
  }
  const canDelete = isOps || m.createdBy === me

  return (
    <>
      <p className="mb-3 text-sm max-md:hidden"><Link to="/meetings" className="text-zinc-500 hover:text-zinc-300">Meetings</Link></p>
      <PageHeader title={m.title} subtitle={`${new Date(m.date + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}, ${m.teams.join(' and ')}. Actions are due by ${fmtDate(fri)}.`}
        action={canDelete ? <Button label="Delete meeting" icon={<Trash2 size={15} />} onClick={() => { if (window.confirm('Delete this meeting? Its actions stay on the team list.')) { remove('meetings', m.id); navigate('/meetings') } }} /> : null} />
      <div className="mb-5 flex flex-wrap items-center gap-2">
        {m.attendees.map((pid) => <span key={pid} className="flex items-center gap-1.5 rounded-full bg-white/5 py-0.5 pl-0.5 pr-2.5 text-xs text-zinc-300"><Avatar name={memberName(pid)} size="h-6 w-6" /> {memberName(pid)}</span>)}
        <span className="sm:ml-auto print:hidden"><Button label="Print or save PDF" icon={<Printer size={15} />} onClick={() => window.print()} /></span>
      </div>

      <div className="grid gap-5 xl:grid-cols-5">
        <div className="space-y-5 xl:col-span-3">
          <section className="anim-item panel">
            <div className="px-5 pb-1 pt-4">
              <h2 className="font-display text-base font-bold tracking-tight text-zinc-100">1. Last week's actions</h2>
              <p className="text-xs text-zinc-500">Go through these first. Mark each one done or missed, or carry it over to this week.</p>
            </div>
            {earlier.length
              ? <ul className="divide-y divide-zinc-700/70">{earlier.map((a) => <ActionRow key={a.id} a={a} onCarry={carry} />)}</ul>
              : <p className="px-5 pb-5 pt-2 text-sm text-zinc-500">Nothing from an earlier {m.title}.</p>}
          </section>

          <section className="anim-item panel p-5">
            <h2 className="mb-3 font-display text-base font-bold tracking-tight text-zinc-100">2. Minutes</h2>
            <label className="label" htmlFor="mt-agenda">Agenda</label>
            <textarea id="mt-agenda" rows={5} className="input mb-4" value={value('agenda')} onChange={(e) => setText((p) => ({ ...p, agenda: e.target.value }))} onBlur={() => saveText('agenda')} />
            <label className="label" htmlFor="mt-notes">Notes</label>
            <textarea id="mt-notes" rows={10} className="input mb-1" placeholder={'What was discussed. Write actions as their own lines:\n@Noor call every new lead by Wed\nAction: book the camp venue @Hana'} value={value('notes')} onChange={(e) => setText((p) => ({ ...p, notes: e.target.value }))} onBlur={() => saveText('notes')} />
            <p className="mb-4 text-xs text-zinc-500">Saved when you click away. A line starting with @Name or "Action:" can become an action.</p>
            <label className="label" htmlFor="mt-decisions">Decisions</label>
            <textarea id="mt-decisions" rows={3} className="input" value={value('decisions')} onChange={(e) => setText((p) => ({ ...p, decisions: e.target.value }))} onBlur={() => saveText('decisions')} />
          </section>
        </div>

        <section className="anim-item panel self-start xl:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-2 px-5 pb-1 pt-4">
            <div>
              <h2 className="font-display text-base font-bold tracking-tight text-zinc-100">3. Actions for this week</h2>
              <p className="text-xs text-zinc-500">Each one lands on its owner's Home and daily report.</p>
            </div>
            <button className="btn-ghost h-8 px-2 text-xs" onClick={findActions}><Sparkles size={14} aria-hidden="true" /> Find actions in notes</button>
          </div>
          {found && (
            <div className="mx-5 my-3 rounded-lg border border-dashed border-zinc-700 p-3">
              {found.length ? (
                <>
                  <p className="mb-2 text-xs text-zinc-400">Found {found.length} in the notes:</p>
                  <ul className="mb-3 space-y-1 text-sm text-zinc-200">{found.map((x) => <li key={x.action}>{x.action}<span className="text-xs text-zinc-500">, {x.ownerId ? memberName(x.ownerId) : 'no owner'}, due {fmtDate(x.due)}</span></li>)}</ul>
                  <div className="flex gap-2"><button className="btn-primary h-8 px-3 text-xs" onClick={() => { found.forEach(addAction); setFound(null) }}>Add {found.length} action{found.length === 1 ? '' : 's'}</button><button className="btn-ghost h-8 px-3 text-xs" onClick={() => setFound(null)}>Cancel</button></div>
                </>
              ) : <p className="text-xs text-zinc-400">No new action lines found. Start a line with @Name or "Action:". <button className="underline" onClick={() => setFound(null)}>Close</button></p>}
            </div>
          )}
          {actions.length > 0 && <ul className="divide-y divide-zinc-700/70">{actions.map((a) => <ActionRow key={a.id} a={a} people={people} onDelete={(x) => remove('teamActions', x.id)} />)}</ul>}
          <form onSubmit={submit} className="grid gap-2 border-t border-zinc-700/70 p-5 sm:grid-cols-6">
            <label className="sr-only" htmlFor="na-text">New action</label>
            <input id="na-text" className="input sm:col-span-6" placeholder="Add an action, then press Enter" value={draft.action} onChange={(e) => setDraft((p) => ({ ...p, action: e.target.value }))} />
            <label className="sr-only" htmlFor="na-owner">Owner</label>
            <select id="na-owner" className="input sm:col-span-3" value={draft.ownerId} onChange={(e) => setDraft((p) => ({ ...p, ownerId: e.target.value }))}>
              <option value="">Owner</option>{people.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
            <label className="sr-only" htmlFor="na-due">Due</label>
            <input id="na-due" type="date" className="input sm:col-span-2" value={draft.due || fri} min={mon} onChange={(e) => setDraft((p) => ({ ...p, due: e.target.value }))} />
            <button type="submit" className="btn-primary sm:col-span-1" disabled={!draft.action.trim()} aria-label="Add action"><Plus size={16} aria-hidden="true" /></button>
          </form>
          {actions.length > 0 && (
            <p className="flex items-center gap-1.5 px-5 pb-4 text-xs text-zinc-500"><CalendarDays size={13} aria-hidden="true" /> {actions.filter((a) => a.status === 'Done').length} of {actions.length} done</p>
          )}
        </section>
      </div>
    </>
  )
}
