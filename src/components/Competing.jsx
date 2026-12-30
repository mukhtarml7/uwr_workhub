// Students in competitions: add them, and the list on a student's own page.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, Trophy } from 'lucide-react'
import { useStore } from '../data/store'
import { Badge, Modal } from './ui'
import { StudentPicker } from './YearPlans'
import { ENTRY_STATUSES, inOrder, isOver } from '../data/competitions'
import { attended } from '../data/practices'
import { fmtDay } from '../data/dates'

export const entry = (competitionId, studentId, teamId = '') => ({ competitionId, studentId, teamId, status: 'To register', feePaid: false, consent: false, note: '' })

export function AddEntrants({ competition, teams, onClose }) {
  const { students, entries, bulk } = useStore()
  const [who, setWho] = useState([])
  const [teamId, setTeamId] = useState('')
  const [busy, setBusy] = useState(false)
  const inIt = new Set(entries.filter((e) => e.competitionId === competition.id).map((e) => e.studentId))
  const save = async (e) => {
    e.preventDefault(); setBusy(true)
    if (await bulk('entries', [], who.map((s) => entry(competition.id, s, teamId)))) onClose(); else setBusy(false)
  }
  return (
    <Modal open title={`Add students to ${competition.name}`} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <StudentPicker students={students.filter((s) => s.status === 'Active' && !inIt.has(s.id))} value={who} onChange={setWho} />
        {teams.length > 0 && <div><label className="label" htmlFor="ae-team">Team</label><select id="ae-team" className="input" value={teamId} onChange={(e) => setTeamId(e.target.value)}><option value="">No team yet</option>{teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></div>}
        <div className="flex justify-end"><button type="submit" className="btn-primary" disabled={busy || !who.length}>{who.length ? `Add ${who.length} ${who.length === 1 ? 'student' : 'students'}` : 'Add students'}</button></div>
      </form>
    </Modal>
  )
}

/** The competitions on a student's own page. */
export function StudentCompetitions({ studentId }) {
  const { competitions, compTeams, entries, practices, can, add, update, remove } = useStore()
  const runs = can('competitions')
  const [adding, setAdding] = useState(false)
  const mine = entries.filter((e) => e.studentId === studentId)
  const open = inOrder(competitions).filter((c) => !isOver(c) && !mine.some((e) => e.competitionId === c.id))
  if (!mine.length && !runs) return null
  return (
    <section className="panel p-5">
      <div className="mb-3 flex items-center justify-between"><h2 className="font-display text-base font-bold tracking-tight">Competitions</h2>{runs && <button className="btn-ghost h-8 px-2 text-xs" onClick={() => setAdding(true)}><Plus size={14} /> Add to a competition</button>}</div>
      {!mine.length ? <p className="text-sm text-zinc-500">Not in a competition.</p> : (
        <ul className="divide-y divide-zinc-700/70">
          {mine.map((e) => {
            const at = attended(studentId, practices.filter((p) => p.competitionId === e.competitionId))
            const c = competitions.find((x) => x.id === e.competitionId), team = compTeams.find((t) => t.id === e.teamId)
            return c && (
              <li key={e.id} className="flex flex-wrap items-center gap-3 py-2.5 text-sm">
                <Trophy size={18} className="text-zinc-500" aria-hidden="true" />
                <span className="min-w-0 flex-1"><Link to={`/competitions/${c.id}`} className="inline-block min-h-6 font-medium text-zinc-200 hover:underline">{c.name}</Link><span className="block text-xs text-zinc-500">{[c.eventDate && fmtDay(c.eventDate), team ? `team ${team.name}` : 'no team yet', team?.result, at.of > 0 && `came to ${at.came} of ${at.of} trainings`].filter(Boolean).join(', ')}</span></span>
                {runs ? <select aria-label={`Registration for ${c.name}`} className="input h-8 w-36 py-0 text-xs" value={e.status} onChange={(x) => update('entries', e.id, { status: x.target.value })}>{ENTRY_STATUSES.map((s) => <option key={s}>{s}</option>)}</select> : <Badge value={e.status} />}
                {runs && e.status === 'Withdrawn' && <button className="btn-ghost h-8 px-2 text-xs" onClick={() => remove('entries', e.id)} aria-label={`Remove from ${c.name}`}>Remove</button>}
              </li>
            )
          })}
        </ul>
      )}
      {adding && (
        <Modal open title="Add to a competition" onClose={() => setAdding(false)}>
          {!open.length ? <p className="text-sm text-zinc-300">No other competition is coming up. <Link to="/competitions" className="font-medium text-brand-400 underline underline-offset-4">Add one first</Link></p> : (
            <ul className="divide-y divide-zinc-700/70">
              {open.map((c) => <li key={c.id} className="flex items-center gap-3 py-2.5 text-sm"><span className="min-w-0 flex-1"><span className="block font-medium text-zinc-200">{c.name}</span><span className="text-xs text-zinc-500">{[c.eventDate && fmtDay(c.eventDate), c.registerBy && `register by ${fmtDay(c.registerBy)}`].filter(Boolean).join(', ') || 'No dates yet'}</span></span>
                <button className="btn-primary h-8 px-3 text-xs" aria-label={`Add to ${c.name}`} onClick={async () => { if (await add('entries', entry(c.id, studentId))) setAdding(false) }}>Add</button></li>)}
            </ul>
          )}
        </Modal>
      )}
    </section>
  )
}
