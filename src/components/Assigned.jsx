// To-dos given to me, and the ones I gave to others.
import { useState } from 'react'
import { Check, UserPlus } from 'lucide-react'
import { Avatar, Modal } from './ui'
import { useStore } from '../data/store'
import { fmtDate, today } from '../data/dates'
import { byDue, canAsk } from '../data/asks'
import { dayOf } from '../data/todos'

const Due = ({ a }) => {
  if (!a.due) return null
  const t0 = today(), late = !a.doneAt && a.due < t0
  return <span className={late ? 'font-medium text-rose-400' : ''}>{late ? `was due ${fmtDate(a.due)}` : a.due === t0 ? 'due today' : `due ${fmtDate(a.due)}`}</span>
}

/** Give one to-do to one or more people. */
function AssignForm({ ask, people, onClose }) {
  const { add, update, error, memberName } = useStore()
  const [f, setF] = useState({ title: ask?.title || '', due: ask?.due || '', note: ask?.note || '' })
  const [to, setTo] = useState([])
  const [q, setQ] = useState('')
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const shown = people.filter((m) => m.name.toLowerCase().includes(q.trim().toLowerCase()))
  const save = async (e) => {
    e.preventDefault()
    const item = { title: f.title.trim(), due: f.due, note: f.note.trim() }
    if (!item.title) { setProblem('Write what needs doing.'); return }
    if (!ask && !to.length) { setProblem('Choose at least one person.'); return }
    setBusy(true)
    const missed = []
    if (ask) { if (!await update('asks', ask.id, item)) missed.push(ask.memberId) } else for (const memberId of to) if (!await add('asks', { ...item, memberId })) missed.push(memberId)
    setBusy(false)
    if (!missed.length) onClose()
    else { setTo(missed); setProblem(`Not saved for ${missed.map(memberName).join(', ')}. ${error || 'Try again.'}`) }
  }
  return (
    <Modal open title={ask ? `Change the to-do for ${memberName(ask.memberId)}` : 'Assign a to-do'} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <div><label className="label" htmlFor="as-title">What needs doing?</label><input id="as-title" required maxLength={300} className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="e.g. Check the SPIKE kits before Friday" /></div>
        {!ask && <fieldset>
          <legend className="label">Who does it?{to.length > 0 && ` ${to.length} chosen`}</legend>
          {people.length > 8 && <input type="search" aria-label="Find a person" className="input mb-2" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a person" />}
          <div className="max-h-52 overflow-y-auto rounded-lg border border-zinc-700 p-1">
            {shown.map((m) => (
              <label key={m.id} className={`flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm ${to.includes(m.id) ? 'bg-brand-500/10' : 'hover:bg-white/[0.04]'}`}>
                <input type="checkbox" className="h-4 w-4 accent-brand-500" checked={to.includes(m.id)} onChange={(e) => { setProblem(''); setTo((x) => (e.target.checked ? [...x, m.id] : x.filter((i) => i !== m.id))) }} />
                <Avatar name={m.name} size="h-6 w-6" /><span className="min-w-0 flex-1 truncate text-zinc-200">{m.name}</span><span className="truncate text-xs text-zinc-500">{m.role}</span>
              </label>
            ))}
            {!shown.length && <p className="p-2 text-sm text-zinc-500">Nobody matches.</p>}
          </div>
        </fieldset>}
        <div><label className="label" htmlFor="as-due">Due date (optional)</label><input id="as-due" type="date" className="input" value={f.due} onChange={(e) => setF({ ...f, due: e.target.value })} /></div>
        <div><label className="label" htmlFor="as-note">Details (optional)</label><textarea id="as-note" rows={2} maxLength={2000} className="input" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></div>
        {problem && <p role="alert" className="text-sm font-medium text-rose-400">{problem}</p>}
        <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={onClose}>Cancel</button><button type="submit" className="btn-primary" disabled={busy}>{ask ? 'Save' : to.length > 1 ? `Assign to ${to.length} people` : 'Assign'}</button></div>
      </form>
    </Modal>
  )
}

/** My day: what others asked me to do. Hidden when there is nothing. */
export function GivenToMe() {
  const { me, asks, update, memberName, previewing } = useStore()
  const t0 = today()
  const mine = asks.filter((a) => a.memberId === me && (!a.doneAt || dayOf(a.doneAt) === t0)).sort((a, b) => !!a.doneAt - !!b.doneAt || byDue(a, b))
  if (!mine.length) return null
  const left = mine.filter((a) => !a.doneAt).length
  return (
    <section aria-labelledby="given-to-me" className="panel p-5">
      <h2 id="given-to-me" className="text-base font-semibold text-zinc-100">Assigned to you <span className="ml-1 text-sm font-normal text-zinc-500">{left ? `${left} to do` : 'all done'}</span></h2>
      <ul className="mt-2 divide-y divide-zinc-800">
        {mine.map((a) => (
          <li key={a.id} className="flex items-start gap-2 py-2.5">
            <button type="button" role="checkbox" aria-checked={!!a.doneAt} aria-label={a.title} disabled={!!previewing} onClick={() => update('asks', a.id, { doneAt: a.doneAt ? '' : new Date().toISOString() })} className="flex h-7 w-7 shrink-0 items-center justify-center rounded">
              <span className={`flex h-[1.15rem] w-[1.15rem] items-center justify-center rounded border-[1.5px] ${a.doneAt ? 'border-brand-500 bg-brand-500 text-on-brand' : 'border-zinc-500 bg-zinc-900'}`}>{a.doneAt && <Check size={13} strokeWidth={3} aria-hidden="true" />}</span>
            </button>
            <div className="min-w-0 flex-1 pt-0.5">
              <p className={`break-words ${a.doneAt ? 'text-zinc-500 line-through' : 'text-zinc-100'}`}>{a.title}</p>
              {a.note && <p className="whitespace-pre-line break-words text-sm text-zinc-400">{a.note}</p>}
              <p className="text-xs text-zinc-500">From {a.fromId ? memberName(a.fromId) : 'someone who left'}{a.due && ', '}<Due a={a} /></p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** My day: what I asked others to do, for those who may assign. */
export function GivenByMe() {
  const { me, members, asks, remove, memberName, previewing } = useStore()
  const [form, setForm] = useState(null)
  const [taking, setTaking] = useState('')
  const [all, setAll] = useState(false)
  const row = members.find((m) => m.id === me)
  const people = members.filter((m) => canAsk(row, m)).sort((a, b) => a.name.localeCompare(b.name))
  const given = asks.filter((a) => a.fromId === me)
  if (!people.length && !given.length) return null
  const weekAgo = Date.now() - 7 * 864e5
  const open = given.filter((a) => !a.doneAt).sort(byDue)
  const done = given.filter((a) => a.doneAt && Date.parse(a.doneAt) > weekAgo).sort((a, b) => b.doneAt.localeCompare(a.doneAt))
  return (
    <section aria-labelledby="given-by-me" className="panel p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="given-by-me" className="text-base font-semibold text-zinc-100">You assigned <span className="ml-1 text-sm font-normal text-zinc-500">{open.length} open</span></h2>
        {people.length > 0 && <button type="button" className="btn-primary" disabled={!!previewing} onClick={() => setForm({})}><UserPlus size={16} aria-hidden="true" /> Assign a to-do</button>}
      </div>
      {!open.length && !done.length && <p className="mt-2 text-sm text-zinc-500">Give someone a to-do. They get an alert, and you get one when it is done.</p>}
      {open.length > 0 && <ul className="mt-2 divide-y divide-zinc-800">
        {(all ? open : open.slice(0, 3)).map((a) => (
          <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
            <Avatar name={memberName(a.memberId)} size="h-7 w-7" />
            <div className="min-w-0 flex-1"><p className="break-words text-sm text-zinc-100">{a.title}</p><p className="text-xs text-zinc-500">{memberName(a.memberId)}{a.due && ', '}<Due a={a} /></p></div>
            {!previewing && (taking === a.id
              ? <span className="flex items-center gap-2 text-sm"><span className="text-zinc-200">Take it back?</span><button type="button" className="btn-ghost" onClick={() => setTaking('')}>No</button><button type="button" className="btn-primary" onClick={() => remove('asks', a.id)}>Yes</button></span>
              : <span className="flex gap-3 text-sm font-medium"><button type="button" className="min-h-7 text-brand-400 hover:underline" aria-label={`Change ${a.title}`} onClick={() => setForm(a)}>Change</button><button type="button" className="min-h-7 text-rose-400 hover:underline" aria-label={`Take back ${a.title}`} onClick={() => setTaking(a.id)}>Take back</button></span>)}
          </li>
        ))}
      </ul>}
      {open.length > 3 && <button type="button" aria-expanded={all} className="min-h-7 text-sm font-medium text-brand-400 hover:underline" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${open.length}`}</button>}
      {done.length > 0 && <details className="mt-2 text-sm"><summary className="min-h-7 cursor-pointer font-medium text-zinc-300">Finished in the last 7 days, {done.length}</summary>
        <ul className="mt-1 space-y-1.5">{done.map((a) => <li key={a.id} className="flex items-start gap-2 text-zinc-300"><Check size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-emerald-400" /><span className="min-w-0 break-words">{a.title}<span className="text-zinc-500">, {memberName(a.memberId)}, {fmtDate(dayOf(a.doneAt))}</span></span></li>)}</ul>
      </details>}
      {form && <AssignForm ask={form.id ? form : null} people={people} onClose={() => setForm(null)} />}
    </section>
  )
}
