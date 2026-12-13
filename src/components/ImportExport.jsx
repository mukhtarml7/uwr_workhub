// Google Sheets / CSV integration: import issues from a Google Sheet link or a CSV file,
// and export issues to CSV (opens in Sheets or Excel). Exported files import back cleanly.
import { useMemo, useState } from 'react'
import { Download, Upload, Sheet, FileUp, Loader2 } from 'lucide-react'
import { Modal } from './ui'
import { useStore } from '../data/store'
import { supabase } from '../data/supabase'
import { parseCsv, parseDate, downloadCsv } from '../data/csv'
import { ISSUE_TYPES, PRIORITIES, TASK_STATUSES } from '../data/constants'

const FIELDS = [
  { key: 'title', label: 'Title', match: ['title', 'summary', 'task', 'issue', 'name'] },
  { key: 'type', label: 'Type', match: ['type', 'issue type'] },
  { key: 'status', label: 'Status', match: ['status', 'state', 'stage'] },
  { key: 'priority', label: 'Priority', match: ['priority'] },
  { key: 'assignee', label: 'Assignee', match: ['assignee', 'assigned to', 'owner', 'responsible', 'person'] },
  { key: 'start', label: 'Start date', match: ['start', 'start date', 'begin'] },
  { key: 'due', label: 'Due date', match: ['due', 'due date', 'deadline', 'end', 'end date'] },
  { key: 'estimate', label: 'Estimate (hours)', match: ['estimate', 'hours', 'estimate (h)'] },
  { key: 'labels', label: 'Labels', match: ['labels', 'tags', 'label'] },
  { key: 'description', label: 'Description', match: ['description', 'details', 'notes', 'comment'] },
  { key: 'parent', label: 'Parent / epic (key or title)', match: ['parent', 'epic', 'parent key', 'epic / parent'] },
  { key: 'project', label: 'Project (key or name)', match: ['project', 'project key'] },
]
const norm = (s) => String(s ?? '').trim().toLowerCase()
const pick = (list, v, fallback) => list.find((x) => norm(x) === norm(v)) ?? fallback
const STATUS_ALIASES = { todo: 'To do', open: 'To do', 'not started': 'To do', backlog: 'To do', doing: 'In progress', 'in-progress': 'In progress', started: 'In progress', ongoing: 'In progress', 'in review': 'Review', testing: 'Review', complete: 'Done', completed: 'Done', closed: 'Done', finished: 'Done', yes: 'Done' }

export function ExportButton({ issues }) {
  const { projects, issueKey, memberName, tasks } = useStore()
  const run = () => {
    const proj = (id) => projects.find((p) => p.id === id)
    const rows = [['Key', 'Title', 'Type', 'Status', 'Priority', 'Assignee', 'Reporter', 'Project', 'Parent', 'Start', 'Due', 'Estimate', 'Labels', 'Description', 'Created']]
    issues.forEach((t) => {
      const parent = tasks.find((x) => x.id === t.parentId)
      rows.push([issueKey(t), t.title, t.type, t.status, t.priority, t.assigneeId ? memberName(t.assigneeId) : '', t.reporterId ? memberName(t.reporterId) : '',
        proj(t.projectId)?.name ?? '', parent ? issueKey(parent) : '', t.start, t.due, t.estimate, (t.labels || []).join('; '), t.description, String(t.createdAt || '').slice(0, 10)])
    })
    downloadCsv(`workhub-issues-${new Date().toISOString().slice(0, 10)}.csv`, rows)
  }
  return <button className="btn-ghost h-9 border border-white/10 px-3 text-sm" onClick={run} title="Download as CSV for Google Sheets or Excel"><Download size={15} /> Export</button>
}

export function ImportButton() {
  const { projects, members, tasks, add, update, issueKey, live } = useStore()
  const [open, setOpen] = useState(false)
  const [source, setSource] = useState('sheet')
  const [link, setLink] = useState('')
  const [rows, setRows] = useState(null)
  const [map, setMap] = useState({})
  const [projectId, setProjectId] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  const reset = () => { setRows(null); setMap({}); setMsg(''); setErr(''); setLink('') }
  const close = () => { setOpen(false); reset() }

  const load = (text) => {
    const r = parseCsv(text)
    if (r.length < 2) { setErr('That sheet has no rows under the header.'); return }
    const headers = r[0].map(norm)
    const m = {}
    FIELDS.forEach((f) => { const i = headers.findIndex((h) => f.match.includes(h)); if (i >= 0) m[f.key] = i })
    if (m.title == null) m.title = 0
    setMap(m); setRows(r); setErr('')
    if (!projectId && projects[0]) setProjectId(projects[0].id)
  }

  const fromSheet = async () => {
    setErr(''); setBusy(true)
    const { data, error } = await supabase.functions.invoke('wh-sheet', { body: { url: link.trim() } })
    setBusy(false)
    if (error) {
      let text = error.message
      try { text = (await error.context.json()).error || text } catch { /* keep message */ }
      setErr(text); return
    }
    load(data.csv)
  }
  const fromFile = async (file) => { if (file) load(await file.text()) }

  const body = rows ? rows.slice(1) : []
  const cell = (r, k) => (map[k] == null ? '' : String(r[map[k]] ?? '').trim())
  const valid = body.filter((r) => cell(r, 'title'))

  const findProject = (v) => projects.find((p) => norm(p.key) === norm(v) || norm(p.name) === norm(v))
  const findMember = (v) => members.find((m) => norm(m.name) === norm(v) || norm(m.email) === norm(v) || norm(m.name.split(' ')[0]) === norm(v))
  const unknownPeople = useMemo(() => [...new Set(valid.map((r) => cell(r, 'assignee')).filter((v) => v && !findMember(v)))], [rows, map, members]) // eslint-disable-line react-hooks/exhaustive-deps

  const run = async () => {
    setBusy(true); setErr('')
    const created = []
    for (const r of valid) {
      const pid = findProject(cell(r, 'project'))?.id || projectId
      if (!pid) continue
      const rawStatus = norm(cell(r, 'status'))
      const status = pick(TASK_STATUSES, rawStatus, STATUS_ALIASES[rawStatus] || 'To do')
      const type = pick(ISSUE_TYPES, cell(r, 'type'), 'Task')
      const est = parseFloat(cell(r, 'estimate'))
      const rec = await add('tasks', {
        projectId: pid, title: cell(r, 'title').slice(0, 300), type: type === 'Subtask' && !cell(r, 'parent') ? 'Task' : type, status,
        priority: pick(PRIORITIES, cell(r, 'priority'), 'Medium'), assigneeId: findMember(cell(r, 'assignee'))?.id || '',
        start: parseDate(cell(r, 'start')), due: parseDate(cell(r, 'due')), estimate: Number.isFinite(est) ? est : '',
        labels: cell(r, 'labels').split(/[;,]/).map((s) => s.trim()).filter(Boolean), description: cell(r, 'description'), parentId: '',
      })
      if (rec) created.push({ rec, parent: cell(r, 'parent') })
    }
    // Second pass: link parents and epics by key (GRN-4) or by title, including issues just imported.
    let linked = 0
    for (const { rec, parent } of created) {
      if (!parent) continue
      const target = created.find((c) => norm(c.rec.title) === norm(parent))?.rec
        || tasks.find((t) => norm(issueKey(t)) === norm(parent) || norm(t.title) === norm(parent))
      if (target && target.id !== rec.id) { await update('tasks', rec.id, { parentId: target.id }); linked++ }
    }
    setBusy(false)
    setRows(null)
    setMsg(`Imported ${created.length} issue${created.length === 1 ? '' : 's'}${linked ? `, ${linked} linked to a parent or epic` : ''}.`)
  }

  return (
    <>
      <button className="btn-ghost h-9 border border-white/10 px-3 text-sm" onClick={() => setOpen(true)}><Upload size={15} /> Import</button>
      <Modal open={open} title="Import issues" onClose={close}>
        {msg ? (
          <div className="space-y-4">
            <p className="text-sm text-emerald-400">{msg}</p>
            <div className="flex justify-end gap-2"><button className="btn-ghost" onClick={reset}>Import more</button><button className="btn-primary" onClick={close}>Done</button></div>
          </div>
        ) : !rows ? (
          <div className="space-y-4">
            <div className="flex gap-1 rounded-lg bg-white/[0.04] p-1 text-sm">
              {[['sheet', 'Google Sheet', Sheet], ['file', 'CSV file', FileUp]].map(([k, label, Icon]) => (
                <button key={k} onClick={() => setSource(k)} className={`flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 ${source === k ? 'bg-zinc-900 font-medium text-zinc-100 shadow-sm' : 'text-zinc-500'}`}><Icon size={14} />{label}</button>
              ))}
            </div>
            {source === 'sheet' ? (
              live ? (
                <div>
                  <label className="label">Google Sheets link</label>
                  <div className="flex gap-2">
                    <input value={link} onChange={(e) => setLink(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && fromSheet()} placeholder="https://docs.google.com/spreadsheets/d/…" className="input flex-1" />
                    <button className="btn-primary" disabled={busy || !link.trim()} onClick={fromSheet}>{busy ? <Loader2 size={15} className="animate-spin" /> : 'Load'}</button>
                  </div>
                  <p className="mt-2 text-xs text-zinc-500">In Sheets, set Share to "Anyone with the link: Viewer". The first row must be column names, such as Title, Assignee, Status, Due. The tab in the link is the one imported.</p>
                </div>
              ) : <p className="text-sm text-zinc-400">Google Sheet import works on the live site. Use a CSV file here.</p>
            ) : (
              <div>
                <label className="label">CSV file</label>
                <input type="file" accept=".csv,text/csv" onChange={(e) => fromFile(e.target.files[0])} className="input py-1.5" />
                <p className="mt-2 text-xs text-zinc-500">In Google Sheets: File → Download → CSV. In Excel: Save as → CSV.</p>
              </div>
            )}
            {err && <p className="text-sm text-rose-400">{err}</p>}
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <label className="label">Add to project</label>
              <select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="input">
                {projects.map((p) => <option key={p.id} value={p.id}>{p.key} · {p.name}</option>)}
              </select>
              {map.project != null && <p className="mt-1 text-xs text-zinc-500">Rows with a Project column that matches a project key or name go to that project instead.</p>}
            </div>
            <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
              {FIELDS.map((f) => (
                <div key={f.key} className="grid grid-cols-[150px_1fr] items-center gap-2">
                  <span className="text-xs text-zinc-400">{f.label}{f.key === 'title' && ' *'}</span>
                  <select value={map[f.key] ?? ''} onChange={(e) => setMap((m) => ({ ...m, [f.key]: e.target.value === '' ? undefined : Number(e.target.value) }))} className="input h-8 py-0 text-xs">
                    <option value="">Don't import</option>
                    {rows[0].map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}
                  </select>
                </div>
              ))}
            </div>
            <div className="rounded-lg bg-white/[0.03] p-3 text-xs text-zinc-400">
              <p><b className="text-zinc-200">{valid.length}</b> issues ready{body.length - valid.length > 0 && `, ${body.length - valid.length} rows skipped (no title)`}. First: <span className="text-zinc-200">{valid[0] ? cell(valid[0], 'title') : '—'}</span></p>
              {unknownPeople.length > 0 && <p className="mt-1 text-amber-400">Not on the team, left unassigned: {unknownPeople.slice(0, 5).join(', ')}{unknownPeople.length > 5 && '…'}</p>}
            </div>
            {err && <p className="text-sm text-rose-400">{err}</p>}
            <div className="flex justify-end gap-2">
              <button className="btn-ghost" onClick={reset}>Back</button>
              <button className="btn-primary" disabled={busy || !valid.length || !projectId} onClick={run}>{busy ? <><Loader2 size={15} className="animate-spin" /> Importing…</> : `Import ${valid.length} issues`}</button>
            </div>
          </div>
        )}
      </Modal>
    </>
  )
}
