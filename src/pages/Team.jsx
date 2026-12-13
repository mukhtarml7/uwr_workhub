import { useState } from 'react'
import { Plus } from 'lucide-react'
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
const fields = [
  { name: 'name', label: 'Name', required: true },
  { name: 'role', label: 'Job title' },
  { name: 'team', label: 'Team', type: 'select', options: TEAMS },
  { name: 'email', label: 'Login email (same as UWR Leave)', type: 'email', required: true },
  { name: 'access', label: 'Access', type: 'select', options: ACCESS_OPTIONS },
  { name: 'phone', label: 'WhatsApp number (with country code)', placeholder: '+971 50 123 4567' },
  { name: 'notifyEmail', label: 'Email digest', type: 'select', options: [{ value: 'true', label: 'On' }, { value: 'false', label: 'Off' }] },
  { name: 'notifyWhatsapp', label: 'WhatsApp alerts', type: 'select', options: [{ value: 'true', label: 'On' }, { value: 'false', label: 'Off' }] },
]
const toForm = (m) => ({ ...m, notifyEmail: String(m.notifyEmail ?? true), notifyWhatsapp: String(m.notifyWhatsapp ?? false) })
const fromForm = (d) => ({ ...d, phone: (d.phone || '').replace(/[^\d+]/g, ''), notifyEmail: d.notifyEmail !== 'false', notifyWhatsapp: d.notifyWhatsapp === 'true' })

export default function Team() {
  const { members, tasks, trainings, content, add, update, remove } = useStore()
  const [editing, setEditing] = useState(null)

  return (
    <>
      <PageHeader
        title="Team"
        subtitle={`${members.length} people across ${TEAMS.join(' and ')}. People log in with their UWR Leave email.`}
        action={<button className="btn-primary" onClick={() => setEditing('new')}><Plus size={16} /> Add person</button>}
      />
      {TEAMS.map((team) => (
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
                    <p className="font-medium">{m.name}{m.access && m.access !== 'member' && <span className="ml-2 rounded-full bg-brand-500/15 px-1.5 py-0.5 text-[10px] text-brand-400">{ACCESS_LABEL[m.access]}</span>}</p>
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
          initial={editing === 'new' ? { team: 'Technical', access: 'member', notifyEmail: 'true', notifyWhatsapp: 'false' } : editing && toForm(editing)}
          onSubmit={(raw) => { const data = fromForm(raw); if (editing === 'new') add('members', data); else update('members', editing.id, data); setEditing(null) }}
          onDelete={editing && editing !== 'new' ? () => { remove('members', editing.id); setEditing(null) } : undefined}
        />
      </Modal>
    </>
  )
}
