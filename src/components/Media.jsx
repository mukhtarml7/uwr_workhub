// Photos of a class or a school session, and the files and links of a school program.
import { useRef, useState } from 'react'
import { ImagePlus, Link2, Loader2, Trash2, Upload } from 'lucide-react'
import { Modal } from './ui'
import { FileArt } from './FileArt'
import { useStore } from '../data/store'
import { openMedia, uploadMedia, useMediaUrls } from '../data/media'
import { fmtDate } from '../data/dates'

const same = (owner) => (m) => (owner.sessionId ? m.sessionId === owner.sessionId : owner.logId ? m.logId === owner.logId : m.groupId === owner.groupId)
const useMayRemove = (owner) => { const { can, me } = useStore(); return (m) => m.authorId === me || can(owner.sessionId ? 'classes' : 'schools') }

/** Uploads files one after another and says which one failed. */
function useUpload(owner, asPhoto) {
  const { live, add } = useStore()
  const [busy, setBusy] = useState('')
  const [problem, setProblem] = useState('')
  const upload = async (files) => {
    setProblem('')
    for (const [i, f] of files.entries()) {
      setBusy(files.length > 1 ? `Uploading ${i + 1} of ${files.length}` : 'Uploading')
      try { if (!await uploadMedia(f, owner, { live, add, asPhoto })) setProblem('That did not save. Try again.') } catch (e) { setProblem(e.message) }
    }
    setBusy('')
  }
  return { busy, problem, setProblem, upload }
}

export function Photos({ owner, mayAdd = false, note, bare = false }) {
  const { media, remove } = useStore()
  const list = media.filter((m) => m.kind === 'photo' && same(owner)(m))
  const urls = useMediaUrls(list)
  const { busy, problem, upload } = useUpload(owner, true)
  const input = useRef(null)
  const [big, setBig] = useState('')
  const [asking, setAsking] = useState(false)
  const mayRemove = useMayRemove(owner)
  const shown = list.find((m) => m.id === big)
  if (!list.length && !mayAdd) return null
  return (
    <div>
      {!bare && <p className="label">Photos{list.length > 0 && ` (${list.length})`}</p>}
      <ul className="flex flex-wrap gap-2">
        {list.map((m) => (
          <li key={m.id}><button type="button" onClick={() => { setBig(m.id); setAsking(false) }} aria-label={`Open the photo ${m.name}`} className="block h-20 w-24 overflow-hidden rounded-lg bg-zinc-800 transition-transform duration-200 hover:-translate-y-0.5">
            {urls[m.id] && <img src={urls[m.id]} alt="" className="h-full w-full object-cover" />}
          </button></li>
        ))}
        {mayAdd && <li><button type="button" disabled={!!busy} onClick={() => input.current?.click()} className="flex h-20 min-w-24 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-zinc-600 px-3 text-xs text-zinc-300 hover:border-brand-500 hover:text-zinc-100">
          {busy ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <ImagePlus size={18} aria-hidden="true" />}<span role="status">{busy || 'Add photos'}</span></button>
          <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => { const files = [...e.target.files]; e.target.value = ''; upload(files) }} /></li>}
      </ul>
      {note && <p className="mt-1.5 text-xs text-zinc-500">{note}</p>}
      {problem && <p role="alert" className="mt-1.5 text-sm font-medium text-rose-400">{problem}</p>}
      {shown && (
        <Modal open title={shown.name.replace(/\.\w+$/, '')} onClose={() => setBig('')} width={860}>
          {urls[shown.id] && <img src={urls[shown.id]} alt={shown.name} className="max-h-[64dvh] w-full rounded-lg object-contain" />}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="text-zinc-500">Added {fmtDate((shown.createdAt || '').slice(0, 10))}</span>
            {mayRemove(shown) && (asking ? <span className="flex flex-wrap items-center gap-2">Remove this photo for good?<button type="button" className="btn-ghost" onClick={() => setAsking(false)}>Keep it</button><button type="button" className="btn-primary" onClick={() => { setBig(''); remove('media', shown.id) }}>Yes, remove it</button></span>
              : <button type="button" className="btn text-rose-400 hover:bg-rose-500/10" onClick={() => setAsking(true)}><Trash2 size={15} aria-hidden="true" /> Remove photo</button>)}
          </div>
        </Modal>
      )}
    </div>
  )
}

const MS = 'application/vnd.openxmlformats-officedocument.'
/** The drawing for a material: by its type, else by the file's ending or the Google address. */
const artMime = (m) => {
  const t = `${m.name} ${m.url}`
  if (/presentation|\.(pptx?|key|odp)\b/i.test(t)) return `${MS}presentationml.presentation`
  if (/spreadsheets|\.(xlsx?|csv)\b/i.test(t)) return `${MS}spreadsheetml.sheet`
  if (/document\/|\.docx?\b/i.test(t)) return `${MS}wordprocessingml.document`
  if (/youtu|vimeo/i.test(t)) return 'video/mp4'
  return m.mime || (/\.pdf\b/i.test(t) ? 'application/pdf' : 'application/vnd.google-apps.document')
}
const size = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)

/** Slides and other teaching materials: uploads up to 50 MB, or links. */
export function Materials({ owner, mayAdd }) {
  const { media, add, remove, memberName } = useStore()
  const list = media.filter((m) => m.kind !== 'photo' && same(owner)(m)).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
  const { busy, problem, setProblem, upload } = useUpload(owner, false)
  const input = useRef(null)
  const [link, setLink] = useState(null)
  const [asking, setAsking] = useState('')
  const [over, setOver] = useState(false)
  const mayRemove = useMayRemove(owner)
  const saveLink = async (e) => {
    e.preventDefault()
    const url = link.url.trim()
    if (!/^https?:\/\//i.test(url)) { setProblem('Paste a full link that starts with https://'); return }
    setProblem('')
    if (await add('media', { ...owner, kind: 'link', url, name: link.name.trim() || new URL(url).hostname })) setLink(null); else setProblem('That did not save. Try again.')
  }
  return (
    <section aria-labelledby="materials" className={`panel p-5 ${over ? 'ring-2 ring-brand-500' : ''}`}
      onDragOver={(e) => { if (mayAdd && e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true) } }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { if (!mayAdd) return; e.preventDefault(); setOver(false); upload([...e.dataTransfer.files]) }}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="materials" className="text-base font-semibold text-zinc-100">Slides and materials</h2>
        {mayAdd && <span className="flex gap-2 print:hidden">
          <button type="button" className="btn-ghost h-9 border border-white/10 px-3 text-sm" onClick={() => setLink(link ? null : { url: '', name: '' })} aria-expanded={!!link}><Link2 size={15} aria-hidden="true" /> Add link</button>
          <button type="button" className="btn-primary h-9 px-3 text-sm" disabled={!!busy} onClick={() => input.current?.click()}>{busy ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Upload size={15} aria-hidden="true" />}<span role="status">{busy || 'Upload files'}</span></button>
          <input ref={input} type="file" multiple hidden onChange={(e) => { const files = [...e.target.files]; e.target.value = ''; upload(files) }} />
        </span>}
      </div>
      {link && <form onSubmit={saveLink} className="mt-3 grid gap-2 sm:grid-cols-[2fr_1fr_auto] sm:items-end">
        <div><label className="label" htmlFor="ml-url">Link</label><input id="ml-url" className="input" placeholder="https://docs.google.com/..." value={link.url} onChange={(e) => setLink({ ...link, url: e.target.value })} /></div>
        <div><label className="label" htmlFor="ml-name">Name</label><input id="ml-name" className="input" placeholder="Week 5 slides" value={link.name} onChange={(e) => setLink({ ...link, name: e.target.value })} /></div>
        <button type="submit" className="btn-primary">Add</button>
      </form>}
      {problem && <p role="alert" className="mt-2 text-sm font-medium text-rose-400">{problem}</p>}
      {list.length ? (
        <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((m) => (
            <li key={m.id} className="cover-host lift overflow-hidden rounded-lg bg-zinc-800/60">
              <button type="button" className="block w-full text-left" onClick={async () => { const p = await openMedia(m); if (p) setProblem(p) }}>
                <FileArt mime={artMime(m)} className="h-24 w-full" />
                <span className="block px-3 pt-3 text-sm font-medium text-zinc-200 [overflow-wrap:anywhere]">{m.name}</span>
                <span className="block px-3 pb-3 text-xs text-zinc-500">{[m.kind === 'link' ? 'Link' : size(m.size), memberName(m.authorId), fmtDate((m.createdAt || '').slice(0, 10))].join(', ')}</span>
              </button>
              {mayRemove(m) && <div className="px-3 pb-3 text-xs print:hidden">{asking === m.id ? <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-zinc-300">Remove it for good?<button type="button" className="min-h-6 font-semibold text-rose-400 underline underline-offset-4" onClick={() => remove('media', m.id)}>Yes, remove</button><button type="button" className="min-h-6 underline underline-offset-4" onClick={() => setAsking('')}>Keep</button></span>
                : <button type="button" className="min-h-6 text-zinc-500 underline underline-offset-4 hover:text-zinc-200" onClick={() => setAsking(m.id)} aria-label={`Remove ${m.name}`}>Remove</button>}</div>}
            </li>
          ))}
        </ul>
      ) : <p className="mt-3 text-sm text-zinc-500">{mayAdd ? 'Upload the PowerPoints and worksheets used here, up to 50 MB each, or add a Google Drive link.' : 'Nothing added yet.'}</p>}
    </section>
  )
}
