import { useState } from 'react'
import { Plus } from 'lucide-react'
import { useStore } from '../data/store'
import { Avatar, Badge, Modal, PageHeader, RecordForm, EmptyState } from '../components/ui'
import { TRAINING_MODES, TRAINING_STATUSES } from '../data/constants'
import { daysFromToday, fmtDate } from '../data/dates'

const fields = (members) => [
  { name: 'title', label: 'Session title', required: true, full: true },
  { name: 'location', label: 'School or location' },
  { name: 'mode', label: 'Mode', type: 'select', options: TRAINING_MODES },
  { name: 'trainerId', label: 'Trainer', type: 'select', options: members.map((m) => ({ value: m.id, label: m.name })) },
  { name: 'status', label: 'Status', type: 'select', options: TRAINING_STATUSES },
  { name: 'date', label: 'Date', type: 'date', required: true },
  { name: 'time', label: 'Start time', type: 'time' },
  { name: 'durationHrs', label: 'Duration (hours)', type: 'number', step: '0.5' },
  { name: 'participants', label: 'Participants', type: 'number' },
  { name: 'notes', label: 'Notes and feedback', type: 'textarea' },
]

export default function Training() {
  const { trainings, members, add, update, remove, memberName } = useStore()
  const [tab, setTab] = useState('Upcoming')
  const [editing, setEditing] = useState(null)

  const list = trainings
    .filter((t) => (tab === 'Upcoming' ? daysFromToday(t.date) >= 0 : daysFromToday(t.date) < 0))
    .sort((a, b) => (tab === 'Upcoming' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)))
  const delivered = trainings.filter((t) => t.status === 'Delivered')
  const hours = delivered.reduce((s, t) => s + Number(t.durationHrs || 0), 0)
  const learners = delivered.reduce((s, t) => s + Number(t.participants || 0), 0)

  return (
    <>
      <PageHeader
        title="Training"
        subtitle={`${delivered.length} sessions delivered, ${hours} hours, ${learners} learners reached`}
        action={<button className="btn-primary" onClick={() => setEditing('new')}><Plus size={16} /> Schedule session</button>}
      />
      <div className="mb-4 flex flex-wrap gap-2">
        {['Upcoming', 'Past'].map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`rounded-full px-3 py-1 text-sm ${tab === t ? 'bg-white/[0.08] text-zinc-100 ring-1 ring-inset ring-white/10' : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'}`}>{t}</button>
        ))}
      </div>
      {list.length === 0 ? <EmptyState text={`No ${tab.toLowerCase()} sessions.`} /> : (
        <div className="panel overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-zinc-500">
              <tr className="border-b border-white/10">
                {['Date', 'Session', 'Location', 'Trainer', 'Learners', 'Status'].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {list.map((t) => (
                <tr key={t.id} onClick={() => setEditing(t)} className="cursor-pointer border-b border-white/5 hover:bg-white/[0.03]">
                  <td className="whitespace-nowrap px-4 py-3 text-zinc-300">{fmtDate(t.date)} <span className="text-zinc-500">{t.time}</span></td>
                  <td className="px-4 py-3">{t.title}<p className="text-xs text-zinc-500">{t.mode}, {t.durationHrs}h</p></td>
                  <td className="px-4 py-3 text-zinc-400">{t.location}</td>
                  <td className="px-4 py-3"><span className="flex items-center gap-2"><Avatar name={memberName(t.trainerId)} size="h-6 w-6" />{memberName(t.trainerId)}</span></td>
                  <td className="px-4 py-3 text-zinc-400">{t.participants}</td>
                  <td className="px-4 py-3"><Badge value={t.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Modal open={!!editing} title={editing === 'new' ? 'Schedule session' : 'Edit session'} onClose={() => setEditing(null)}>
        <RecordForm
          fields={fields(members)}
          initial={editing === 'new' ? { status: 'Scheduled', mode: 'On-site', durationHrs: 2 } : editing}
          onSubmit={(data) => { if (editing === 'new') add('trainings', data); else update('trainings', editing.id, data); setEditing(null) }}
          onDelete={editing && editing !== 'new' ? () => { remove('trainings', editing.id); setEditing(null) } : undefined}
        />
      </Modal>
    </>
  )
}
