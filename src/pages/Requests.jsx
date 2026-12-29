// Heads ask for access or for something new in WorkHub. The owner decides here; an approved access request works at once.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Check, KeyRound, Lightbulb, Pencil, Plus, ShieldCheck, Trash2, X } from 'lucide-react'
import { useStore } from '../data/store'
import { AREAS, areaOf, levelMeans, levelName, levelOf } from '../data/areas'
import { accessTitle, higherLevels } from '../data/requests'
import { canFollow, findGuides, guideText } from '../data/guide'
import { fmtDate } from '../data/dates'
import { Avatar, EmptyState, Modal, PageHeader, Pills } from '../components/ui'
import { CardButton } from '../components/ui/card'
import { PathLine } from '../components/Tracks'

const day = (iso) => (iso ? fmtDate(iso.slice(0, 10)) : '')
/** Levels that open every student record. */
const opensRecords = (r) => r.kind === 'access' && areaOf(r.area)?.records && (['work', 'manage'].includes(r.level) || (r.level === 'view' && r.area !== 'competitions'))

const Steps = ({ g }) => <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-zinc-200">{g.steps.map((s) => <li key={s}>{s}</li>)}</ol>
const BOX = 'rounded-lg bg-zinc-800 p-3.5'

/** While a head writes: what WorkHub already does that looks like it, with the steps. */
function AlreadyThere({ guides, onAccess, onClose }) {
  const { myself } = useStore()
  return (
    <div role="status">{guides.length > 0 && <div className={BOX}>
      <p className="flex items-center gap-2 text-sm font-semibold text-zinc-100"><Lightbulb size={16} aria-hidden="true" className="shrink-0" /> WorkHub may already do this</p>
      {guides.map((g, i) => (
        <details key={g.title} open={i === 0} className="mt-2 border-t border-zinc-600/60 pt-2">
          <summary className="min-h-6 cursor-pointer text-sm font-medium text-zinc-100">{g.title}</summary>
          <Steps g={g} />
          {canFollow(g, myself) ? <Link to={g.to} onClick={onClose} aria-label={`Open it: ${g.title}`} className="mt-2 inline-flex min-h-6 items-center gap-1.5 text-sm font-medium text-brand-400 underline underline-offset-4">Open it <ArrowRight size={14} aria-hidden="true" /></Link>
            : g.area && higherLevels(myself, g.area).length ? <button type="button" onClick={() => onAccess(g)} className="mt-2 min-h-6 text-sm font-medium text-brand-400 underline underline-offset-4">You need access to {areaOf(g.area).label}. Ask for it</button>
              : <p className="mt-2 text-sm text-zinc-300">Your job in WorkHub doesn’t open this page.</p>}
        </details>))}
    </div>}</div>
  )
}

/** For the owner: the same on a request, and one press answers it with the steps. */
function OwnerHint({ request: r }) {
  const { members, update, previewing } = useStore()
  const who = members.find((m) => m.id === r.memberId), first = who?.name.split(' ')[0] || 'They'
  const guides = r.kind === 'feature' ? findGuides(r.title, r.detail) : []
  if (!guides.length) return null
  return (
    <details className={BOX}>
      <summary className="min-h-6 cursor-pointer text-sm font-semibold text-zinc-100">WorkHub may already do this</summary>
      {guides.map((g) => (
        <div key={g.title} className="mt-2 border-t border-zinc-600/60 pt-2"><p className="text-sm font-medium text-zinc-100">{g.title}</p><Steps g={g} />
          {!canFollow(g, who) && <p className="mt-2 text-sm text-zinc-300">{first} can’t open this yet{g.area ? `: it needs access to ${areaOf(g.area).label}` : ''}.</p>}
          <CardButton className="mt-2" disabled={!!previewing} aria-label={`Send ${first} the steps: ${g.title}`} onClick={() => update('requests', r.id, { status: 'Live', answer: guideText(g, who) })}>Send {first} the steps</CardButton></div>))}
    </details>
  )
}

function RequestForm({ request: r, onClose }) {
  const { add, update, myself, error } = useStore()
  const areas = AREAS.filter((a) => higherLevels(myself, a.key).length)
  const [f, setF] = useState(() => ({ kind: r?.kind || 'feature', area: r?.area || '', level: r?.level || '', title: r?.title || '', detail: r?.detail || '' }))
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const access = f.kind === 'access'
  const guides = access ? [] : findGuides(f.title, f.detail)
  const levels = f.area ? higherLevels(myself, f.area) : []
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setFailed(false)
    const row = { ...f, title: access ? accessTitle(f.area, f.level) : f.title.trim(), level: access ? f.level : '' }
    const ok = r ? await update('requests', r.id, row) : await add('requests', { ...row, status: 'New', answer: '' })
    setBusy(false)
    if (ok) onClose(); else setFailed(true)
  }
  return (
    <Modal open title={r ? 'Change request' : 'New request'} onClose={onClose} width={560}>
      <form onSubmit={submit} className="space-y-4">
        {!r && areas.length > 0 && <Pills label="What do you need" value={f.kind} onChange={(kind) => setF({ ...f, kind, area: '', level: '' })} options={[['feature', 'Something new in the app'], ['access', 'Access to a page']]} />}
        {access ? (<>
          <div><label className="label" htmlFor="rq-area">Which part of WorkHub</label>
            <select id="rq-area" required className="input" value={f.area} onChange={(e) => setF({ ...f, area: e.target.value, level: '' })}><option value="">Choose</option>{areas.map((a) => <option key={a.key} value={a.key}>{a.label}, now: {levelName(a.key, levelOf(myself, a.key)).toLowerCase()}</option>)}</select></div>
          <div><label className="label" htmlFor="rq-level">What you need to do there</label>
            <select id="rq-level" required disabled={!f.area} className="input" value={f.level} onChange={set('level')}><option value="">Choose</option>{levels.map((l) => <option key={l} value={l}>{levelName(f.area, l)}</option>)}</select>
            {f.level && <p className="mt-1.5 text-sm text-zinc-400">{levelMeans(f.area, f.level)}</p>}</div>
        </>) : (<>
          <div><label className="label" htmlFor="rq-title">What should WorkHub do</label><input id="rq-title" required maxLength={200} className="input" value={f.title} onChange={set('title')} placeholder="e.g. Export the lead log to Excel" /></div>
          <AlreadyThere guides={guides} onClose={onClose} onAccess={(g) => setF({ ...f, kind: 'access', area: g.area, level: g.need, detail: f.detail || `I need it to: ${f.title}` })} />
          <div><label className="label" htmlFor="rq-where">Which page (optional)</label><select id="rq-where" className="input" value={f.area} onChange={set('area')}><option value="">A new page, or not sure</option>{AREAS.map((a) => <option key={a.key} value={a.key}>{a.label}</option>)}</select></div>
        </>)}
        <div><label className="label" htmlFor="rq-detail">{access ? 'Why you need it' : 'Who will use it, and what should happen'}</label><textarea id="rq-detail" required rows={4} maxLength={3000} className="input" value={f.detail} onChange={set('detail')} placeholder={access ? '' : 'Step by step: I open…, I press…, then I see…'} /></div>
        {failed && <p role="alert" className="text-sm font-medium text-rose-400">{error || 'That did not send. Try again.'}</p>}
        <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={onClose}>Cancel</button><button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Sending' : r ? 'Save' : guides.length ? 'It’s something else, send' : 'Send request'}</button></div>
      </form>
    </Modal>
  )
}

/** The owner says yes or no, with a note the person sees. */
function Decide({ request: r, yes, onClose }) {
  const { update, members, error } = useStore()
  const who = members.find((m) => m.id === r.memberId), first = who?.name.split(' ')[0] || 'They'
  const [level, setLevel] = useState(r.level)
  const [answer, setAnswer] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const access = r.kind === 'access'
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setFailed(false)
    const ok = await update('requests', r.id, { status: yes ? 'Approved' : 'Declined', answer: answer.trim(), ...(access && yes ? { level, title: accessTitle(r.area, level) } : {}) })
    setBusy(false)
    if (ok) onClose(); else setFailed(true)
  }
  return (
    <Modal open title={yes ? 'Approve request' : 'Decline request'} onClose={onClose} width={520}>
      <form onSubmit={submit} className="space-y-4">
        <p className="font-medium text-zinc-100">{r.title}<span className="block text-sm font-normal text-zinc-500">{who?.name}</span></p>
        {access && yes && <div><label className="label" htmlFor="rq-give">Give {first}</label><select id="rq-give" className="input" value={level} onChange={(e) => setLevel(e.target.value)}>{['own', 'view', 'work', 'manage'].map((l) => <option key={l} value={l}>{levelName(r.area, l)}</option>)}</select><p className="mt-1.5 text-sm text-zinc-400">{levelMeans(r.area, level)}</p></div>}
        {yes && opensRecords({ ...r, level }) && <p className="flex gap-2 text-sm text-zinc-200"><ShieldCheck size={16} aria-hidden="true" className="mt-0.5 shrink-0" />{first} will be able to open every student record, with parents’ phone numbers.</p>}
        {yes && <p className="text-sm text-zinc-300">{access ? `${first} gets it as soon as you press Approve. You can change it later on the Access page.` : `It goes on the list to build. ${first} is told now, and again when it is in WorkHub.`}</p>}
        <div><label className="label" htmlFor="rq-answer">{yes ? 'Note (optional)' : `Tell ${first} why (optional)`}</label><textarea id="rq-answer" rows={2} maxLength={1000} className="input" value={answer} onChange={(e) => setAnswer(e.target.value)} /></div>
        {failed && <p role="alert" className="text-sm font-medium text-rose-400">{error || 'That did not save. Try again.'}</p>}
        <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={onClose}>Cancel</button><button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Saving' : yes ? 'Approve' : 'Decline'}</button></div>
      </form>
    </Modal>
  )
}

const About = ({ r }) => {
  const Icon = r.kind === 'access' ? KeyRound : Plus
  return <span className="inline-flex items-center gap-1.5"><Icon size={14} aria-hidden="true" />{r.kind === 'access' ? 'Access' : r.area ? `New in ${areaOf(r.area)?.label}` : 'New in the app'}</span>
}
const Title = ({ children, n }) => <h2 className="mb-3 text-base font-semibold">{children}<span className="ml-2 text-sm font-normal text-zinc-500">{n}</span></h2>

function OwnerView({ list }) {
  const { memberName, update, previewing } = useStore()
  const [deciding, setDeciding] = useState(null)
  const of = (...s) => list.filter((r) => s.includes(r.status))
  const waiting = of('New'), building = of('Approved'), done = of('Live', 'Declined')
  return (<>
    <section className="mb-8">
      <Title n={waiting.length}>Waiting for you</Title>
      {waiting.length ? <ul className="grid items-start gap-4 lg:grid-cols-2">{waiting.map((r) => (
        <li key={r.id} className="panel flex flex-col gap-3 p-5">
          <div className="flex items-center gap-3 text-sm"><Avatar name={memberName(r.memberId)} size="h-9 w-9" /><span className="min-w-0 flex-1"><span className="block font-medium text-zinc-100">{memberName(r.memberId)}</span><span className="block text-xs text-zinc-500">{day(r.createdAt)}</span></span><span className="text-xs text-zinc-400"><About r={r} /></span></div>
          <h3 className="text-base font-semibold leading-snug text-zinc-100">{r.title}</h3>
          {r.detail && <p className="whitespace-pre-line break-words text-sm text-zinc-300">{r.detail}</p>}
          <OwnerHint request={r} />
          <div className="flex gap-2"><button type="button" className="btn-primary" disabled={!!previewing} aria-label={`Approve ${r.title}`} onClick={() => setDeciding([r, true])}><Check size={16} aria-hidden="true" /> Approve</button><button type="button" className="btn-ghost" disabled={!!previewing} aria-label={`Decline ${r.title}`} onClick={() => setDeciding([r, false])}><X size={16} aria-hidden="true" /> Decline</button></div>
        </li>))}</ul> : <EmptyState text="Nothing to decide. New requests from your heads show up here and in your alerts." />}
    </section>
    {building.length > 0 && <section className="mb-8"><Title n={building.length}>Approved, to be built</Title>
      <ul className="panel divide-y divide-zinc-700/70 overflow-hidden">{building.map((r) => (
        <li key={r.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 px-5 py-4"><div className="min-w-56 flex-1"><p className="font-medium text-zinc-100">{r.title}</p><p className="text-sm text-zinc-500">{memberName(r.memberId)}, approved {day(r.decidedAt)}</p>{r.detail && <p className="mt-1 whitespace-pre-line break-words text-sm text-zinc-300">{r.detail}</p>}</div>
          <CardButton aria-label={`Take back approval of ${r.title}`} onClick={() => update('requests', r.id, { status: 'New' })}>Take back approval</CardButton></li>))}</ul></section>}
    {done.length > 0 && <section><Title n={done.length}>Decided</Title>
      <ul className="panel divide-y divide-zinc-700/70 overflow-hidden">{done.map((r) => (
        <li key={r.id} className="flex flex-wrap items-center gap-x-5 gap-y-1 px-5 py-3 text-sm"><span className="min-w-56 flex-1"><span className="font-medium text-zinc-100">{r.title}</span><span className="text-zinc-500">, {memberName(r.memberId)}</span></span><span className={r.status === 'Live' ? 'text-emerald-400' : 'text-zinc-500'}>{r.status === 'Live' ? (r.kind === 'access' ? 'Access given' : 'In the app') : 'Declined'} {day(r.liveAt || r.decidedAt)}</span></li>))}</ul></section>}
    {deciding && <Decide request={deciding[0]} yes={deciding[1]} onClose={() => setDeciding(null)} />}
  </>)
}

const steps = (r) => {
  const asked = { key: 'a', state: 'done', title: 'Sent', note: day(r.createdAt) }
  if (r.status === 'Declined') return [asked, { key: 'b', state: 'now', title: 'Not approved', note: day(r.decidedAt) }]
  const live = { key: 'c', state: r.status === 'Live' ? 'done' : 'later', title: r.kind === 'access' ? 'You have it' : 'In WorkHub', note: day(r.liveAt) }
  return [asked, { key: 'b', state: r.status === 'New' ? 'next' : 'done', title: r.status === 'New' ? 'Waiting for approval' : 'Approved', note: day(r.decidedAt) }, r.status === 'Approved' ? { ...live, state: 'next', title: 'Being built' } : live]
}

function MyRequests({ list, onEdit }) {
  const { remove } = useStore()
  if (!list.length) return <EmptyState text="No requests yet. Press New request and say what you need." />
  return (
    <ul className="panel divide-y divide-zinc-700/70 overflow-hidden">{list.map((r) => (
      <li key={r.id} className="grid gap-x-8 gap-y-4 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="min-w-0"><p className="text-xs text-zinc-500"><About r={r} /></p><h2 className="mt-1 text-base font-semibold leading-snug text-zinc-100">{r.title}</h2>{r.detail && <p className="mt-1 whitespace-pre-line break-words text-sm text-zinc-400">{r.detail}</p>}
          {r.status === 'New' && <div className="mt-3 flex gap-2"><CardButton aria-label={`Change ${r.title}`} onClick={() => onEdit(r)}><Pencil size={14} aria-hidden="true" /> Change</CardButton><CardButton aria-label={`Withdraw ${r.title}`} onClick={() => remove('requests', r.id)}><Trash2 size={14} aria-hidden="true" /> Withdraw</CardButton></div>}</div>
        <div><PathLine label={`Progress of ${r.title}`} steps={steps(r)} />{r.answer && <p className="mt-3 whitespace-pre-line break-words rounded-md bg-zinc-800 px-3 py-2 text-sm text-zinc-200">Answer: {r.answer}</p>}</div>
      </li>))}</ul>
  )
}

export default function Requests() {
  const { requests, amOwner, me } = useStore()
  const [form, setForm] = useState(null)
  const list = [...requests].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
  return (
    <>
      <PageHeader title="Requests" subtitle={amOwner ? 'What your heads want added to WorkHub. Only you can approve.' : 'Ask for something new in WorkHub, or for access to a page. Mukhtar approves it.'}
        action={!amOwner && <button type="button" className="btn-primary" onClick={() => setForm({})}><Plus size={16} aria-hidden="true" /> New request</button>} />
      {amOwner ? <OwnerView list={list} /> : <MyRequests list={list.filter((r) => r.memberId === me)} onEdit={setForm} />}
      {form && <RequestForm request={form.id ? form : null} onClose={() => setForm(null)} />}
    </>
  )
}
