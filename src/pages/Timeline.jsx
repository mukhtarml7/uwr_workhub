import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../data/store'
import Timeline from '../components/Timeline'
import { Avatar, PageHeader, Pills } from '../components/ui'
import { useOpenIssue } from '../components/issues'
import { openCreate } from '../components/CreateIssue'
import { issueTimelineGroups } from './ProjectDetail'
import { TEAMS } from '../data/constants'

const TEAM_COLOR = { Operations: '#f59e0b', Technical: '#2f8cff', Sales: '#0a7a4c', Marketing: '#ea5338' }

export default function PortfolioTimeline() {
  const { projects, tasks, update, memberName, issueKey, canAddIssue, mayChangeTask, can, me } = useStore()
  const [open, setOpen] = useState({})
  const [team, setTeam] = useState('All')
  const [hideDone, setHideDone] = useState(true)
  const navigate = useNavigate()
  const openIssue = useOpenIssue()

  const shown = projects
    .filter((p) => (team === 'All' || p.team === team) && (!hideDone || p.status !== 'Completed'))
    .sort((a, b) => (a.start || a.due || '9999').localeCompare(b.start || b.due || '9999'))

  const groups = [{
    id: 'all',
    items: shown.flatMap((p) => {
      const pt = tasks.filter((t) => t.projectId === p.id && t.type !== 'Epic' && t.type !== 'Subtask')
      const row = {
        id: 'p:' + p.id, project: p, locked: !(can('projects') || p.ownerId === me), label: `${p.key} ${p.name}`, start: p.start || '', end: p.due || '',
        color: TEAM_COLOR[p.team] || '#2f8cff', progress: pt.length ? pt.filter((t) => t.status === 'Done').length / pt.length : 0,
        done: p.status === 'Completed', expandable: true, expanded: !!open[p.id], avatar: <Avatar name={memberName(p.ownerId)} size="h-5 w-5" />,
        ...(canAddIssue(p.id, '', 'Task') && { onAdd: () => openCreate({ projectId: p.id }), addLabel: `Add a task to ${p.name}`, addShown: true }),
      }
      if (!open[p.id]) return [row]
      const kids = issueTimelineGroups(tasks.filter((t) => t.projectId === p.id), { by: 'epic', memberName, issueKey, tasks, canAddIssue, mayChangeTask })
        .flatMap((g) => g.items).map((i) => ({ ...i, depth: (i.depth || 0) + 1 }))
      return [row, ...kids]
    }),
  }]

  const onChange = (item, { start, end }) => {
    if (item.project) update('projects', item.project.id, { start, due: end })
    else if (!item.issue.start) update('tasks', item.id, { due: end })
    else update('tasks', item.id, { start, due: end })
  }

  return (
    <>
      <PageHeader title="Timeline" subtitle="Every project on one roadmap. Expand a project to see its epics and issues. Press + to add a task, drag bars to reschedule." phoneSubtitle="Every project on one roadmap. Expand a project to see its epics and issues, and tap one to open it." />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Pills label="Team" value={team} onChange={setTeam} options={['All', ...TEAMS].map((t) => [t, t])} />
        <button aria-pressed={hideDone} onClick={() => setHideDone((h) => !h)} className={`rounded-full px-3 py-1 text-sm ${hideDone ? 'bg-white/[0.08] text-zinc-100 ring-1 ring-inset ring-white/10' : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'}`}>Hide completed</button>
        <button onClick={() => setOpen(Object.fromEntries(shown.map((p) => [p.id, true])))} className="rounded-full px-3 py-1 text-sm text-zinc-400 hover:bg-white/5">Expand all</button>
        <button onClick={() => setOpen({})} className="rounded-full px-3 py-1 text-sm text-zinc-400 hover:bg-white/5">Collapse all</button>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:ml-auto text-zinc-500">
          {TEAMS.map((t) => <span key={t} className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: TEAM_COLOR[t] }} />{t}</span>)}
        </span>
      </div>
      <Timeline
        groups={groups}
        leftWidth={340}
        onChange={onChange}
        onToggle={(item) => setOpen((o) => ({ ...o, [item.project.id]: !o[item.project.id] }))}
        onOpen={(item) => (item.project ? navigate(`/projects/${item.project.id}?view=timeline`) : openIssue(item.id))}
      />
    </>
  )
}
