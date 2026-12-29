import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Bug, BookOpen, CheckSquare, Zap, Search, ArrowUpDown, User, CornerDownRight, ListTree } from 'lucide-react'
import { useStore } from '../data/store'
import { Avatar, Badge } from './ui'
import { ISSUE_TYPES, PRIORITIES, TASK_STATUSES, TYPE_STYLE } from '../data/constants'
import { dueLabel, fmtDate } from '../data/dates'

const TYPE_ICON = { Task: CheckSquare, Bug, Story: BookOpen, Epic: Zap, Subtask: CornerDownRight }

export function TypeIcon({ type = 'Task', size = 14 }) {
  const Icon = TYPE_ICON[type] ?? CheckSquare
  return <Icon size={size} style={{ color: TYPE_STYLE[type]?.color }} aria-label={type} className="shrink-0" />
}

export const relTime = (iso) => {
  if (!iso) return ''
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d ago`
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

// Open an issue in the side panel from anywhere: ?issue=<id>
export function useOpenIssue() {
  const [params, setParams] = useSearchParams()
  return (id) => {
    const next = new URLSearchParams(params)
    if (id) next.set('issue', id); else next.delete('issue')
    setParams(next)
  }
}

// eslint-disable-next-line react-refresh/only-export-components
export const isSub = (t) => t?.type === 'Subtask'
// eslint-disable-next-line react-refresh/only-export-components
export const subtasksOf = (tasks, id) => tasks.filter((t) => t.parentId === id && t.type === 'Subtask')

export function SubtaskCount({ tasks, id }) {
  const subs = subtasksOf(tasks, id)
  if (!subs.length) return null
  const done = subs.filter((t) => t.status === 'Done').length
  return <span className={`inline-flex items-center gap-1 text-[11px] ${done === subs.length ? 'text-emerald-300' : 'text-zinc-500'}`} title="Subtasks done"><ListTree size={12} />{done}/{subs.length}</span>
}

const PRIORITY_RANK = { Urgent: 0, High: 1, Medium: 2, Low: 3 }
const STATUS_RANK = Object.fromEntries(TASK_STATUSES.map((s, i) => [s, i]))

export function useIssueFilter(issues, { withProject = false } = {}) {
  const { me, issueKey } = useStore()
  const who = useSearchParams()[0].get('who')
  const [f, setF] = useState({ q: '', assignees: who ? [who] : [], type: '', priority: '', status: '', mine: false, hideDone: false, projectId: '' })
  const filtered = useMemo(() => {
    const q = f.q.trim().toLowerCase()
    return issues.filter((t) =>
      (!q || t.title.toLowerCase().includes(q) || issueKey(t).toLowerCase().includes(q) || (t.labels || []).some((l) => l.toLowerCase().includes(q))) &&
      (!f.assignees.length || f.assignees.includes(t.assigneeId || 'none')) &&
      (!f.type || t.type === f.type) &&
      (!f.priority || t.priority === f.priority) &&
      (!f.status || t.status === f.status) &&
      (!f.mine || t.assigneeId === me) &&
      (!f.hideDone || t.status !== 'Done') &&
      (!withProject || !f.projectId || t.projectId === f.projectId))
  }, [issues, f, me, issueKey, withProject])
  return { filter: f, setFilter: setF, filtered }
}

export function FilterBar({ filter, setFilter, showProject = false, extra }) {
  const { members, projects } = useStore()
  const set = (k, v) => setFilter((p) => ({ ...p, [k]: v }))
  const toggleA = (id) => set('assignees', filter.assignees.includes(id) ? filter.assignees.filter((x) => x !== id) : [...filter.assignees, id])
  const sel = 'select h-8 cursor-pointer rounded-md border border-field bg-zinc-900 pl-2.5 text-[13px] text-zinc-300 outline-none transition hover:border-white/15 focus:border-brand-500 max-sm:h-10 max-sm:max-w-full max-sm:grow'
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <label className="relative max-sm:w-full">
        <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-500" />
        <input aria-label="Search issues" value={filter.q} onChange={(e) => set('q', e.target.value)} placeholder="Search issues" className="h-8 w-44 rounded-md max-sm:h-10 max-sm:w-full border border-field bg-zinc-900 pl-8 pr-2 text-[13px] outline-none transition placeholder:text-zinc-500 hover:border-white/15 focus:border-brand-500" />
      </label>
      <div role="group" aria-label="Assignee" className="flex flex-wrap gap-1">
        {members.map((m) => (
          <button key={m.id} onClick={() => toggleA(m.id)} title={m.name} aria-pressed={filter.assignees.includes(m.id)}
            className={`rounded-full ring-2 transition ${filter.assignees.includes(m.id) ? 'z-10 ring-brand-400' : 'ring-transparent hover:ring-zinc-600'}`}>
            <Avatar name={m.name} size="h-7 w-7" />
          </button>
        ))}
        <button onClick={() => toggleA('none')} title="Unassigned" aria-label="Unassigned" aria-pressed={filter.assignees.includes('none')}
          className={`flex h-7 w-7 items-center justify-center rounded-full bg-zinc-800 ring-2 ${filter.assignees.includes('none') ? 'z-10 ring-brand-400' : 'ring-transparent hover:ring-zinc-600'}`}><User size={13} /></button>
      </div>
      {showProject && (
        <select aria-label="Project" value={filter.projectId} onChange={(e) => set('projectId', e.target.value)} className={`${sel} max-w-52 max-sm:max-w-full max-sm:basis-full`}>
          <option value="">All projects</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.key} {p.name}</option>)}
        </select>
      )}
      <select aria-label="Type" value={filter.type} onChange={(e) => set('type', e.target.value)} className={sel}><option value="">Any type</option>{ISSUE_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
      <select aria-label="Status" value={filter.status} onChange={(e) => set('status', e.target.value)} className={sel}><option value="">Any status</option>{TASK_STATUSES.map((t) => <option key={t}>{t}</option>)}</select>
      <select aria-label="Priority" value={filter.priority} onChange={(e) => set('priority', e.target.value)} className={sel}><option value="">Any priority</option>{PRIORITIES.map((t) => <option key={t}>{t}</option>)}</select>
      <button onClick={() => set('mine', !filter.mine)} className={`h-8 rounded-md px-3 text-[13px] transition ${filter.mine ? 'bg-white/[0.08] text-zinc-100 ring-1 ring-inset ring-white/10' : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'}`}>Only my issues</button>
      <button onClick={() => set('hideDone', !filter.hideDone)} className={`h-8 rounded-md px-3 text-[13px] transition ${filter.hideDone ? 'bg-white/[0.08] text-zinc-100 ring-1 ring-inset ring-white/10' : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'}`}>Hide done</button>
      {extra}
    </div>
  )
}

const COLS = [
  { key: 'key', label: 'Key', get: (t, s) => [s.projects.find((p) => p.id === t.projectId)?.key, t.number] },
  { key: 'title', label: 'Summary', get: (t) => t.title.toLowerCase() },
  { key: 'status', label: 'Status', get: (t) => STATUS_RANK[t.status] },
  { key: 'priority', label: 'Priority', get: (t) => PRIORITY_RANK[t.priority] },
  { key: 'assignee', label: 'Assignee', get: (t, s) => s.memberName(t.assigneeId) },
  { key: 'start', label: 'Start', get: (t) => t.start || '9999' },
  { key: 'due', label: 'Due', get: (t) => t.due || '9999' },
]

export function IssueList({ issues, showProject = false }) {
  const store = useStore()
  const { issueKey, memberName, projects } = store
  const open = useOpenIssue()
  const [sort, setSort] = useState({ key: 'due', dir: 1 })
  const rows = useMemo(() => {
    const col = COLS.find((c) => c.key === sort.key)
    const sorted = [...issues].sort((a, b) => {
      const x = col.get(a, store), y = col.get(b, store)
      const cmp = Array.isArray(x) ? String(x[0]).localeCompare(String(y[0])) || x[1] - y[1] : x < y ? -1 : x > y ? 1 : 0
      return cmp * sort.dir
    })
    // Subtasks sit right under their parent when the parent is in the list.
    const ids = new Set(sorted.map((t) => t.id))
    const out = []
    sorted.filter((t) => !isSub(t) || !ids.has(t.parentId)).forEach((t) => {
      out.push({ t, depth: 0 })
      if (!isSub(t)) sorted.filter((s) => isSub(s) && s.parentId === t.id).forEach((s) => out.push({ t: s, depth: 1 }))
    })
    return out
  }, [issues, sort, store])
  if (!issues.length) return <div className="rounded-lg border border-dashed border-white/10 p-8 text-center text-sm text-zinc-500">No issues match.</div>
  return (
    <div className="panel overflow-x-auto">
      <table className="w-full text-sm max-sm:block">
        <thead className="max-sm:hidden">
          <tr className="border-b border-white/10 text-left text-xs text-zinc-500">
            {COLS.map((c) => (
              <th key={c.key} className="px-3 py-2.5 font-medium">
                <button onClick={() => setSort((s) => ({ key: c.key, dir: s.key === c.key ? -s.dir : 1 }))} className="inline-flex items-center gap-1 hover:text-zinc-300">
                  {c.label}{sort.key === c.key && <ArrowUpDown size={11} />}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="max-sm:block">
          {rows.map(({ t, depth }) => {
            const due = dueLabel(t.due, t.status === 'Done')
            return (
              <tr key={t.id} onClick={() => open(t.id)} className="cursor-pointer border-b border-white/[0.04] transition-colors hover:bg-white/[0.025] max-sm:flex max-sm:flex-wrap max-sm:items-center max-sm:gap-x-2.5 max-sm:gap-y-2 max-sm:border-zinc-700/70 max-sm:px-4 max-sm:py-3.5 max-sm:last:border-0">
                <td className="whitespace-nowrap px-3 py-2 max-sm:p-0"><span className="flex items-center gap-2 font-mono text-xs text-zinc-400" style={{ paddingLeft: depth * 16 }}><TypeIcon type={t.type} />{issueKey(t)}</span></td>
                <td className="px-3 py-2 max-sm:order-2 max-sm:w-full max-sm:p-0 max-sm:text-[15px]">
                  <button type="button" className={`text-left hover:underline ${t.status === 'Done' ? 'text-zinc-500 line-through' : ''}`}>{t.title}</button>
                  <span className="ml-2"><SubtaskCount tasks={store.tasks} id={t.id} /></span>
                  {showProject && <span className="ml-2 text-xs text-zinc-500">{projects.find((p) => p.id === t.projectId)?.name}</span>}
                  {(t.labels || []).map((l) => <span key={l} className="ml-1.5 rounded bg-white/5 px-1.5 py-0.5 text-[10px] text-zinc-400">{l}</span>)}
                </td>
                <td className="px-3 py-2 max-sm:order-3 max-sm:p-0"><Badge value={t.status} /></td>
                <td className="px-3 py-2 max-sm:order-3 max-sm:p-0"><Badge value={t.priority} kind="priority" /></td>
                <td className="px-3 py-2 max-sm:order-3 max-sm:ml-auto max-sm:p-0"><span className="flex items-center gap-2 whitespace-nowrap"><Avatar name={memberName(t.assigneeId)} size="h-6 w-6" />{memberName(t.assigneeId)}</span></td>
                <td className="whitespace-nowrap px-3 py-2 text-zinc-400 max-sm:hidden">{fmtDate(t.start)}</td>
                <td className={`whitespace-nowrap px-3 py-2 max-sm:order-1 max-sm:ml-auto max-sm:p-0 max-sm:text-xs ${due.tone}`}>{due.text}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
