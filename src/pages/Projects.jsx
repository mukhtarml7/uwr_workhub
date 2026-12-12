import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { useStore } from '../data/store'
import { Avatar, Badge, Modal, PageHeader, RecordForm, EmptyState } from '../components/ui'
import { PROJECT_STATUSES, TEAMS } from '../data/constants'
import { dueLabel } from '../data/dates'

export const projectFields = (members) => [
  { name: 'name', label: 'Project name', required: true, full: true },
  { name: 'client', label: 'Client or school' },
  { name: 'team', label: 'Team', type: 'select', options: TEAMS },
  { name: 'status', label: 'Status', type: 'select', options: PROJECT_STATUSES },
  { name: 'ownerId', label: 'Owner', type: 'select', options: members.map((m) => ({ value: m.id, label: m.name })) },
  { name: 'start', label: 'Start date', type: 'date' },
  { name: 'due', label: 'Due date', type: 'date' },
  { name: 'description', label: 'Description', type: 'textarea' },
]

export default function Projects() {
  const { projects, tasks, members, add, memberName } = useStore()
  const [open, setOpen] = useState(false)
  const [team, setTeam] = useState('All')
  const navigate = useNavigate()
  const shown = projects.filter((p) => team === 'All' || p.team === team)

  return (
    <>
      <PageHeader
        title="Projects"
        subtitle="Client installations, camps and internal initiatives."
        action={<button className="btn-primary" onClick={() => setOpen(true)}><Plus size={16} /> New project</button>}
      />
      <div className="mb-4 flex gap-2">
        {['All', ...TEAMS].map((t) => (
          <button key={t} onClick={() => setTeam(t)} className={`rounded-full px-3 py-1 text-sm ${team === t ? 'bg-brand-500/20 text-brand-400' : 'text-zinc-400 hover:bg-white/5'}`}>{t}</button>
        ))}
      </div>
      {shown.length === 0 ? <EmptyState text="No projects yet." /> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((p) => {
            const pt = tasks.filter((t) => t.projectId === p.id)
            const done = pt.filter((t) => t.status === 'Done').length
            const pct = pt.length ? Math.round((done / pt.length) * 100) : 0
            const due = dueLabel(p.due)
            return (
              <Link key={p.id} to={`/projects/${p.id}`} className="panel block p-5 transition hover:border-brand-500/40">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-medium">{p.name}</h3>
                  <Badge value={p.status} />
                </div>
                <p className="mt-1 text-xs text-zinc-500">{p.client} · {p.team}</p>
                <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/5">
                  <div className="h-full bg-brand-500" style={{ width: `${pct}%` }} />
                </div>
                <div className="mt-3 flex items-center justify-between text-xs text-zinc-400">
                  <span className="flex items-center gap-2"><Avatar name={memberName(p.ownerId)} size="h-6 w-6" /> {done}/{pt.length} tasks</span>
                  <span className={due.tone}>{due.text}</span>
                </div>
              </Link>
            )
          })}
        </div>
      )}
      <Modal open={open} title="New project" onClose={() => setOpen(false)}>
        <RecordForm
          fields={projectFields(members)}
          initial={{ status: 'Planning', team: 'Operations' }}
          submitLabel="Create project"
          onSubmit={async (data) => { const p = await add('projects', data); setOpen(false); if (p) navigate(`/projects/${p.id}`) }}
        />
      </Modal>
    </>
  )
}
