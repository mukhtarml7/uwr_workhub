import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { useStore } from '../data/store'
import { Avatar, Badge, Modal, PageHeader, RecordForm, EmptyState } from '../components/ui'
import { TEAMS } from '../data/constants'
import { projectFields } from './projectFields'
import { dueLabel } from '../data/dates'

export default function Projects() {
  const { projects, tasks, members, add, memberName, isOps } = useStore()
  const [open, setOpen] = useState(false)
  const [team, setTeam] = useState('All')
  const navigate = useNavigate()
  const shown = projects.filter((p) => team === 'All' || p.team === team)

  return (
    <>
      <PageHeader
        title="Projects"
        subtitle="Client installations, camps and internal initiatives."
        action={isOps && <button className="btn-primary" onClick={() => setOpen(true)}><Plus size={16} /> New project</button>}
      />
      <div className="mb-4 flex gap-2">
        {['All', ...TEAMS].map((t) => (
          <button key={t} onClick={() => setTeam(t)} className={`rounded-full px-3 py-1 text-sm ${team === t ? 'bg-white/[0.08] text-zinc-100 ring-1 ring-inset ring-white/10' : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'}`}>{t}</button>
        ))}
      </div>
      {shown.length === 0 ? <EmptyState text="No projects yet." /> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((p) => {
            const pt = tasks.filter((t) => t.projectId === p.id && t.type !== 'Epic' && t.type !== 'Subtask')
            const done = pt.filter((t) => t.status === 'Done').length
            const pct = pt.length ? Math.round((done / pt.length) * 100) : 0
            const due = dueLabel(p.due)
            return (
              <Link key={p.id} to={`/projects/${p.id}`} className="anim-item lift panel block p-5">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-medium"><span className="mr-2 font-mono text-xs text-zinc-500">{p.key}</span>{p.name}</h3>
                  <Badge value={p.status} />
                </div>
                <p className="mt-1 text-xs text-zinc-500">{p.client} · {p.team}</p>
                <div className="mt-4 h-1 overflow-hidden rounded-full bg-white/[0.06]">
                  <div className="h-full rounded-full bg-gradient-to-r from-brand-500 to-brand-400 transition-[width] duration-700" style={{ width: `${pct}%` }} />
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
