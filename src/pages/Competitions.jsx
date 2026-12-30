// Competitions: dates, teams, coaches, and which students are in each one.
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Banknote, CalendarClock, CalendarDays, ExternalLink, MapPin, Pencil, Plus, Printer, UserPlus, UserRound, UsersRound } from 'lucide-react'
import { useStore } from '../data/store'
import { Avatar, Badge, EmptyState, Modal, PageHeader, Pills, RecordForm } from '../components/ui'
import { Facts } from '../components/ui/card'
import { pageArt } from '../components/PageArt'
import { CompetitionTraining } from '../components/Practice'
import { AddEntrants } from '../components/Competing'
import { ENTRY_STATUSES, closing, inOrder, isOver, phaseOf } from '../data/competitions'
import { isTrainer } from '../data/training'
import { daysFromToday, fmtDate, fmtDay } from '../data/dates'

const PodiumArt = pageArt('/competitions').Art

const many = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`
const useCoaches = () => useStore().members.filter((m) => isTrainer(m) || ['ops', 'admin'].includes(m.access) || (m.alsoTeams || []).includes('Competitions')).map((m) => ({ value: m.id, label: m.name }))
const fields = (coaches) => [
  { name: 'name', label: 'Competition', required: true, placeholder: 'FIRST Tech Challenge' },
  { name: 'season', label: 'Season or theme', placeholder: '2026-27' },
  { name: 'registerBy', label: 'Register by', type: 'date' },
  { name: 'coachId', label: 'Head coach', type: 'select', options: coaches, allowEmpty: true },
  { name: 'eventDate', label: 'Event starts', type: 'date' },
  { name: 'endDate', label: 'Event ends (if longer)', type: 'date' },
  { name: 'location', label: 'Place' },
  { name: 'fee', label: 'Fee', placeholder: 'AED 500 per student' },
  { name: 'link', label: 'Website', full: true, placeholder: 'https://' },
  { name: 'note', label: 'Notes (rules, age groups, what to bring)', type: 'textarea' },
]

export default function Competitions() {
  const { competitions, compTeams, entries, add, can, memberName } = useStore()
  const runs = can('competitions')
  const [show, setShow] = useState('coming')
  const [adding, setAdding] = useState(false)
  const coaches = useCoaches(), navigate = useNavigate()
  const list = inOrder(competitions).filter((c) => isOver(c) === (show === 'past'))
  return (
    <>
      <PageHeader title="Competitions" subtitle="Dates, teams and coaches, and which students are in each one."
        action={runs && <button className="btn-primary" onClick={() => setAdding(true)}><Plus size={16} /> Add competition</button>} />
      <div className="mb-5"><Pills label="When" value={show} onChange={setShow} options={[['coming', 'Coming up'], ['past', 'Finished']]} /></div>
      {!list.length ? <EmptyState text={show === 'past' ? 'No finished competitions yet.' : runs ? 'No competitions yet. Press Add competition, for example FTC or WRO.' : 'No competitions coming up.'} /> : (
        <ul className="space-y-5">
          {list.map((c) => {
            const inIt = entries.filter((e) => e.competitionId === c.id && e.status !== 'Withdrawn'), waiting = inIt.filter((e) => e.status === 'To register').length
            const teams = compTeams.filter((t) => t.competitionId === c.id), close = closing(c, waiting), done = inIt.length - waiting
            const days = daysFromToday(c.eventDate), over = isOver(c), won = teams.filter((t) => t.result)
            return (
              <li key={c.id} className="cover-host anim-item lift panel relative grid overflow-hidden md:grid-cols-[15rem_minmax(0,1fr)]">
                <div className={`relative flex min-h-36 flex-col justify-center overflow-hidden px-6 py-5 text-snow ${over ? 'bg-board' : 'bg-brick'}`}>
                  <svg aria-hidden="true" viewBox="70 0 330 200" preserveAspectRatio="xMaxYMax meet" className="absolute inset-y-0 right-0 h-full w-3/5 opacity-40"><PodiumArt /></svg>
                  <span className="relative font-display text-6xl font-bold leading-none tracking-tight tabular-nums">{!c.eventDate ? '?' : over ? fmtDate(c.eventDate).split(' ').at(-1) : Math.max(0, days)}</span>
                  <span className="relative mt-1 text-sm font-medium">{!c.eventDate ? 'No date yet' : over ? new Date(`${c.eventDate}T00:00:00`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : days <= 0 ? 'On now' : days === 1 ? 'day to go' : 'days to go'}</span>
                </div>
                <div className="flex min-w-0 flex-col gap-4 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0"><h2><Link to={`/competitions/${c.id}`} className="card-open font-display text-2xl font-bold leading-tight tracking-tight text-zinc-100">{c.name}</Link></h2>
                      <p className="mt-1 text-sm text-zinc-500">{[c.season, c.eventDate && fmtDay(c.eventDate), c.location, c.coachId && `coach ${memberName(c.coachId)}`].filter(Boolean).join(', ')}</p></div>
                    <Badge value={phaseOf(c)} />
                  </div>
                  {over ? <p className="text-sm text-zinc-300">{won.length ? won.map((t) => `${t.name}: ${t.result}`).join(', ') : `${many(inIt.length, 'student')} took part. No result added.`}</p> : (
                    <div className="mt-auto grid items-end gap-x-8 gap-y-3 sm:grid-cols-[minmax(0,1fr)_auto]">
                      <div><p className="flex justify-between gap-3 text-sm"><span className="font-medium text-zinc-200">{inIt.length ? `${done} of ${inIt.length} students registered` : 'No students added yet'}</span>{close && <span className={close.tone}>{close.text}</span>}</p>
                        <span aria-hidden="true" className="mt-2 block h-2.5 overflow-hidden rounded-full bg-zinc-700"><span className="block h-full rounded-full bg-brand-500" style={{ width: `${inIt.length ? (done / inIt.length) * 100 : 0}%` }} /></span></div>
                      <p className="text-sm text-zinc-300">{teams.length ? `Teams: ${teams.map((t) => t.name).join(', ')}` : 'No teams yet'}</p>
                    </div>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
      <Modal open={adding} title="Add competition" onClose={() => setAdding(false)}>
        <RecordForm fields={fields(coaches)} submitLabel="Add competition" onSubmit={async (d) => { const c = await add('competitions', d); if (c) navigate(`/competitions/${c.id}`) }} />
      </Modal>
    </>
  )
}

function EntryRow({ e, teams, mayEdit, mayMove }) {
  const { students, update, remove, can } = useStore()
  const runs = can('competitions')
  const s = students.find((x) => x.id === e.studentId)
  if (!s) return null
  const tick = (field, label) => <label className="flex min-h-6 items-center gap-2 whitespace-nowrap text-xs text-zinc-300"><input type="checkbox" className="h-4 w-4 accent-brand-500" disabled={!mayEdit} checked={!!e[field]} onChange={(x) => update('entries', e.id, { [field]: x.target.checked })} aria-label={`${label}, ${s.name}`} />{label}</label>
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5">
      <span className="min-w-40 flex-1"><Link to={`/students/${s.id}`} className="inline-block min-h-6 text-sm font-medium text-zinc-200 hover:underline">{s.name}</Link><span className="block text-xs text-zinc-500">{[s.grade, s.school].filter(Boolean).join(', ')}</span></span>
      {tick('consent', 'Parent consent')}{tick('feePaid', 'Fee paid')}
      {mayMove && <select aria-label={`Team of ${s.name}`} className="input h-8 w-36 py-0 text-xs print:hidden" value={e.teamId || ''} onChange={(x) => update('entries', e.id, { teamId: x.target.value })}><option value="">No team yet</option>{teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>}
      {mayEdit ? <select aria-label={`Registration of ${s.name}`} className="input h-8 w-32 py-0 text-xs" value={e.status} onChange={(x) => update('entries', e.id, { status: x.target.value })}>{ENTRY_STATUSES.map((v) => <option key={v}>{v}</option>)}</select> : <Badge value={e.status} />}
      {runs && e.status === 'Withdrawn' && <button className="btn-ghost h-8 px-2 text-xs print:hidden" onClick={() => remove('entries', e.id)} aria-label={`Remove ${s.name}`}>Remove</button>}
    </li>
  )
}

/** One team as a checklist: who is in it, and what each student still needs. */
function TeamSheet({ team, title, list, teams, mayEdit, mayMove, onEdit }) {
  const { memberName } = useStore()
  const ready = list.filter((e) => e.consent && e.feePaid && !['To register', 'Withdrawn'].includes(e.status)).length
  return (
    <section className="anim-item panel overflow-hidden">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-zinc-700/70 bg-zinc-800/60 px-5 py-3.5">
        {team?.coachId && <Avatar name={memberName(team.coachId)} size="h-10 w-10" />}
        <div className="min-w-0 flex-1 basis-48 sm:basis-0"><h2 className="font-display text-lg font-bold leading-tight tracking-tight text-zinc-100">{title}</h2>
          {team && <p className="text-sm text-zinc-500">{[team.number && `Team ${team.number}`, team.coachId ? `coach ${memberName(team.coachId)}` : 'no coach yet', team.result && `result: ${team.result}`].filter(Boolean).join(', ')}</p>}</div>
        {list.length > 0 && title !== 'Withdrawn' && <span className={`text-sm font-medium ${ready === list.length ? 'text-emerald-400' : 'text-zinc-300'}`}>{ready} of {list.length} ready</span>}
        {onEdit && <button className="btn-ghost h-8 px-3 text-xs print:hidden" onClick={onEdit} aria-label={`Edit team ${title}`}><Pencil size={14} /> Edit team</button>}
      </div>
      {list.length ? <ul className="divide-y divide-zinc-700/70 px-5 py-1">{list.map((e) => <EntryRow key={e.id} e={e} teams={teams} mayEdit={mayEdit} mayMove={mayMove} />)}</ul> : <p className="px-5 py-4 text-sm text-zinc-500">{mayMove ? 'No students yet. Press Add students, then choose this team.' : 'You see the students of your own teams here.'}</p>}
    </section>
  )
}

export function CompetitionDetail() {
  const { id } = useParams()
  const { competitions, compTeams, entries, add, update, remove, can, heads, me, memberName } = useStore()
  const runs = can('competitions')
  const [mode, setMode] = useState('')
  const [team, setTeam] = useState(null)
  const coaches = useCoaches(), navigate = useNavigate()
  const c = competitions.find((x) => x.id === id)
  if (!c) return <p className="text-zinc-400">This competition was removed. <Link to="/competitions" className="text-brand-400 underline underline-offset-4">Back to competitions</Link></p>
  const teams = compTeams.filter((t) => t.competitionId === id), mine = entries.filter((e) => e.competitionId === id)
  const inIt = mine.filter((e) => e.status !== 'Withdrawn'), waiting = inIt.filter((e) => e.status === 'To register').length, close = closing(c, waiting)
  const loose = inIt.filter((e) => !teams.some((t) => t.id === e.teamId)), out = mine.filter((e) => e.status === 'Withdrawn')
  const may = (t) => runs || c.coachId === me || t?.coachId === me
  const facts = [[CalendarDays, 'Event', c.eventDate && `${fmtDay(c.eventDate)}${c.endDate && c.endDate !== c.eventDate ? ` to ${fmtDay(c.endDate)}` : ''}`], [MapPin, 'Place', c.location], [UserRound, 'Head coach', c.coachId && memberName(c.coachId)], [CalendarClock, 'Register by', c.registerBy && fmtDay(c.registerBy)], [Banknote, 'Fee', c.fee]].filter(([, , v]) => v)
  return (
    <>
      <PageHeader title={c.name} subtitle={[c.season, many(teams.length, 'team'), many(inIt.length, 'student')].filter(Boolean).join(', ')}
        action={<div className="flex flex-wrap items-center gap-2 print:hidden">
          <Badge value={phaseOf(c)} />
          {inIt.length > 0 && <button className="btn-ghost h-9 border border-white/10 px-3 text-sm" onClick={() => window.print()}><Printer size={15} /> Print list</button>}
          {runs && <><button className="btn-ghost h-9 border border-white/10 px-3 text-sm" onClick={() => setMode('edit')}><Pencil size={15} /> Edit</button><button className="btn-ghost h-9 border border-white/10 px-3 text-sm" onClick={() => setTeam({})}><UsersRound size={15} /> Add team</button><button className="btn-primary" onClick={() => setMode('add')}><UserPlus size={16} /> Add students</button></>}
        </div>} />
      <Facts items={facts.length ? facts : [[CalendarDays, 'Dates', 'Not set yet']]}>
        {close && <p className={`mt-4 text-sm font-medium ${close.tone}`}>{close.text}{waiting > 0 && c.registerBy && !close.text.includes('not registered') && `, ${waiting} still to register`}</p>}
        {c.note && <p className="mt-3 whitespace-pre-wrap text-sm text-zinc-300">{c.note}</p>}
        {/^https?:\/\//i.test(c.link) && <a href={c.link} target="_blank" rel="noreferrer" className="mt-3 inline-flex min-h-6 items-center gap-1.5 text-sm font-medium text-brand-400 underline underline-offset-4">Competition website <ExternalLink size={14} aria-hidden="true" /></a>}
      </Facts>

      <div className="mt-5 space-y-5">
        {teams.map((t) => <TeamSheet key={t.id} team={t} title={t.name} teams={teams} mayEdit={may(t)} mayMove={may()} list={inIt.filter((e) => e.teamId === t.id)} onEdit={runs ? () => setTeam(t) : undefined} />)}
        {(loose.length > 0 || (!teams.length && runs)) && <TeamSheet title={teams.length ? 'No team yet' : 'Students'} list={loose} teams={teams} mayEdit={may()} mayMove={may()} />}
        {out.length > 0 && <TeamSheet title="Withdrawn" list={out} teams={teams} mayEdit={may()} mayMove={may()} />}
      </div>
      <CompetitionTraining competition={c} />
      <Modal open={mode === 'edit'} title="Edit competition" onClose={() => setMode('')}>
        <RecordForm fields={fields(coaches)} initial={c} onSubmit={async (d) => { if (await update('competitions', id, d)) setMode('') }}
          onDelete={!heads('competitions') ? undefined : async () => { if (window.confirm(`Delete ${c.name} with its teams and its list of ${many(mine.length, 'student')}? The students themselves stay.`) && await remove('competitions', id)) navigate('/competitions') }} />
      </Modal>
      <Modal open={!!team} title={team?.id ? 'Edit team' : 'Add team'} onClose={() => setTeam(null)}>
        <RecordForm initial={team || {}} submitLabel={team?.id ? 'Save' : 'Add team'}
          fields={[{ name: 'name', label: 'Team name', required: true }, { name: 'number', label: 'Team number' }, { name: 'coachId', label: 'Coach', type: 'select', options: coaches, allowEmpty: true }, { name: 'result', label: 'Result or award', placeholder: 'After the event' }]}
          onSubmit={async (d) => { if (team.id ? await update('compTeams', team.id, d) : await add('compTeams', { ...d, competitionId: id })) setTeam(null) }}
          onDelete={team?.id ? async () => { if (window.confirm(`Delete team ${team.name}? Its students stay in the competition.`) && await remove('compTeams', team.id)) setTeam(null) } : undefined} />
      </Modal>
      {mode === 'add' && <AddEntrants competition={c} teams={teams} onClose={() => setMode('')} />}
    </>
  )
}
