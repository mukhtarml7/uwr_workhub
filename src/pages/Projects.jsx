import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BookOpen, FlaskConical, Lightbulb, Plus, Square } from 'lucide-react'
import { useStore } from '../data/store'
import { Avatar, Badge, Modal, PageHeader, Pills, RecordForm, EmptyState } from '../components/ui'
import ProjectCover from '../components/ProjectCover'
import { TEAMS } from '../data/constants'
import { PROJECT_TYPES, planFor, taskCount } from '../data/projectTypes'
import { projectFields } from './projectFields'
import { dueLabel } from '../data/dates'

const BAR = [['Done', 'bg-brand-500'], ['Review', 'bg-violet-400'], ['In progress', 'bg-sun'], ['To do', 'bg-zinc-500']]
const TYPE_ICON = { blank: [Square, '#ffcf45'], research: [FlaskConical, '#8ccbf5'], patent: [Lightbulb, '#c3b3f5'], content: [BookOpen, '#ffab7a'] }

/** Pick the kind of project first; it brings its own stages and first issues. */
function NewProject({ onClose }) {
  const { members, me, add, can } = useStore()
  const mine = can('projects') ? '' : me // someone who doesn't run Projects leads what they start
  const navigate = useNavigate()
  const [type, setType] = useState(PROJECT_TYPES[0])
  const [saved, setSaved] = useState(-1)
  const steps = type.stages.length + taskCount(type)

  const create = async (data) => {
    if (saved >= 0) return
    setSaved(0)
    const plan = type.stages.length ? planFor(type, data.start, data.due) : null
    const p = await add('projects', plan ? { ...data, start: plan.start, due: plan.due } : data)
    if (!p) { setSaved(-1); return }
    const issue = (x) => add('tasks', { projectId: p.id, status: 'To do', priority: 'Medium', assigneeId: '', description: '', labels: [], estimate: '', reporterId: me || '', ...x })
    let n = 0
    for (const stage of plan?.stages ?? []) {
      const epic = await issue({ title: stage.title, type: 'Epic', start: stage.start, due: stage.due, parentId: '' })
      setSaved(++n)
      for (const t of stage.tasks) { await issue({ ...t, type: 'Task', parentId: epic?.id || '' }); setSaved(++n) }
    }
    navigate(`/projects/${p.id}`)
  }

  return (
    <Modal open title="New project" onClose={saved >= 0 ? () => {} : onClose} width={640}>
      {saved >= 0 ? <p role="status" className="py-6 text-center text-sm text-zinc-300">Setting up the project{steps ? `, ${saved} of ${steps} items ready` : ''}</p> : (<>
        <div role="group" aria-label="Kind of project" className="mb-5 grid gap-2 sm:grid-cols-2">
          {PROJECT_TYPES.map((t) => {
            const [Icon, ground] = TYPE_ICON[t.key], on = t.key === type.key
            return (
              <button key={t.key} type="button" aria-pressed={on} onClick={() => setType(t)} className={`flex items-start gap-3 rounded-lg p-3 text-left ${on ? 'bg-zinc-800 ring-2 ring-brand-500' : 'bg-zinc-800/60 hover:bg-zinc-800'}`}>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-on-sun" style={{ background: ground }}><Icon size={19} aria-hidden="true" /></span>
                <span><span className="block font-display font-bold tracking-tight text-zinc-100">{t.name}</span><span className="block text-xs text-zinc-500">{t.hint}</span></span>
              </button>
            )
          })}
        </div>
        {type.stages.length > 0 && <p className="mb-5 text-sm text-zinc-400">Adds {taskCount(type)} tasks in {type.stages.length} stages: {type.stages.map(([s]) => s).join(', ')}. Due dates are spread between the start and due date, or over {type.days} days if you leave them empty. You can change or delete anything later.</p>}
        {type.key === 'patent' && <p className="mb-5 rounded-lg bg-sun/25 px-3 py-2 text-sm text-zinc-200">Everyone with “Can view” in Projects can open this project. Keep the invention details in a private Drive folder, not here, until it is filed.</p>}
        {mine && <p className="mb-5 text-sm text-zinc-300">You will lead this project: you add its issues and tasks and give them to people.</p>}
        <RecordForm key={type.key === 'blank' ? 'blank' : 'typed'} fields={projectFields(members, mine)} initial={{ ownerId: me || '', status: 'Planning', team: type.key === 'blank' ? 'Operations' : 'Technical' }} submitLabel="Create project" onSubmit={create} />
      </>)}
    </Modal>
  )
}

export default function Projects() {
  const { projects, tasks, memberName, level, me } = useStore()
  const mayStart = level('projects') !== 'none' && !!me
  const myOwn = projects.filter((p) => p.ownerId === me).length
  const [who, setWho] = useState('all')
  const [open, setOpen] = useState(false)
  const [team, setTeam] = useState('All')
  const shown = projects.filter((p) => (team === 'All' || p.team === team) && (who === 'all' || p.ownerId === me))

  return (
    <>
      <PageHeader
        title="Projects"
        subtitle="Research, patents, course development, client installations and camps."
        action={mayStart && <button className="btn-primary" onClick={() => setOpen(true)}><Plus size={16} /> New project</button>}
      />
      <div className="mb-5 flex flex-wrap items-center gap-3">{myOwn > 0 && myOwn < projects.length && <Pills label="Whose" value={who} onChange={setWho} options={[['all', 'Everyone'], ['mine', 'I lead']]} />}<Pills label="Team" value={team} onChange={setTeam} options={['All', ...TEAMS].map((t) => [t, t])} /></div>
      {shown.length === 0 ? <EmptyState text="No projects yet." /> : (
        <ul className="grid gap-5 lg:grid-cols-2">
          {shown.map((p) => {
            const pt = tasks.filter((t) => t.projectId === p.id && t.type !== 'Epic' && t.type !== 'Subtask')
            const n = (s) => pt.filter((t) => t.status === s).length, done = n('Done')
            const pct = pt.length ? Math.round((done / pt.length) * 100) : 0
            const due = dueLabel(p.due), todo = pt.filter((t) => t.status !== 'Done').sort((a, b) => (a.due || '9').localeCompare(b.due || '9')).slice(0, 2)
            return (
              <li key={p.id} className="cover-host anim-item lift panel relative flex flex-col">
                <ProjectCover p={p} pct={pct} />
                <div className="flex flex-1 flex-col gap-4 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0"><h2><Link to={`/projects/${p.id}`} className="card-open font-display text-xl font-bold leading-snug tracking-tight">{p.name}</Link></h2><p className="text-sm text-zinc-500">{[p.client, p.team].filter(Boolean).join(', ')}{p.due && <>, <span className={due.tone}>due {due.text}</span></>}</p></div>
                    <span className="shrink-0"><Badge value={p.status} /></span>
                  </div>
                  <div>
                    <span aria-hidden="true" className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-zinc-700">{BAR.map(([s, cls]) => n(s) > 0 && <span key={s} className={cls} style={{ flexGrow: n(s) }} />)}</span>
                    <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-400">{pt.length ? BAR.map(([s, cls]) => n(s) > 0 && <span key={s} className="flex items-center gap-1.5"><span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${cls}`} />{n(s)} {s.toLowerCase()}</span>) : 'No tasks yet'}</p>
                  </div>
                  <div className="mt-auto flex flex-wrap items-end justify-between gap-4 border-t border-zinc-700/70 pt-4">
                    <div className="min-w-0 flex-1 basis-full text-sm sm:basis-0">{todo.length ? <><p className="text-xs text-zinc-500">Next up</p>{todo.map((t) => { const d = dueLabel(t.due); return <p key={t.id} className="flex justify-between gap-3"><span className="truncate text-zinc-200">{t.title}</span><span className={`shrink-0 text-xs ${d.tone}`}>{d.text}</span></p> })}</> : <p className="text-zinc-500">{pt.length ? 'Everything is done' : 'Open it to add the first task'}</p>}</div>
                    {p.ownerId && <span className="flex items-center gap-2 text-xs text-zinc-400"><Avatar name={memberName(p.ownerId)} size="h-8 w-8" /><span>Lead<span className="block font-medium text-zinc-200">{memberName(p.ownerId).split(' ')[0]}</span></span></span>}
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {open && <NewProject onClose={() => setOpen(false)} />}
    </>
  )
}
