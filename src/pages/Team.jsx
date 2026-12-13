import { useState } from 'react'
import { Plus, Crown } from 'lucide-react'
import { useStore } from '../data/store'
import { Avatar, Modal, PageHeader, RecordForm } from '../components/ui'
import { TEAMS } from '../data/constants'
import { daysFromToday } from '../data/dates'

export const ACCESS_LABEL = { member: 'Member', trainer: 'Trainer', ops: 'Ops admin', admin: 'Admin' }
const ACCESS_OPTIONS = [
  { value: 'member', label: 'Member (works on issues)' },
  { value: 'trainer', label: 'Trainer (availability, sessions, student feedback)' },
  { value: 'ops', label: 'Ops admin (projects, scheduling, students)' },
  { value: 'admin', label: 'Admin (everything, manages the team)' },
]
const baseFields = [
  { name: 'name', label: 'Name', required: true },
  { name: 'role', label: 'Job title' },
  { name: 'team', label: 'Team', type: 'select', options: TEAMS },
  { name: 'email', label: 'Login email (same as UWR Leave)', type: 'email', required: true },
  { name: 'access', label: 'Access', type: 'select', options: ACCESS_OPTIONS },
  { name: 'isTrainer', label: 'Also takes training sessions?', type: 'select', options: [{ value: 'false', label: 'No' }, { value: 'true', label: 'Yes: also a trainer (availability, sessions, feedback)' }] },
  { name: 'phone', label: 'WhatsApp number (with country code)', placeholder: '+971 50 123 4567' },
  { name: 'notifyWhatsapp', label: 'WhatsApp session alerts', type: 'select', options: [{ value: 'true', label: 'On: new session + 15-minute reminder' }, { value: 'false', label: 'Off' }] },
]
const toForm = (m) => ({ ...m, isTrainer: String(!!m.isTrainer), notifyWhatsapp: String(m.notifyWhatsapp !== false) })
const fromForm = (d) => ({ ...d, phone: (d.phone || '').replace(/[^\d+]/g, ''), isTrainer: d.isTrainer === 'true' || d.access === 'trainer', notifyWhatsapp: d.notifyWhatsapp !== 'false' })

export default function Team() {
  const { members, tasks, trainings, content, add, update, remove, amOwner } = useStore()
  const [editing, setEditing] = useState(null)
  // Only the owner makes or changes admins (the database enforces this too). The owner always stays admin.
  const editingOwner = editing && editing !== 'new' && editing.isOwner
  const editingAdmin = editing && editing !== 'new' && editing.access === 'admin'
  const accessOpts = editingOwner ? ACCESS_OPTIONS.filter((o) => o.value === 'admin')
    : amOwner ? ACCESS_OPTIONS
      : editingAdmin ? ACCESS_OPTIONS.filter((o) => o.value === 'admin') : ACCESS_OPTIONS.filter((o) => o.value !== 'admin')
  const fields = baseFields.map((f) => (f.name === 'access' ? { ...f, options: accessOpts } : f))
  const teams = TEAMS.filter((t) => members.some((m) => m.team === t))

  return (
    <>
      <PageHeader
        title="Team"
        subtitle={`${members.length} people across ${teams.length} teams. People log in with their UWR Google or UWR Leave email.`}
        action={<button className="btn-primary" onClick={() => setEditing('new')}><Plus size={16} /> Add person</button>}
      />
      {teams.map((team) => (
        <section key={team} className="mb-8">
          <h2 className="mb-3 text-sm font-medium text-zinc-400">{team}</h2>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {members.filter((m) => m.team === team).map((m) => {
              const open = tasks.filter((t) => t.assigneeId === m.id && t.status !== 'Done')
              const overdue = open.filter((t) => daysFromToday(t.due) < 0).length
              const sessions = trainings.filter((t) => t.trainerId === m.id && daysFromToday(t.date) >= 0).length
              const items = content.filter((c) => c.ownerId === m.id && c.stage !== 'Published').length
              return (
                <button key={m.id} onClick={() => setEditing(m)} className="anim-item lift panel flex items-center gap-4 p-4 text-left">
                  <Avatar name={m.name} size="h-11 w-11" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{m.name}{m.isOwner && <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-400"><Crown size={10} /> Owner</span>}{m.access && m.access !== 'member' && <span className="ml-2 rounded-full bg-brand-500/15 px-1.5 py-0.5 text-[10px] text-brand-400">{ACCESS_LABEL[m.access]}</span>}{m.isTrainer && m.access !== 'trainer' && <span className="ml-1.5 rounded-full bg-violet-500/15 px-1.5 py-0.5 text-[10px] text-violet-400">Trainer</span>}</p>
                    <p className="truncate text-xs text-zinc-500">{m.role}</p>
                    <p className="mt-2 text-xs text-zinc-400">
                      {open.length} tasks{overdue > 0 && <span className="text-rose-400"> ({overdue} overdue)</span>} · {sessions} sessions · {items} content
                    </p>
                  </div>
                </button>
              )
            })}
          </div>
        </section>
      ))}
      <Modal open={!!editing} title={editing === 'new' ? 'Add person' : 'Edit person'} onClose={() => setEditing(null)}>
        <RecordForm
          fields={fields}
          initial={editing === 'new' ? { team: 'Technical', access: 'member', isTrainer: 'false', notifyWhatsapp: 'true' } : editing && toForm(editing)}
          onSubmit={(raw) => { const data = fromForm(raw); if (editing === 'new') add('members', data); else update('members', editing.id, data); setEditing(null) }}
          onDelete={editing && editing !== 'new' && !editing.isOwner && (amOwner || editing.access !== 'admin') ? () => { remove('members', editing.id); setEditing(null) } : undefined}
        />
      </Modal>
    </>
  )
}
