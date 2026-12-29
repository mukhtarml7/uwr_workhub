// The owner's page for who does what in each area: five options, the same everywhere. Every change is enforced by the database.
import { useState } from 'react'
import { ArrowRight, Eye, ShieldCheck, UserRoundCheck } from 'lucide-react'
import { useStore } from '../data/store'
import { Avatar, Modal, PageHeader, People, Pills } from '../components/ui'
import { useOpenParam } from '../components/useOpenParam'
import { AREAS, LEVELS, areaOf, levelMeans, levelName, levelOf, mayWork, usualLevel, withLevel } from '../data/areas'
import { ACCESS_LABEL } from './Team'

const first = (m) => m.name.split(' ')[0]
const job = (m) => (m.isOwner ? 'Owner' : ACCESS_LABEL[m.access] || 'Member')
/** Names in a sentence: Ali, Liya and Sara. */
const list = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`)
const TONE = { manage: 'bg-brand-500 font-semibold text-on-brand', work: 'bg-brand-500/15 font-medium text-zinc-100', view: 'bg-zinc-800 text-zinc-200', own: 'text-zinc-300 ring-1 ring-inset ring-zinc-500', none: 'text-zinc-500' }
const Level = ({ area, level }) => <span className={`inline-block whitespace-nowrap rounded px-2.5 py-1 text-xs ${TONE[level]}`}>{levelName(area, level)}</span>

function LevelSelect({ id, label, member, area, value, onChange }) {
  const usual = usualLevel(member, area)
  return (
    <select id={id} aria-label={label} className="input h-9 w-56 shrink-0 py-0 text-sm" value={value} onChange={(e) => onChange(e.target.value)}>
      {LEVELS.map((l) => <option key={l} value={l}>{levelName(area, l)}{l === usual ? ' (usual)' : ''}</option>)}
    </select>
  )
}

/** What each option means in an area, in the order of the list. */
const Meanings = ({ area, open }) => (
  <details open={open} className="mt-3 rounded-lg bg-zinc-800 px-3.5 py-2.5 text-sm text-zinc-200">
    <summary className="min-h-6 cursor-pointer font-medium">What the options mean</summary>
    <dl className="mt-2 space-y-1.5">
      {LEVELS.map((l) => <div key={l} className="sm:flex sm:gap-3"><dt className="w-44 shrink-0 font-medium text-zinc-100">{area ? levelName(area, l) : l === 'own' ? 'Own … only' : levelName('classes', l)}</dt><dd className="text-zinc-300">{area ? levelMeans(area, l) : l === 'own' ? 'Sees and updates only their own: their classes, projects, enquiries and so on.' : levelMeans('classes', l)}</dd></div>)}
    </dl>
  </details>
)
/** Who can open every student record at this level. */
const opensRecords = (area, level) => !!areaOf(area).records && (mayWork(level) || (level === 'view' && area !== 'competitions'))
const RecordsNote = ({ children }) => <p className="mt-3 flex gap-2 text-sm text-zinc-200"><ShieldCheck size={16} aria-hidden="true" className="mt-0.5 shrink-0" /><span>{children}</span></p>

/** Saves the changed people one by one and stops at the first that fails, so the page never claims more than was saved. */
function useSave(onClose) {
  const { update, error } = useStore()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const save = async (changes) => {
    setBusy(true); setFailed(false)
    for (const [id, patch] of changes) if (!await update('members', id, patch)) { setBusy(false); setFailed(true); return }
    onClose()
  }
  return { busy, save, problem: failed ? error || 'That did not save. Try again.' : '' }
}
const Foot = ({ problem, busy, n, onClose }) => (
  <div className="sticky bottom-0 -mx-6 -mb-6 mt-4 border-t border-zinc-700/70 bg-zinc-900 px-6 py-4">
    {problem && <p role="alert" className="mb-2 text-sm font-medium text-rose-400">{problem}</p>}
    <div className="flex items-center justify-between gap-3">
      <span role="status" className="text-sm text-zinc-500">{n ? `${n} ${n === 1 ? 'change' : 'changes'} not saved yet` : 'No changes'}</span>
      <span className="flex gap-2"><button type="button" className="btn-ghost" onClick={onClose}>Cancel</button><button type="submit" className="btn-primary" disabled={busy || !n}>{busy ? 'Saving' : 'Save'}</button></span>
    </div>
  </div>
)

/** Where someone in charge goes when another person takes over: student records close, the rest stays open to look at. */
const stepBack = (m, area) => (['sales', 'marketing'].includes(area) ? 'work' : ['classes', 'yearlong'].includes(area) ? (m.isTrainer || m.access === 'trainer' ? 'own' : 'none') : 'view')

/** One area: hand it to one person, or set everyone's level. */
function AreaEditor({ area: a, onClose }) {
  const { members } = useStore()
  const people = members.filter((m) => m.access !== 'admin')
  // The order stays as it was when this opened, so a row doesn't jump away while you change it.
  const [order] = useState(() => { const rank = { manage: 0, work: 1, view: 2, own: 3, none: 4 }; return [...people].sort((x, y) => rank[levelOf(x, a.key)] - rank[levelOf(y, a.key)] || x.name.localeCompare(y.name)).map((m) => m.id) })
  const [draft, setDraft] = useState({})
  const [to, setTo] = useState('')
  const { busy, save, problem } = useSave(onClose)
  const rows = order.map((id) => people.find((m) => m.id === id)).filter(Boolean)
  const now = (m) => draft[m.id] ?? levelOf(m, a.key)
  const changed = rows.filter((m) => now(m) !== levelOf(m, a.key))
  const handOver = () => {
    const next = { ...draft }
    rows.forEach((m) => {
      if (m.id === to) next[m.id] = 'manage'
      else if (now(m) === 'manage') next[m.id] = stepBack(m, a.key)
    })
    setDraft(next); setTo('')
  }
  const newlyOpen = changed.filter((m) => opensRecords(a.key, now(m)) && !opensRecords(a.key, levelOf(m, a.key)))
  const cutOff = a.key === 'classes' ? changed.filter((m) => now(m) === 'none' && (m.isTrainer || m.access === 'trainer')) : []
  return (
    <Modal open title={a.label} onClose={onClose} width={620}>
      <form onSubmit={(e) => { e.preventDefault(); save(changed.map((m) => [m.id, { areas: withLevel(m, a.key, now(m)) }])) }}>
        <p className="text-sm text-zinc-300">{`The person in charge ${a.does[0].toLowerCase()}${a.does.slice(1)}`}</p>
        <Meanings area={a.key} />
        {a.records && <RecordsNote>{a.key === 'competitions' ? '“Works here” and “In charge”' : '“Can view”, “Works here” and “In charge”'} open every student record, with parents’ phone numbers.</RecordsNote>}
          <div className="mt-4 rounded-lg bg-zinc-800 p-3.5">
            <label className="label" htmlFor="ac-to">Hand it over to one person</label>
            <div className="flex flex-wrap gap-2">
              <select id="ac-to" className="input w-60" value={to} onChange={(e) => setTo(e.target.value)}><option value="">Choose a person</option>{[...rows].sort((x, y) => x.name.localeCompare(y.name)).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
              <button type="button" className="btn-ghost border border-zinc-500" disabled={!to} onClick={handOver}><UserRoundCheck size={16} aria-hidden="true" /> Hand over</button>
            </div>
            <p className="mt-2 text-xs text-zinc-400">Everyone else in charge steps back. Check the list below, then save.</p>
          </div>
        <ul className="mt-3 divide-y divide-zinc-700/70">
          {rows.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
              <Avatar name={m.name} size="h-8 w-8" />
              <span className="min-w-36 flex-1"><span className="block text-sm font-medium text-zinc-100">{m.name}</span><span className="block text-xs text-zinc-500">{m.role || job(m)}{now(m) !== levelOf(m, a.key) && <strong className="font-semibold text-amber-400">, was “{levelName(a.key, levelOf(m, a.key))}”</strong>}</span></span>
              <LevelSelect label={`${a.label} for ${m.name}`} member={m} area={a.key} value={now(m)} onChange={(l) => setDraft({ ...draft, [m.id]: l })} />
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-zinc-500">Admins always have everything, so they are not listed.</p>
        {newlyOpen.length > 0 && <RecordsNote>{list(newlyOpen.map(first))} will be able to open every student record.</RecordsNote>}
        {cutOff.length > 0 && <RecordsNote>{list(cutOff.map(first))} won’t be able to open Sessions, so can’t send class reports. Choose “Own classes only” if they still teach.</RecordsNote>}
        <Foot problem={problem} busy={busy} n={changed.length} onClose={onClose} />
      </form>
    </Modal>
  )
}

const JOBS = [['member', 'Member'], ['trainer', 'Trainer'], ['ops', 'Ops admin'], ['admin', 'Admin (everything)']]
/** One person: their job, and their level in every area. */
function PersonEditor({ member: m, onClose }) {
  const { me, startPreview, previewing } = useStore()
  const [access, setAccess] = useState(m.access || 'member')
  const [draft, setDraft] = useState({})
  const { busy, save, problem } = useSave(onClose)
  const next = { ...m, access, isTrainer: m.isTrainer || access === 'trainer' }
  const now = (k) => draft[k] ?? levelOf(next, k)
  const admin = access === 'admin'
  const records = !admin && AREAS.filter((a) => opensRecords(a.key, now(a.key)))
  const moved = admin ? [] : AREAS.filter((a) => now(a.key) !== levelOf(m, a.key))
  const n = moved.length + (access !== (m.access || 'member') ? 1 : 0)
  const submit = (e) => {
    e.preventDefault()
    const areas = admin ? {} : AREAS.reduce((x, a) => ({ ...x, areas: withLevel(x, a.key, now(a.key)) }), next).areas || {}
    save([[m.id, { access, isTrainer: next.isTrainer, areas }]])
  }
  if (m.isOwner) return <Modal open title={m.name} onClose={onClose}><p className="text-sm text-zinc-300">The owner always has everything, and only the owner can open this page.</p></Modal>
  return (
    <Modal open title={m.name} onClose={onClose} width={560}>
      <form onSubmit={submit}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><label className="label" htmlFor="ac-job">Job in WorkHub</label><select id="ac-job" className="input w-60" value={access} onChange={(e) => { setAccess(e.target.value); setDraft({}) }}>{JOBS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
          {m.id !== me && !previewing && <button type="button" className="btn-ghost" onClick={() => { startPreview(m.id); onClose() }}><Eye size={16} aria-hidden="true" /> See WorkHub as {first(m)}</button>}
        </div>
        <p className="mt-2 text-xs text-zinc-500">The job sets the usual levels. Change any of them below.</p>
        {!admin && <Meanings />}
        {admin ? <p className="mt-4 rounded-lg bg-zinc-800 p-3.5 text-sm text-zinc-200">An admin has everything: all student records, Sales, Marketing and the team list.</p> : (
          <ul className="mt-3 divide-y divide-zinc-700/70">
            {AREAS.map(({ key, label, icon: Icon }) => (
              <li key={key} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2">
                <Icon size={18} aria-hidden="true" className="text-zinc-500" /><label htmlFor={`ac-${key}`} className="min-w-36 flex-1 text-sm font-medium text-zinc-100">{label}</label>
                <LevelSelect id={`ac-${key}`} member={next} area={key} value={now(key)} onChange={(l) => setDraft({ ...draft, [key]: l })} />
              </li>
            ))}
          </ul>
        )}
        {records.length > 0 && <RecordsNote>With this, {first(m)} can open every student record (because of {list(records.map((a) => a.label))}).</RecordsNote>}
        <Foot problem={problem} busy={busy} n={n} onClose={onClose} />
      </form>
    </Modal>
  )
}

export default function Access() {
  const { members } = useStore()
  const [view, setView] = useOpenParam('view')
  const [open, setOpen] = useOpenParam()
  const area = areaOf(open), person = members.find((m) => m.id === open)
  const rank = { admin: 0, ops: 1, trainer: 2 }
  const people = [...members].sort((a, b) => !!b.isOwner - !!a.isOwner || (rank[a.access] ?? 3) - (rank[b.access] ?? 3) || a.name.localeCompare(b.name))
  return (
    <>
      <PageHeader title="Access" subtitle="Who is in charge of each part of WorkHub, and who can see it. Only you can change this." />
      <div className="mb-5"><Pills label="Show" value={view === 'people' ? 'people' : 'areas'} onChange={(v) => setView(v === 'people' ? v : '')} options={[['areas', 'By area'], ['people', 'By person']]} /></div>
      {view !== 'people' ? (
        <ul className="panel divide-y divide-zinc-700/70 overflow-hidden">
          {AREAS.map(({ key, label, icon: Icon }) => {
            const others = members.filter((m) => m.access !== 'admin'), at = (l) => others.filter((m) => levelOf(m, key) === l), lead = at('manage')
            const rest = [[at('work').length, 'work here'], [at('view').length, 'can view'], [at('own').length, 'see only their own']].filter(([n]) => n).map(([n, t]) => `${n} ${t.replace(/^work/, n === 1 ? 'works' : 'work').replace(/^see/, n === 1 ? 'sees' : 'see')}`)
            return (
              <li key={key}>
                <button type="button" onClick={() => setOpen(key)} className="group flex w-full flex-wrap items-center gap-x-5 gap-y-2 px-5 py-4 text-left hover:bg-white/[0.04]">
                  <span aria-hidden="true" className="shrink-0 text-zinc-500"><Icon size={20} /></span>
                  <span className="w-48 text-base font-semibold leading-snug text-zinc-100">{label}</span>
                  <span className="flex min-w-56 flex-1 items-center gap-3">
                    {lead.length > 0 && <span aria-hidden="true"><People names={lead.map((m) => m.name)} max={4} /></span>}
                    <span className="text-sm"><span className="block font-medium text-zinc-100">{lead.length ? list(lead.map(first)) : 'Only the admins'}</span>
                      <span className="block text-zinc-500">{rest.length ? list(rest) : 'Nobody else can see it'}</span></span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-400">Change <ArrowRight size={15} aria-hidden="true" className="transition-transform group-hover:translate-x-1" /></span>
                </button>
              </li>
            )
          })}
        </ul>
      ) : (
        <section className="panel overflow-hidden">
          <div tabIndex={0} role="region" aria-label="Access by person" className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-zinc-700/70 text-left text-xs text-zinc-500"><th scope="col" className="sticky left-0 z-10 bg-zinc-900 px-5 py-3 font-normal">Person</th>{AREAS.map((a) => <th key={a.key} scope="col" className="whitespace-nowrap px-2 py-3 font-normal">{a.label}</th>)}</tr></thead>
              <tbody className="divide-y divide-zinc-700/50">
                {people.map((m) => (
                  <tr key={m.id} onClick={() => setOpen(m.id)} className="cursor-pointer hover:bg-white/[0.04]">
                    <th scope="row" className="sticky left-0 z-10 bg-zinc-900 px-5 py-2.5 text-left font-normal"><button type="button" onClick={(e) => { e.stopPropagation(); setOpen(m.id) }} className="block min-h-6 text-left"><span className="block max-w-40 truncate font-medium text-zinc-100 sm:max-w-52">{m.name}</span><span className="block text-xs text-zinc-500">{job(m)}</span></button></th>
                    {AREAS.map((a) => <td key={a.key} className="px-2 py-2.5"><Level area={a.key} level={levelOf(m, a.key)} /></td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {area && <AreaEditor key={open} area={area} onClose={() => setOpen('')} />}
      {person && <PersonEditor key={open} member={person} onClose={() => setOpen('')} />}
    </>
  )
}
