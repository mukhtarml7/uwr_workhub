import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { X, Trash2, Link2, MessageSquare, History } from 'lucide-react'
import { useStore } from '../data/store'
import { Avatar } from './ui'
import { TypeIcon, relTime, useOpenIssue } from './issues'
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
    case 'epic': return <>moved it to epic <b>{epic(a.newValue)}</b></>
    default: return <>changed {a.field} {a.oldValue ? <>from <b>{a.oldValue}</b> </> : null}to <b>{a.newValue || 'empty'}</b></>
  }
}

export default function IssueDrawer() {
  const [params] = useSearchParams()
  const id = params.get('issue')
  const close = useOpenIssue()
  const { tasks, projects, members, comments, activity, update, remove, add, memberName, issueKey, me } = useStore()
  const [tab, setTab] = useState('comments')
  const [draft, setDraft] = useState('')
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
      <aside className="fixed inset-y-0 right-0 z-40 w-full max-w-xl border-l border-white/10 bg-zinc-950 p-6">
        <button onClick={() => close(null)} className="btn-ghost float-right p-1"><X size={18} /></button>
        <p className="text-sm text-zinc-400">This issue was deleted or you don't have access.</p>
      </aside>
    )
  }

  const set = (patch) => update('tasks', issue.id, patch)
  const project = projects.find((p) => p.id === issue.projectId)
  const epics = tasks.filter((t) => t.projectId === issue.projectId && t.type === 'Epic' && t.id !== issue.id)
  const children = tasks.filter((t) => t.parentId === issue.id)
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
      <div className="anim-fade fixed inset-0 z-30 bg-black/50 backdrop-blur-[1px]" onClick={() => close(null)} />
      <aside className="anim-drawer fixed inset-y-0 right-0 z-40 flex w-full max-w-2xl flex-col border-l border-white/[0.07] bg-zinc-950 shadow-[-24px_0_48px_-12px_rgb(0_0_0/0.6)]">
        <header className="flex items-center justify-between border-b border-white/10 px-5 py-3">
          <div className="flex items-center gap-2 text-sm text-zinc-400">
            <TypeIcon type={issue.type} size={16} />
            <Link to={`/projects/${issue.projectId}`} className="hover:text-zinc-200">{project?.name}</Link>
            <span>/</span>
            <span className="font-mono text-zinc-200">{issueKey(issue)}</span>
          </div>
          <div className="flex items-center gap-1">
            <button title="Copy link" onClick={() => navigator.clipboard?.writeText(window.location.href)} className="btn-ghost p-2"><Link2 size={16} /></button>
            <button title="Delete issue" onClick={() => { if (window.confirm(`Delete ${issueKey(issue)}? This can't be undone.`)) { remove('tasks', issue.id); close(null) } }} className="btn-ghost p-2 text-rose-400"><Trash2 size={16} /></button>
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
            {issue.type !== 'Epic' && (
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
