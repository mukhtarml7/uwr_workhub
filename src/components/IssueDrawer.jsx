import { celebrate } from '../data/celebrate'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { X, Trash2, Link2, MessageSquare, History, Plus, Check } from 'lucide-react'
import { useStore } from '../data/store'
import { Avatar } from './ui'
import Attachments from './Attachments'
import { TypeIcon, relTime, useOpenIssue, isSub, subtasksOf } from './issues'
import { ISSUE_TYPES, PRIORITIES, TASK_STATUSES } from '../data/constants'

const field = 'w-full rounded-lg border border-transparent bg-transparent px-2 py-1.5 text-sm text-zinc-200 outline-none hover:border-white/10 focus:border-brand-500 focus:bg-zinc-900'

function Row({ label, children }) {
  return (
    <div className="grid grid-cols-[110px_1fr] items-center gap-2">
      <span className="text-xs text-zinc-500">{label}</span>
      <div>{children}</div>
    </div>
  )
}

// Text that saves when you leave the field.
function Editable({ value, onSave, multiline, className = '', placeholder }) {
  const [v, setV] = useState(value ?? '')
  useEffect(() => { setV(value ?? '') }, [value]) // eslint-disable-line react-hooks/set-state-in-effect
  const commit = () => { if (v !== (value ?? '')) onSave(v) }
  const props = { value: v, placeholder, onChange: (e) => setV(e.target.value), onBlur: commit, className: `${field} ${className}` }
  return multiline
    ? <textarea rows={5} {...props} />
    : <input {...props} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
}

function describe(a, memberName, issues) {
  const name = (id) => (id ? memberName(id) : 'nobody')
  const epic = (id) => issues.find((t) => t.id === id)?.title || 'none'
  switch (a.field) {
    case 'created': return 'created this issue'
    case 'description': return 'updated the description'
    case 'assignee': return <>assigned it to <b>{name(a.newValue)}</b>{a.oldValue ? <> (was {name(a.oldValue)})</> : null}</>
    case 'epic': return <>moved it under <b>{epic(a.newValue)}</b></>
    default: return <>changed {a.field} {a.oldValue ? <>from <b>{a.oldValue}</b> </> : null}to <b>{a.newValue || 'empty'}</b></>
  }
}

export default function IssueDrawer() {
  const [params] = useSearchParams()
  const id = params.get('issue')
  const close = useOpenIssue()
  const { tasks, projects, members, comments, activity, update, remove, add, memberName, issueKey, me, canAddIssue, isOps } = useStore()
  const [tab, setTab] = useState('comments')
  const [draft, setDraft] = useState('')
  const [subDraft, setSubDraft] = useState('')
  const issue = tasks.find((t) => t.id === id)

  useEffect(() => {
    if (!id) return undefined
    const onKey = (e) => { if (e.key === 'Escape' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) close(null) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [id, close])

  if (!id) return null
  if (!issue) {
    return (
      <aside className="fixed inset-y-0 right-0 z-40 w-full max-w-xl border-l border-zinc-700 bg-zinc-900 p-6">
        <button onClick={() => close(null)} className="btn-ghost float-right p-1"><X size={18} /></button>
        <p className="text-sm text-zinc-400">This issue was deleted or you don't have access.</p>
      </aside>
    )
  }

  const set = (patch) => { if (patch.status === 'Done' && issue.status !== 'Done') celebrate(); update('tasks', issue.id, patch) }
  const project = projects.find((p) => p.id === issue.projectId)
  const epics = tasks.filter((t) => t.projectId === issue.projectId && t.type === 'Epic' && t.id !== issue.id)
  const children = tasks.filter((t) => t.parentId === issue.id && !isSub(t))
  const subs = subtasksOf(tasks, issue.id)
  const subsDone = subs.filter((t) => t.status === 'Done').length
  const parent = isSub(issue) ? tasks.find((t) => t.id === issue.parentId) : null
  const parentOptions = tasks.filter((t) => t.projectId === issue.projectId && t.type !== 'Epic' && !isSub(t) && t.id !== issue.id)
  const addSub = async () => {
    const title = subDraft.trim()
    if (!title) return
    setSubDraft('')
    await add('tasks', { projectId: issue.projectId, parentId: issue.id, type: 'Subtask', title, status: 'To do', priority: issue.priority || 'Medium', assigneeId: issue.assigneeId || '', start: '', due: issue.due || '', labels: [], estimate: '', description: '' })
  }
  const doneKids = children.filter((t) => t.status === 'Done').length
  const thread = comments.filter((c) => c.taskId === issue.id).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))
  const history = activity.filter((a) => a.taskId === issue.id).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
  const sel = `${field} cursor-pointer`
  const people = [{ id: '', name: 'Unassigned' }, ...members]

  const postComment = async () => {
    const body = draft.trim()
    if (!body) return
    setDraft('')
    await add('comments', { taskId: issue.id, body })
  }

  return (
    <>
      <div className="anim-fade fixed inset-0 z-30 bg-slate-950/25" onClick={() => close(null)} />
      <aside className="anim-drawer fixed inset-y-0 right-0 z-40 flex w-full max-w-2xl flex-col border-l border-zinc-700/70 bg-zinc-900 shadow-[-24px_0_48px_-16px_rgb(16_24_40/0.18)]">
        <header className="flex items-center justify-between border-b border-white/10 px-5 py-3">
          <div className="flex items-center gap-2 text-sm text-zinc-400">
            <TypeIcon type={issue.type} size={16} />
            <Link to={`/projects/${issue.projectId}`} className="hover:text-zinc-200">{project?.name}</Link>
            <span>/</span>
            {parent && <><button onClick={() => close(parent.id)} className="font-mono hover:text-zinc-200">{issueKey(parent)}</button><span>/</span></>}
            <span className="font-mono text-zinc-200">{issueKey(issue)}</span>
          </div>
          <div className="flex items-center gap-1">
            <button title="Copy link" onClick={() => navigator.clipboard?.writeText(window.location.href)} className="btn-ghost p-2"><Link2 size={16} /></button>
            {(isOps || issue.reporterId === me || project?.ownerId === me) && <button title="Delete issue" onClick={() => { if (window.confirm(`Delete ${issueKey(issue)}? This can't be undone.`)) { remove('tasks', issue.id); close(null) } }} className="btn-ghost p-2 text-rose-400"><Trash2 size={16} /></button>}
            <button onClick={() => close(null)} className="btn-ghost p-2" aria-label="Close"><X size={18} /></button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          <Editable value={issue.title} onSave={(title) => title.trim() && set({ title: title.trim() })} className="!text-xl !font-semibold" />

          <div className="mt-4 grid gap-1.5">
            <Row label="Status"><select value={issue.status} onChange={(e) => set({ status: e.target.value })} className={sel}>{TASK_STATUSES.map((s) => <option key={s}>{s}</option>)}</select></Row>
            <Row label="Type"><select value={issue.type} onChange={(e) => set({ type: e.target.value })} className={sel}>{ISSUE_TYPES.map((s) => <option key={s}>{s}</option>)}</select></Row>
            <Row label="Priority"><select value={issue.priority} onChange={(e) => set({ priority: e.target.value })} className={sel}>{PRIORITIES.map((s) => <option key={s}>{s}</option>)}</select></Row>
            <Row label="Assignee">
              <div className="flex items-center gap-1">
                <select value={issue.assigneeId || ''} onChange={(e) => set({ assigneeId: e.target.value })} className={sel}>{people.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
                {me && issue.assigneeId !== me && <button onClick={() => set({ assigneeId: me })} className="whitespace-nowrap text-xs text-brand-400 hover:underline">Assign to me</button>}
              </div>
            </Row>
            <Row label="Reporter"><span className="flex items-center gap-2 px-2 text-sm text-zinc-300"><Avatar name={memberName(issue.reporterId)} size="h-5 w-5" />{memberName(issue.reporterId)}</span></Row>
            <Row label="Start date"><input type="date" value={issue.start || ''} onChange={(e) => set({ start: e.target.value })} className={field} /></Row>
            <Row label="Due date"><input type="date" value={issue.due || ''} onChange={(e) => set({ due: e.target.value })} className={field} /></Row>
            <Row label="Estimate (h)"><Editable value={String(issue.estimate ?? '')} onSave={(v) => set({ estimate: v === '' ? '' : Number(v) || 0 })} placeholder="e.g. 4" /></Row>
            <Row label="Labels"><Editable value={(issue.labels || []).join(', ')} onSave={(v) => set({ labels: v.split(',').map((x) => x.trim()).filter(Boolean) })} placeholder="logistics, website" /></Row>
            {isSub(issue) && (
              <Row label="Parent">
                <select value={issue.parentId || ''} onChange={(e) => set({ parentId: e.target.value })} className={sel}>
                  {parentOptions.map((t) => <option key={t.id} value={t.id}>{issueKey(t)} · {t.title}</option>)}
                </select>
              </Row>
            )}
            {issue.type !== 'Epic' && !isSub(issue) && (
              <Row label="Epic">
                <select value={issue.parentId || ''} onChange={(e) => set({ parentId: e.target.value })} className={sel}>
                  <option value="">None</option>
                  {epics.map((e) => <option key={e.id} value={e.id}>{issueKey(e)} · {e.title}</option>)}
                </select>
              </Row>
            )}
          </div>

          <h3 className="mb-1 mt-6 text-xs font-semibold uppercase tracking-wider text-zinc-500">Description</h3>
          <Editable multiline value={issue.description} onSave={(description) => set({ description })} placeholder="Add details, steps, links…" />

          {issue.type !== 'Epic' && !isSub(issue) && (
            <div className="mt-6">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Subtasks</h3>
                {subs.length > 0 && <span className="text-xs text-zinc-500">{subsDone}/{subs.length} done</span>}
              </div>
              {subs.length > 0 && <div className="mb-2 h-1 overflow-hidden rounded-full bg-white/[0.06]"><div className="h-full rounded-full bg-emerald-400 transition-[width] duration-500" style={{ width: `${(subsDone / subs.length) * 100}%` }} /></div>}
              <ul className="divide-y divide-white/[0.05] rounded-lg border border-white/[0.08]">
                {subs.map((c) => (
                  <li key={c.id} className="group flex items-center gap-2 px-3 py-2">
                    <button onClick={() => update('tasks', c.id, { status: c.status === 'Done' ? 'To do' : 'Done' })} aria-label="Toggle done"
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${c.status === 'Done' ? 'border-emerald-400 bg-emerald-400 text-snow' : 'border-zinc-600 hover:border-brand-500'}`}>
                      {c.status === 'Done' && <Check size={11} strokeWidth={3} />}
                    </button>
                    <button onClick={() => close(c.id)} className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm">
                      <span className="font-mono text-[11px] text-zinc-500">{issueKey(c)}</span>
                      <span className={`truncate ${c.status === 'Done' ? 'text-zinc-500 line-through' : 'text-zinc-200'}`}>{c.title}</span>
                    </button>
                    <select value={c.assigneeId || ''} onChange={(e) => update('tasks', c.id, { assigneeId: e.target.value })} className="max-w-28 cursor-pointer truncate rounded border border-transparent bg-transparent text-xs text-zinc-500 hover:border-white/10">
                      {people.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                    </select>
                  </li>
                ))}
                {canAddIssue(issue.projectId, issue.id, 'Subtask') && <li className="flex items-center gap-2 px-3 py-1.5">
                  <Plus size={14} className="text-zinc-500" />
                  <input value={subDraft} onChange={(e) => setSubDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') addSub() }}
                    placeholder="Add a subtask and press Enter" className="h-7 flex-1 bg-transparent text-sm outline-none placeholder:text-zinc-500" />
                  {subDraft.trim() && <button onClick={addSub} className="text-xs font-medium text-brand-400">Add</button>}
                </li>}
              </ul>
            </div>
          )}

          {issue.type === 'Epic' && (
            <div className="mt-6">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Issues in this epic</h3>
                <span className="text-xs text-zinc-500">{doneKids}/{children.length} done</span>
              </div>
              <div className="mb-2 h-1.5 overflow-hidden rounded-full bg-white/5"><div className="h-full bg-violet-500" style={{ width: `${children.length ? (doneKids / children.length) * 100 : 0}%` }} /></div>
              <ul className="divide-y divide-white/5 rounded-xl border border-white/10">
                {children.map((c) => (
                  <li key={c.id}>
                    <button onClick={() => close(c.id)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-white/5">
                      <TypeIcon type={c.type} /><span className="font-mono text-xs text-zinc-500">{issueKey(c)}</span>
                      <span className={`flex-1 truncate ${c.status === 'Done' ? 'text-zinc-500 line-through' : ''}`}>{c.title}</span>
                      <Avatar name={memberName(c.assigneeId)} size="h-5 w-5" />
                    </button>
                  </li>
                ))}
                {!children.length && <li className="px-3 py-2 text-sm text-zinc-500">No issues yet. Pick this epic on an issue to add it.</li>}
              </ul>
            </div>
          )}

          <Attachments issue={issue} />

          <div className="mt-6 flex gap-1 border-b border-white/10">
            {[['comments', `Comments (${thread.length})`, MessageSquare], ['history', 'History', History]].map(([k, label, Icon]) => (
              <button key={k} onClick={() => setTab(k)} className={`flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm ${tab === k ? 'border-brand-500 text-zinc-100' : 'border-transparent text-zinc-500 hover:text-zinc-300'}`}><Icon size={14} />{label}</button>
            ))}
          </div>

          {tab === 'comments' ? (
            <div className="mt-4 space-y-4">
              {thread.map((c) => (
                <div key={c.id} className="flex gap-3">
                  <Avatar name={memberName(c.authorId)} />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-zinc-500"><span className="font-medium text-zinc-300">{memberName(c.authorId)}</span> · {relTime(c.createdAt)}
                      {c.authorId === me && <button onClick={() => remove('comments', c.id)} className="ml-2 text-zinc-600 hover:text-rose-400">Delete</button>}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-zinc-200">{c.body}</p>
                  </div>
                </div>
              ))}
              <div className="flex gap-3">
                <Avatar name={memberName(me)} />
                <div className="flex-1">
                  <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={2} placeholder="Add a comment… (Ctrl+Enter to send)"
                    onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) postComment() }} className="input" />
                  <button onClick={postComment} disabled={!draft.trim()} className="btn-primary mt-2 disabled:opacity-40">Comment</button>
                </div>
              </div>
            </div>
          ) : (
            <ul className="mt-4 space-y-3">
              {history.map((a) => (
                <li key={a.id} className="flex items-start gap-3 text-sm">
                  <Avatar name={memberName(a.actorId)} size="h-6 w-6" />
                  <p className="text-zinc-400"><span className="text-zinc-200">{memberName(a.actorId)}</span> {describe(a, memberName, tasks)} <span className="text-xs text-zinc-600">· {relTime(a.createdAt)}</span></p>
                </li>
              ))}
              {!history.length && <li className="text-sm text-zinc-500">No changes recorded yet.</li>}
            </ul>
          )}
        </div>
      </aside>
    </>
  )
}
