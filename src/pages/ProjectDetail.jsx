import { celebrate } from '../data/celebrate'
import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Pencil, Plus, Columns3, List, GanttChart } from 'lucide-react'
import { useStore } from '../data/store'
import Board from '../components/Board'
import Timeline from '../components/Timeline'
import { Avatar, Badge, Modal, PageHeader, RecordForm } from '../components/ui'
import { FilterBar, IssueList, TypeIcon, useIssueFilter, useOpenIssue, SubtaskCount, isSub } from '../components/issues'
import { openCreate } from '../components/CreateIssue'
import { TASK_STATUSES, TYPE_STYLE } from '../data/constants'
import { dueLabel, fmtDate } from '../data/dates'
import { projectFields } from './projectFields'

const VIEWS = [['board', 'Board', Columns3], ['list', 'List', List], ['timeline', 'Timeline', GanttChart]]

export function issueTimelineGroups(issues, { by, memberName, issueKey, tasks, canAddIssue = () => true }) {
  const subProgress = (id) => { const k = tasks.filter((x) => x.parentId === id && x.type === 'Subtask'); return k.length ? k.filter((x) => x.status === 'Done').length / k.length : null }
  const toItem = (t, depth = 0) => ({
    onAdd: t.type !== 'Epic' && !isSub(t) && canAddIssue(t.projectId, t.id, 'Subtask') ? () => openCreate({ projectId: t.projectId, type: 'Subtask', parentId: t.id, assigneeId: t.assigneeId || '' }) : undefined,
    id: t.id, label: `${issueKey(t)} ${t.title}`, start: t.start || '', end: t.due || '', depth,
    color: TYPE_STYLE[t.type]?.color || '#2f8cff', done: t.status === 'Done',
    progress: t.type === 'Epic' ? (() => { const k = tasks.filter((x) => x.parentId === t.id && !isSub(x)); return k.length ? k.filter((x) => x.status === 'Done').length / k.length : 0 })() : t.status === 'Done' ? 1 : subProgress(t.id) ?? (t.status === 'Review' ? 0.75 : t.status === 'In progress' ? 0.4 : 0),
    icon: <TypeIcon type={t.type} />, avatar: <Avatar name={memberName(t.assigneeId)} size="h-5 w-5" />, issue: t,
  })
  const sortD = (a, b) => (a.start || a.due || '9999').localeCompare(b.start || b.due || '9999')
  // A task followed by its subtasks, one level deeper.
  const withSubs = (t, depth) => [toItem(t, depth), ...issues.filter((s) => isSub(s) && s.parentId === t.id).sort(sortD).map((s) => toItem(s, depth + 1))]
  if (by === 'assignee') {
    const ids = [...new Set(issues.map((t) => t.assigneeId || ''))]
    issues = issues.filter((t) => t.type !== 'Epic')
    return ids.map((id) => ({ id: id || 'none', label: memberName(id), sub: `${issues.filter((t) => (t.assigneeId || '') === id).length} issues`, items: issues.filter((t) => (t.assigneeId || '') === id).sort(sortD).map((t) => toItem(t)) }))
  }
  // by epic: each epic followed by its issues, then issues without an epic
  const ids = new Set(issues.map((t) => t.id))
  const epics = issues.filter((t) => t.type === 'Epic').sort(sortD)
  const groups = epics.map((e) => ({ id: e.id, items: [toItem(e), ...issues.filter((t) => t.parentId === e.id && !isSub(t)).sort(sortD).flatMap((t) => withSubs(t, 1))] }))
  const loose = issues.filter((t) => t.type !== 'Epic' && (isSub(t) ? !ids.has(t.parentId) : (!t.parentId || !ids.has(t.parentId)))).sort(sortD)
  if (loose.length) groups.push({ id: 'loose', label: epics.length ? 'Not in an epic' : '', items: loose.flatMap((t) => (isSub(t) ? [toItem(t)] : withSubs(t, 0))) })
  return groups
}

export const timelineChange = (update) => (item, { start, end }) => {
  const t = item.issue
  if (!t.start) update('tasks', t.id, { due: end }) // a due-date-only issue moves as a milestone
  else update('tasks', t.id, { start, due: end })
}

export default function ProjectDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const view = params.get('view') || 'board'
  const store = useStore()
  const { projects, tasks, members, update, remove, memberName, issueKey, canAddIssue, isOps, me } = store
  const openIssue = useOpenIssue()
  const [editing, setEditing] = useState(false)
  const [groupBy, setGroupBy] = useState('epic')
  const project = projects.find((p) => p.id === id)
  const projectTasks = tasks.filter((t) => t.projectId === id)
  const { filter, setFilter, filtered } = useIssueFilter(projectTasks)
  if (!project) return <p className="text-zinc-400">Project not found. <Link className="text-brand-400" to="/projects">Back to projects</Link></p>

  const done = projectTasks.filter((t) => t.status === 'Done').length
  const canAdd = canAddIssue(id, '', 'Task')
  const setView = (v) => { const n = new URLSearchParams(params); n.set('view', v); setParams(n) }

  return (
    <>
      <PageHeader
        title={<span className="flex items-center gap-3">{project.name}<span className="rounded-md bg-white/5 px-2 py-0.5 font-mono text-sm text-zinc-400">{project.key}</span></span>}
        subtitle={`${project.client} · ${project.team} · Lead ${memberName(project.ownerId)} · ${fmtDate(project.start)} to ${fmtDate(project.due)} · ${done}/${projectTasks.length} done`}
        action={
          <div className="flex items-center gap-2">
            <Badge value={project.status} />
            {(isOps || project.ownerId === me) && <button className="btn-ghost" onClick={() => setEditing(true)}><Pencil size={15} /> Edit</button>}
            {canAdd && <button className="btn-primary" onClick={() => openCreate({ projectId: id })}><Plus size={16} /> Create issue</button>}
          </div>
        }
      />
      {project.description && <p className="-mt-3 mb-5 max-w-3xl text-sm text-zinc-400">{project.description}</p>}

      <div className="mb-4 flex gap-1 border-b border-white/10">
        {VIEWS.map(([k, label, Icon]) => (
          <button key={k} onClick={() => setView(k)} className={`flex items-center gap-2 border-b-2 px-4 py-2 text-sm ${view === k ? 'border-brand-500 text-zinc-100' : 'border-transparent text-zinc-500 hover:text-zinc-300'}`}><Icon size={15} />{label}</button>
        ))}
      </div>

      <FilterBar filter={filter} setFilter={setFilter} extra={view === 'timeline' && (
        <select value={groupBy} onChange={(e) => setGroupBy(e.target.value)} className="h-8 rounded-md border border-white/[0.07] bg-zinc-900 px-2 text-[13px] text-zinc-300">
          <option value="epic">Group by epic</option><option value="assignee">Group by assignee</option>
        </select>
      )} />

      {view === 'board' && (
        <Board
          columns={TASK_STATUSES}
          items={filtered.filter((t) => t.type !== 'Epic' && t.type !== 'Subtask')}
          groupBy="status"
          onMove={(taskId, status) => { if (status === 'Done' && tasks.find((x) => x.id === taskId)?.status !== 'Done') celebrate(); update('tasks', taskId, { status }) }}
          onAdd={canAdd ? (status) => openCreate({ projectId: id, status }) : undefined}
          renderCard={(t) => {
            const due = dueLabel(t.due, t.status === 'Done')
            const epic = t.parentId && tasks.find((x) => x.id === t.parentId)
            return (
              <button className="w-full text-left" onClick={() => openIssue(t.id)}>
                <p className="text-sm">{t.title}</p>
                {(epic || t.labels?.length > 0) && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {epic && <span className="rounded bg-violet-500/15 px-1.5 py-0.5 text-[10px] text-violet-300">{epic.title}</span>}
                    {(t.labels || []).map((l) => <span key={l} className="rounded bg-white/5 px-1.5 py-0.5 text-[10px] text-zinc-400">{l}</span>)}
                  </div>
                )}
                <div className="mt-2 flex flex-wrap items-center justify-between gap-y-1">
                  <span className="flex items-center gap-1.5 whitespace-nowrap font-mono text-[11px] text-zinc-500"><TypeIcon type={t.type} size={13} />{issueKey(t)}</span>
                  <span className="flex items-center gap-2">
                    <SubtaskCount tasks={tasks} id={t.id} />
                    <Badge value={t.priority} kind="priority" />
                    <span className={`whitespace-nowrap text-[11px] ${due.tone}`}>{t.due ? due.text : ''}</span>
                    <Avatar name={memberName(t.assigneeId)} size="h-6 w-6" />
                  </span>
                </div>
              </button>
            )
          }}
        />
      )}
      {view === 'list' && <IssueList issues={filtered} />}
      {view === 'timeline' && (
        <Timeline
          groups={issueTimelineGroups(filtered, { by: groupBy, memberName, issueKey, tasks, canAddIssue })}
          onChange={timelineChange(update)}
          onOpen={(item) => openIssue(item.id)}
        />
      )}

      <Modal open={editing} title="Edit project" onClose={() => setEditing(false)}>
        <RecordForm
          fields={projectFields(members)}
          initial={project}
          onSubmit={(data) => { update('projects', id, data); setEditing(false) }}
          onDelete={isOps ? () => { if (window.confirm(`Delete ${project.name} and all its issues?`)) { remove('projects', id); navigate('/projects') } } : undefined}
        />
      </Modal>
    </>
  )
}
