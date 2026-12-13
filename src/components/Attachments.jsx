// Files and links on an issue: Google Drive / Docs / any web link, or an uploaded file
// (stored privately in the Supabase bucket wh-files, opened with a short-lived link).
import { useRef, useState } from 'react'
import { Paperclip, Link2, Upload, FileText, Trash2, Loader2 } from 'lucide-react'
import { useStore } from '../data/store'
import { supabase } from '../data/supabase'
import { relTime } from './issues'

const BUCKET = 'wh-files'
const MAX = 50 * 1024 * 1024

const DriveIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
    <path fill="#0f9d58" d="M8.2 3h7.6l6.2 10.8h-7.6z" />
    <path fill="#ffcd40" d="M2 13.8 5.8 20.4 12 9.6 8.2 3z" />
    <path fill="#4285f4" d="M5.8 20.4h12.4l3.8-6.6H9.6z" />
  </svg>
)

export const linkKind = (url = '') => {
  if (/docs\.google\.com\/spreadsheets/.test(url)) return 'Google Sheet'
  if (/docs\.google\.com\/document/.test(url)) return 'Google Doc'
  if (/docs\.google\.com\/presentation/.test(url)) return 'Google Slides'
  if (/drive\.google\.com/.test(url)) return 'Google Drive'
  return ''
}

const size = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : n > 1024 ? `${Math.round(n / 1024)} KB` : `${n} B`)
const nameFromUrl = (url) => {
  const kind = linkKind(url)
  if (kind) return kind
  try { const u = new URL(url); return (u.hostname + u.pathname).replace(/\/$/, '').slice(0, 80) } catch { return url }
}

export default function Attachments({ issue }) {
  const { attachments = [], add, remove, me, memberName, live } = useStore()
  const list = attachments.filter((a) => a.taskId === issue.id)
  const [adding, setAdding] = useState(false)
  const [url, setUrl] = useState('')
  const [label, setLabel] = useState('')
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const fileRef = useRef(null)

  const addLink = async () => {
    const u = url.trim()
    if (!/^https?:\/\//i.test(u)) { setErr('Paste a full link starting with https://'); return }
    setErr('')
    await add('attachments', { taskId: issue.id, kind: 'link', url: u, name: label.trim() || nameFromUrl(u) })
    setUrl(''); setLabel(''); setAdding(false)
  }

  const upload = async (files) => {
    setErr('')
    for (const f of files) {
      if (f.size > MAX) { setErr(`${f.name} is over 50 MB. Put it in Google Drive and attach the link instead.`); continue }
      setBusy(f.name)
      const path = `${issue.id}/${crypto.randomUUID()}-${f.name.replace(/[^\w.\- ]+/g, '_')}`
      const { error } = await supabase.storage.from(BUCKET).upload(path, f, { contentType: f.type || 'application/octet-stream' })
      if (error) { setErr(error.message); continue }
      await add('attachments', { taskId: issue.id, kind: 'file', name: f.name, path, size: f.size, mime: f.type })
    }
    setBusy('')
    if (fileRef.current) fileRef.current.value = ''
  }

  const open = async (a) => {
    if (a.kind === 'link') { window.open(a.url, '_blank', 'noopener'); return }
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(a.path, 600)
    if (error) { setErr(error.message); return }
    window.open(data.signedUrl, '_blank', 'noopener')
  }

  const drop = async (a) => {
    if (a.kind === 'file' && live) await supabase.storage.from(BUCKET).remove([a.path])
    remove('attachments', a.id)
  }

  return (
    <div className="mt-6">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-500"><Paperclip size={12} /> Attachments{list.length > 0 && ` (${list.length})`}</h3>
        <div className="flex gap-1">
          <button onClick={() => setAdding((v) => !v)} className="btn-ghost h-7 px-2 text-xs"><Link2 size={13} /> Add link</button>
          {live && <button onClick={() => fileRef.current?.click()} disabled={!!busy} className="btn-ghost h-7 px-2 text-xs">{busy ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />} Upload</button>}
          <input ref={fileRef} type="file" multiple hidden onChange={(e) => upload([...e.target.files])} />
        </div>
      </div>
      {adding && (
        <div className="mb-2 space-y-2 rounded-lg border border-white/[0.08] p-3">
          <input autoFocus value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addLink()} placeholder="Paste a Google Drive, Docs, Sheets or any link" className="input h-8" />
          <div className="flex gap-2">
            <input value={label} onChange={(e) => setLabel(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addLink()} placeholder="Name (optional)" className="input h-8 flex-1" />
            <button onClick={addLink} className="btn-primary h-8 px-3 text-xs">Attach</button>
          </div>
        </div>
      )}
      {err && <p className="mb-2 text-xs text-rose-400">{err}</p>}
      {list.length > 0 ? (
        <ul className="divide-y divide-white/[0.05] rounded-lg border border-white/[0.08]">
          {list.map((a) => (
            <li key={a.id} className="group flex items-center gap-2.5 px-3 py-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-white/[0.04] text-zinc-400">
                {a.kind === 'link' && linkKind(a.url) ? <DriveIcon /> : a.kind === 'link' ? <Link2 size={14} /> : <FileText size={14} />}
              </span>
              <button onClick={() => open(a)} className="min-w-0 flex-1 text-left">
                <p className="truncate text-sm text-zinc-200 hover:text-brand-400">{a.name}</p>
                <p className="truncate text-[11px] text-zinc-500">
                  {a.kind === 'file' ? size(a.size) : linkKind(a.url) || 'Link'} · {memberName(a.authorId)} · {relTime(a.createdAt)}
                </p>
              </button>
              {(a.authorId === me || !live) && (
                <button onClick={() => drop(a)} aria-label="Remove attachment" className="rounded p-1 text-zinc-500 opacity-0 transition hover:text-rose-400 group-hover:opacity-100"><Trash2 size={13} /></button>
              )}
            </li>
          ))}
        </ul>
      ) : !adding && (
        <button onClick={() => (live ? fileRef.current?.click() : setAdding(true))} className="w-full rounded-lg border border-dashed border-white/10 px-3 py-3 text-center text-xs text-zinc-500 hover:border-brand-500 hover:text-zinc-300">
          Attach Google Drive links{live ? ' or upload files (up to 50 MB)' : ''}
        </button>
      )}
    </div>
  )
}
