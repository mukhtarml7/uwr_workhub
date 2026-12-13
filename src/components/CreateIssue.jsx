import { useEffect, useState } from 'react'
import { useStore } from '../data/store'
import { Modal } from './ui'
import { useOpenIssue } from './issues'
import { ISSUE_TYPES, PRIORITIES, TASK_STATUSES } from '../data/constants'

// Open from anywhere: openCreate({ projectId, status, parentId })
// eslint-disable-next-line react-refresh/only-export-components
export const openCreate = (detail = {}) => window.dispatchEvent(new CustomEvent('wh:create', { detail }))

export default function CreateIssue() {
  const { projects, members, tasks, add, issueKey, me, canAddIssue, memberName } = useStore()
  const openIssue = useOpenIssue()
  const [form, setForm] = useState(null)
  const [more, setMore] = useState(false)

  useEffect(() => {
    const onOpen = (e) => setForm({
      projectId: e.detail.projectId || projects[0]?.id || '', type: e.detail.type || 'Task', title: '', status: e.detail.status || 'To do',
      priority: 'Medium', assigneeId: e.detail.assigneeId ?? '', start: '', due: '', parentId: e.detail.parentId || '', description: '',
    })
    window.addEventListener('wh:create', onOpen)
    return () => window.removeEventListener('wh:create', onOpen)
  }, [projects])

  useEffect(() => {
    const onKey = (e) => {
      const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)
      if (!typing && e.key === 'c' && !e.metaKey && !e.ctrlKey && window.location.pathname !== '/mission') { e.preventDefault(); openCreate() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  if (!form) return null
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value, ...(k === 'projectId' || (k === 'type' && (e.target.value === 'Subtask') !== (f.type === 'Subtask')) ? { parentId: '' } : {}) }))
  const epics = tasks.filter((t) => t.projectId === form.projectId && t.type === 'Epic')
  const allParents = tasks.filter((t) => t.projectId === form.projectId && t.type !== 'Epic' && t.type !== 'Subtask')
  const parents = allParents.filter((t) => canAddIssue(form.projectId, t.id, 'Subtask'))
  const leadOnly = !canAddIssue(form.projectId, form.parentId, form.type) && !(form.type === 'Subtask' && parents.length)
  const project = projects.find((p) => p.id === form.projectId)
  const submit = async (e) => {
    e.preventDefault()
    if (!form.title.trim() || !form.projectId || (form.type === 'Subtask' && !form.parentId) || !canAddIssue(form.projectId, form.parentId, form.type)) return
    const rec = await add('tasks', { ...form, title: form.title.trim(), labels: [], estimate: '', reporterId: me || '' })
    if (!rec) return
    if (more) setForm((f) => ({ ...f, title: '', description: '' }))
    else { setForm(null); openIssue(rec.id) }
  }

  return (
    <Modal open title="Create issue" onClose={() => setForm(null)}>
      {!projects.length ? <p className="text-sm text-zinc-400">Create a project first.</p> : (
        <form onSubmit={submit} className="grid grid-cols-2 gap-3">
          <div className="col-span-2 sm:col-span-1"><label className="label">Project</label><select value={form.projectId} onChange={set('projectId')} className="input">{projects.map((p) => <option key={p.id} value={p.id}>{p.key} · {p.name}</option>)}</select></div>
          <div className="col-span-2 sm:col-span-1"><label className="label">Type</label><select value={form.type} onChange={set('type')} className="input">{ISSUE_TYPES.map((t) => <option key={t}>{t}</option>)}</select></div>
          <div className="col-span-2"><label className="label">Summary</label><input autoFocus required value={form.title} onChange={set('title')} className="input" placeholder="What needs to be done?" /></div>
          <div className="col-span-2"><label className="label">Description</label><textarea rows={3} value={form.description} onChange={set('description')} className="input" /></div>
          <div><label className="label">Assignee</label><select value={form.assigneeId} onChange={set('assigneeId')} className="input"><option value="">Unassigned</option>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></div>
          <div><label className="label">Priority</label><select value={form.priority} onChange={set('priority')} className="input">{PRIORITIES.map((p) => <option key={p}>{p}</option>)}</select></div>
          <div><label className="label">Status</label><select value={form.status} onChange={set('status')} className="input">{TASK_STATUSES.map((p) => <option key={p}>{p}</option>)}</select></div>
          {form.type === 'Subtask' ? (
            <div><label className="label">Parent issue</label><select required value={form.parentId} onChange={set('parentId')} className="input"><option value="">Choose…</option>{parents.map((t) => <option key={t.id} value={t.id}>{issueKey(t)} · {t.title}</option>)}</select></div>
          ) : (
            <div><label className="label">Epic</label><select value={form.parentId} onChange={set('parentId')} disabled={form.type === 'Epic'} className="input"><option value="">None</option>{epics.map((t) => <option key={t.id} value={t.id}>{issueKey(t)} · {t.title}</option>)}</select></div>
          )}
          <div><label className="label">Start date</label><input type="date" value={form.start} onChange={set('start')} className="input" /></div>
          <div><label className="label">Due date</label><input type="date" value={form.due} onChange={set('due')} className="input" /></div>
          {leadOnly && <p className="col-span-2 rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-400">Only {memberName(project?.ownerId)}, the project lead, and ops admins add issues to {project?.name}. You can add subtasks to issues assigned to you, and comment on or update any issue.</p>}
          <div className="col-span-2 mt-2 flex items-center justify-between">
            <label className="flex items-center gap-2 text-sm text-zinc-400"><input type="checkbox" checked={more} onChange={(e) => setMore(e.target.checked)} /> Create another</label>
            <button className="btn-primary" disabled={leadOnly}>Create</button>
          </div>
        </form>
      )}
    </Modal>
  )
}
