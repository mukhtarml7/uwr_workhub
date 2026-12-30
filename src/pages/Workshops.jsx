import { useState } from 'react'
import { useOpenParam } from '../components/useOpenParam'
import { Plus } from 'lucide-react'
import { useStore } from '../data/store'
import { Avatar, Badge, DateLeaf, Modal, PageHeader, Pills, RecordForm, EmptyState } from '../components/ui'
import { TRAINING_MODES, TRAINING_STATUSES } from '../data/constants'
import { daysFromToday, fmtDay } from '../data/dates'

const fields = (members) => [
  { name: 'title', label: 'Workshop title', required: true, full: true },
  { name: 'location', label: 'School or location' },
  { name: 'mode', label: 'Mode', type: 'select', options: TRAINING_MODES },
  { name: 'trainerId', label: 'Trainer', type: 'select', options: members.map((m) => ({ value: m.id, label: m.name })) },
  { name: 'status', label: 'Status', type: 'select', options: TRAINING_STATUSES },
  { name: 'date', label: 'Date', type: 'date', required: true },
  { name: 'time', label: 'Start time', type: 'time' },
  { name: 'durationHrs', label: 'Duration (hours)', type: 'number', step: '0.5' },
  { name: 'participants', label: 'Participants', type: 'number' },
  { name: 'contactName', label: 'Contact there (rates it at the end)' },
  { name: 'contactEmail', label: 'Email of the contact', type: 'email' },
  { name: 'notes', label: 'Notes and feedback', type: 'textarea' },
]

function Facts({ t, trainer }) {
  const rows = [['Status', t.status], ['Date', [fmtDay(t.date), t.time].filter(Boolean).join(' at ')], ['Length', t.durationHrs && `${t.durationHrs} hours`], ['Mode', t.mode], ['Place', t.location], ['Trainer', trainer], ['Participants', t.participants], ['Notes', t.notes]].filter(([, v]) => v)
  return <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2.5 text-sm">{rows.map(([k, v]) => <div key={k} className="contents"><dt className="text-zinc-500">{k}</dt><dd className="whitespace-pre-wrap text-zinc-200">{v}</dd></div>)}</dl>
}

export default function Workshops() {
  const { trainings, members, add, update, remove, memberName, can, heads, me } = useStore()
  const runs = can('workshops')
  const [tab, setTab] = useState('Upcoming')
  const [openId, setOpenId] = useOpenParam()
  const [adding, setAdding] = useState(false)
  const editing = adding ? 'new' : trainings.find((t) => t.id === openId) || null
  const setEditing = (t) => { setAdding(t === 'new'); if (t !== 'new') setOpenId(t?.id || '') }

  const list = trainings
    .filter((t) => (tab === 'Upcoming' ? daysFromToday(t.date) >= 0 : daysFromToday(t.date) < 0))
    .sort((a, b) => (tab === 'Upcoming' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)))
  const delivered = trainings.filter((t) => t.status === 'Delivered')
  const hours = delivered.reduce((s, t) => s + Number(t.durationHrs || 0), 0)
  const learners = delivered.reduce((s, t) => s + Number(t.participants || 0), 0)

  // The person in charge changes any workshop; a trainer updates their own.
  const mayEdit = editing === 'new' || runs || editing?.trainerId === me
  return (
    <>
      <PageHeader
        title="Workshops"
        subtitle={`${delivered.length} ${delivered.length === 1 ? 'workshop' : 'workshops'} delivered, ${hours} hours, ${learners} learners reached`}
        action={runs && <button className="btn-primary" onClick={() => setEditing('new')}><Plus size={16} /> Schedule workshop</button>}
      />
      <div className="mb-5"><Pills label="When" value={tab} onChange={setTab} options={[['Upcoming', 'Upcoming'], ['Past', 'Past']]} /></div>
      {list.length === 0 ? <EmptyState text={`No ${tab.toLowerCase()} workshops.`} /> : (
        <div className="space-y-6">
          {[...new Set(list.map((t) => t.date.slice(0, 7)))].map((m) => (
            <section key={m} className="anim-item">
              <h2 className="mb-3 font-display text-xl font-bold tracking-tight">{new Date(`${m}-01T00:00:00`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h2>
              <ul className="panel divide-y divide-zinc-700/70 overflow-hidden">
                {list.filter((t) => t.date.startsWith(m)).map((t) => { const n = daysFromToday(t.date); return (
                  <li key={t.id}>
                    <button type="button" onClick={() => setEditing(t)} className="flex w-full flex-wrap items-center gap-x-3 gap-y-3 px-5 py-4 sm:gap-x-5 text-left transition-colors hover:bg-white/[0.03]">
                      <DateLeaf date={t.date} tone={n === 0 ? 'var(--color-leaf)' : undefined} />
                      <span className="text-sm max-sm:order-1 max-sm:grow sm:w-28"><span className="block font-medium tabular-nums text-zinc-100">{t.time || 'No time'}</span><span className="block text-xs text-zinc-500">{t.durationHrs ? `${t.durationHrs} hours` : ''}</span>{n >= 0 && n <= 7 && <span className="block text-xs font-medium text-amber-400">{n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `In ${n} days`}</span>}</span>
                      <span className="flex-1 max-sm:basis-[calc(100%-4.25rem)] sm:min-w-48"><span className="block font-display text-lg font-bold leading-snug tracking-tight text-zinc-100">{t.title}</span><span className="block text-sm text-zinc-500">{[t.location, t.mode].filter(Boolean).join(', ')}</span></span>
                      <span className="flex items-center gap-2 text-sm text-zinc-300 max-sm:order-1"><Avatar name={memberName(t.trainerId)} size="h-7 w-7" />{memberName(t.trainerId)}</span>
                      <span className="text-center max-sm:order-1 sm:w-20"><span className="figure block text-2xl leading-none text-zinc-100">{t.participants || 0}</span><span className="text-xs text-zinc-500">learners</span></span>
                      <span className="max-sm:order-1"><Badge value={t.status} /></span>
                    </button>
                  </li>
                ) })}
              </ul>
            </section>
          ))}
        </div>
      )}
      <Modal open={!!editing} title={editing === 'new' ? 'Schedule workshop' : mayEdit ? 'Edit workshop' : editing?.title || ''} onClose={() => setEditing(null)}>
        {editing && !mayEdit ? <Facts t={editing} trainer={memberName(editing.trainerId)} /> : <RecordForm
          fields={fields(runs ? members : members.filter((m) => m.id === me))}
          initial={editing === 'new' ? { status: 'Scheduled', mode: 'On-site', durationHrs: 2 } : editing}
          onSubmit={(data) => { if (editing === 'new') add('trainings', data); else update('trainings', editing.id, data); setEditing(null) }}
          onDelete={heads('workshops') && editing && editing !== 'new' ? () => { remove('trainings', editing.id); setEditing(null) } : undefined}
        />}
      </Modal>
    </>
  )
}
