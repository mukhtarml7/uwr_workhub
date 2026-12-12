import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Pencil, Plus } from 'lucide-react'
import { useStore } from '../data/store'
import Board from '../components/Board'
import { Avatar, Badge, Modal, PageHeader, RecordForm } from '../components/ui'
import { PRIORITIES, TASK_STATUSES } from '../data/constants'
import { dueLabel, fmtDate } from '../data/dates'
import { projectFields } from './Projects'

const taskFields = (members) => [
  { name: 'title', label: 'Task', required: true, full: true },
  { name: 'assigneeId', label: 'Assignee', type: 'select', allowEmpty: true, options: members.map((m) => ({ value: m.id, label: m.name })) },
  { name: 'priority', label: 'Priority', type: 'select', options: PRIORITIES },
  { name: 'status', label: 'Status', type: 'select', options: TASK_STATUSES },
  { name: 'due', label: 'Due date', type: 'date' },
]

export default function ProjectDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { projects, tasks, members, add, update, remove, memberName } = useStore()
  const [editing, setEditing] = useState(null) // task object, 'new', or 'project'
  const project = projects.find((p) => p.id === id)
  if (!project) return <p className="text-zinc-400">Project not found. <Link className="text-brand-400" to="/projects">Back to projects</Link></p>

  const projectTasks = tasks.filter((t) => t.projectId === id)

  return (
    <>
      <Link to="/projects" className="mb-4 inline-flex items-center gap-1 text-sm text-zinc-400 hover:text-zinc-200"><ArrowLeft size={14} /> Projects</Link>
      <PageHeader
        title={project.name}
        subtitle={`${project.client} · ${project.team} · Owner ${memberName(project.ownerId)} · ${fmtDate(project.start)} to ${fmtDate(project.due)}`}
        action={
          <div className="flex items-center gap-2">
            <Badge value={project.status} />
            <button className="btn-ghost" onClick={() => setEditing('project')}><Pencil size={15} /> Edit</button>
            <button className="btn-primary" onClick={() => setEditing('new')}><Plus size={16} /> Add task</button>
          </div>
        }
      />
      {project.description && <p className="-mt-3 mb-6 max-w-3xl text-sm text-zinc-400">{project.description}</p>}

      <Board
        columns={TASK_STATUSES}
        items={projectTasks}
        groupBy="status"
        onMove={(taskId, status) => update('tasks', taskId, { status })}
        renderCard={(t) => {
          const due = dueLabel(t.due, t.status === 'Done')
          return (
            <button className="w-full text-left" onClick={() => setEditing(t)}>
              <p className="text-sm">{t.title}</p>
              <div className="mt-2 flex items-center justify-between">
                <Badge value={t.priority} kind="priority" />
                <span className="flex items-center gap-2">
                  <span className={`text-[11px] ${due.tone}`}>{due.text}</span>
                  <Avatar name={memberName(t.assigneeId)} size="h-6 w-6" />
                </span>
              </div>
            </button>
          )
        }}
      />

      <Modal open={editing === 'new' || (editing && editing.title !== undefined)} title={editing === 'new' ? 'New task' : 'Edit task'} onClose={() => setEditing(null)}>
        <RecordForm
          fields={taskFields(members)}
          initial={editing === 'new' ? { status: 'To do', priority: 'Medium' } : editing}
          onSubmit={(data) => {
            if (editing === 'new') add('tasks', { ...data, projectId: id })
            else update('tasks', editing.id, data)
            setEditing(null)
          }}
          onDelete={editing !== 'new' ? () => { remove('tasks', editing.id); setEditing(null) } : undefined}
        />
      </Modal>

      <Modal open={editing === 'project'} title="Edit project" onClose={() => setEditing(null)}>
        <RecordForm
          fields={projectFields(members)}
          initial={project}
          onSubmit={(data) => { update('projects', id, data); setEditing(null) }}
          onDelete={() => { remove('projects', id); navigate('/projects') }}
        />
      </Modal>
    </>
  )
}
