import { useState } from 'react'
import { Plus } from 'lucide-react'
import { useStore } from '../data/store'
import { Avatar, Modal, PageHeader, RecordForm } from '../components/ui'
import { TEAMS } from '../data/constants'
import { daysFromToday } from '../data/dates'

const fields = [
  { name: 'name', label: 'Name', required: true },
  { name: 'role', label: 'Role' },
  { name: 'team', label: 'Team', type: 'select', options: TEAMS },
  { name: 'email', label: 'Email', type: 'email' },
]

export default function Team() {
  const { members, tasks, trainings, content, add, update, remove } = useStore()
  const [editing, setEditing] = useState(null)

  return (
    <>
      <PageHeader
        title="Team"
        subtitle={`${members.length} people across ${TEAMS.join(' and ')}`}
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
                <button key={m.id} onClick={() => setEditing(m)} className="panel flex items-center gap-4 p-4 text-left hover:border-white/20">
                  <Avatar name={m.name} size="h-11 w-11" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{m.name}</p>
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
          initial={editing === 'new' ? { team: 'Technical' } : editing}
          onSubmit={(data) => { if (editing === 'new') add('members', data); else update('members', editing.id, data); setEditing(null) }}
          onDelete={editing && editing !== 'new' ? () => { remove('members', editing.id); setEditing(null) } : undefined}
        />
      </Modal>
    </>
  )
}
