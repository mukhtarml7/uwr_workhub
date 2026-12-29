// The content library: browse and search the teaching files kept in Google Drive, without leaving WorkHub.
// It looks and moves like the Courses page: course folders are cards with a drawn cover, files are cards with a picture of their kind.
// The database holds names and links only. Google still decides who can open each file.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowLeft, ChevronRight, ExternalLink, Folder, FolderPlus, Loader2, RefreshCw, Search, Unplug } from 'lucide-react'
import { useStore } from '../data/store'
import { supabase } from '../data/supabase'
import { connectGoogle, contentCall, takeGoogleResult } from '../data/google'
import { fmtDate } from '../data/dates'
import { DEMO_FILES, DEMO_SOURCES } from '../data/demoContent'
import { LEVELS, kindOfName } from '../data/courseArt'
import CourseCover from './CourseCover'
import { FileArt, FolderArt, fileKind } from './FileArt'
import { useOpenParam } from './useOpenParam'
import { EmptyState, Modal, PageHeader, Pills } from './ui'

const PAGE = 48
const VIEW_KEY = 'wh-content-view'
const NONE = []
const some = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`
const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })

/** Google's own small viewer. It needs the reader to be signed in to Google with access to the file. */
const viewer = (f) => {
  const own = f.mime.match(/google-apps\.(document|spreadsheet|presentation)$/)?.[1]
  const id = f.url.match(/open\?id=([\w-]+)/)?.[1] ?? f.id
  return own ? `https://docs.google.com/${own === 'spreadsheet' ? 'spreadsheets' : own}/d/${id}/preview` : `https://drive.google.com/file/d/${id}/preview`
}

/** Every name in the library, a thousand at a time, so moving between folders is instant. */
async function loadFiles() {
  const all = []
  for (;;) {
    const { data, error } = await supabase.from('wh_content_files').select('source_id,id,parent_id,name,mime,url,is_folder,modified_at').order('source_id').order('id').range(all.length, all.length + 999)
    if (error) return { rows: all, error: error.message }
    all.push(...data)
    if (data.length < 1000) return { rows: all }
  }
}

/** Who sits in what, the trail above each folder, and how many files are inside at any depth. */
function indexFiles(rows, sources) {
  const kids = new Map(), byId = new Map(), count = new Map()
  sources.forEach((s) => byId.set(s.folder_id, { id: s.folder_id, name: s.name, is_folder: true, source: s }))
  rows.forEach((f) => { byId.set(f.id, f); if (!kids.has(f.parent_id)) kids.set(f.parent_id, []); kids.get(f.parent_id).push(f) })
  kids.forEach((list) => list.sort(byName))
  // A top folder that is also inside another one keeps its own trail short.
  const trail = (f) => { const out = []; for (let x = f; x && out.length < 30; x = x.source ? null : byId.get(x.parent_id)) out.unshift(x); return out }
  rows.forEach((f) => { if (!f.is_folder) trail(f).slice(0, -1).forEach((x) => count.set(x.id, (count.get(x.id) || 0) + 1)) })
  /** The course a folder belongs to decides its cover, so "Session 1" looks like the course around it. */
  const kindOf = (f) => { for (const x of trail(f).reverse()) { const k = kindOfName(x.name); if (k) return k } return null }
  return { byId, trail, kindOf, files: (id) => (kids.get(id) || NONE).filter((f) => !f.is_folder), folders: (id) => (kids.get(id) || NONE).filter((f) => f.is_folder), count: (id) => count.get(id) || 0 }
}

const CARD = 'lift panel flex h-full w-full flex-col text-left'
const GRID = 'mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5'

function FolderCover({ f, ix, className, align }) {
  const kind = ix.kindOf(f)
  return kind ? <CourseCover course={f} kind={kind.key} className={className} align={align} /> : <FolderArt name={f.name} className={className} />
}

function FolderCard({ f, ix, small, where, onOpen }) {
  const session = f.name.match(/^(?:session|lesson|class|day|week)\s*(\d+)/i)?.[1]
  const inside = ix.folders(f.id).length
  return (
    <button className={CARD} onClick={() => onOpen(f.id)}>
      <span className="relative block w-full">
        <FolderCover f={f} ix={ix} className={`${small ? 'h-20' : 'h-24'} rounded-t-lg`} />
        {session && <span aria-hidden="true" className="absolute bottom-3 left-3 flex h-11 min-w-11 items-center justify-center rounded-md bg-zinc-900 px-2 font-display text-xl font-bold text-zinc-100">{session}</span>}
      </span>
      <span className="flex w-full flex-1 flex-col gap-1 p-4">
        <span className="break-words text-base font-semibold leading-snug text-zinc-100">{f.name}</span>
        {where && <span className="text-sm text-zinc-500">{where}</span>}
        <span className="mt-auto flex items-center gap-1.5 pt-2 text-xs text-zinc-400"><Folder size={13} aria-hidden="true" />{[some(ix.count(f.id), 'file'), inside > 0 && some(inside, 'folder')].filter(Boolean).join(', ')}</span>
      </span>
    </button>
  )
}

const fileMeta = (f) => [fileKind(f.mime).label, f.modified_at && `changed ${fmtDate(String(f.modified_at).slice(0, 10))}`].filter(Boolean).join(', ')
const DriveLink = ({ f, children, className }) => <a href={f.url} target="_blank" rel="noreferrer" aria-label={`Open in Drive: ${f.name}`} className={className}><ExternalLink size={15} aria-hidden="true" />{children}</a>

function FileCard({ f, where, onOpen }) {
  return (
    <div className={`${CARD} relative`}>
      <button className="flex flex-1 flex-col rounded-lg text-left" onClick={() => onOpen(f)}>
        <FileArt mime={f.mime} className="h-24 w-full rounded-t-lg" />
        <span className="flex w-full flex-1 flex-col gap-1 p-4 pr-14">
          <span className="line-clamp-3 break-words font-medium leading-snug text-zinc-100">{f.name}</span>
          <span className="text-xs text-zinc-500">{fileMeta(f)}</span>
          {where && <span className="text-xs text-zinc-500">{where}</span>}
        </span>
      </button>
      <DriveLink f={f} className="absolute bottom-3 right-3 flex h-9 w-9 items-center justify-center rounded-full text-zinc-400 transition-colors hover:bg-white/[0.06] hover:text-zinc-100" />
    </div>
  )
}

function FileRow({ f, where, onOpen }) {
  return (
    <div className="cover-host flex items-center gap-3 px-4 py-3">
      <FileArt mime={f.mime} className="h-11 w-16 shrink-0 rounded-md" />
      <button className="min-w-0 flex-1 rounded text-left hover:underline" onClick={() => onOpen(f)}>
        <span className="block break-words font-medium leading-snug text-zinc-100">{f.name}</span>
        <span className="block text-xs text-zinc-500">{[fileMeta(f), where].filter(Boolean).join(', ')}</span>
      </button>
      <DriveLink f={f} className="btn-ghost shrink-0"><span className="hidden sm:inline">Open in Drive</span></DriveLink>
    </div>
  )
}

/** Files as cards or rows, with a filter by kind once there are enough of them to need one. */
function Files({ files, title, view, setView, where, onOpen }) {
  const [kind, setKind] = useState('')
  const [shown, setShown] = useState(PAGE)
  const kinds = [...new Set(files.map((f) => fileKind(f.mime).label))].sort()
  const picked = kinds.includes(kind) ? kind : ''
  const list = files.filter((f) => !picked || fileKind(f.mime).label === picked)
  if (!files.length) return null
  return (
    <section>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold">{title}</h2>
        <div className="flex max-w-full flex-wrap items-center gap-3">
        {files.length > 6 && kinds.length > 1 && <Pills label="Kind of file" value={picked} onChange={setKind} options={[['', 'All', files.length], ...kinds.map((k) => [k, k, files.filter((f) => fileKind(f.mime).label === k).length])]} />}
        <Pills label="Show files as" value={view} onChange={setView} options={[['cards', 'Cards'], ['list', 'List']]} />
        </div>
      </div>
      {view === 'list' ? <ul className="panel mb-6 divide-y divide-zinc-700/70">{list.slice(0, shown).map((f) => <li key={f.id}><FileRow f={f} where={where?.(f)} onOpen={onOpen} /></li>)}</ul> : (
        <ul className={GRID}>{list.slice(0, shown).map((f) => <li key={f.id}><FileCard f={f} where={where?.(f)} onOpen={onOpen} /></li>)}</ul>
      )}
      {list.length > shown && <button className="btn-ghost mb-8" onClick={() => setShown((n) => n + PAGE)}>Show {Math.min(PAGE, list.length - shown)} more of {list.length}</button>}
    </section>
  )
}

const Loading = () => <p role="status" className="flex items-center gap-2 text-sm text-zinc-500"><Loader2 size={15} className="animate-spin" /> Loading the library</p>
const Folders = ({ id, children }) => <ul key={id} className={GRID}>{children}</ul>

export default function ContentLibrary() {
  const { live, isContent, members, me, previewing } = useStore()
  const [sources, setSources] = useState(live ? null : DEMO_SOURCES)
  const [rows, setRows] = useState(live ? null : DEMO_FILES)
  const [folderId, setFolderId] = useOpenParam('folder')
  const [q, setQ] = useState('')
  const [group, setGroup] = useOpenParam('level')
  const [view, setViewState] = useState(() => localStorage.getItem(VIEW_KEY) || 'cards')
  const setView = (v) => { localStorage.setItem(VIEW_KEY, v); setViewState(v) }
  const [open, setOpen] = useState(null)
  const [adding, setAdding] = useState(false)
  const [busy, setBusy] = useState('')
  const [note, setNote] = useState('')
  const manage = isContent && !previewing

  const load = useCallback(async () => {
    if (!live) return
    const [{ data }, files] = await Promise.all([supabase.from('wh_content_sources').select('*').order('created_at'), loadFiles()])
    setSources(data ?? []); setRows(files.rows)
    if (files.error) setNote('Some files could not be loaded. Refresh the page to try again.')
  }, [live])
  useEffect(() => { load() }, [load]) // eslint-disable-line react-hooks/set-state-in-effect

  // Back from Google: say what happened and carry on with the folder link.
  useEffect(() => {
    if (!live) return undefined
    const onResult = () => {
      const r = takeGoogleResult()
      if (!r) return
      if (r.error) setNote(r.error)
      else setAdding(true)
    }
    onResult()
    window.addEventListener('wh-google', onResult)
    return () => window.removeEventListener('wh-google', onResult)
  }, [live])

  const ix = useMemo(() => indexFiles(rows ?? NONE, sources ?? NONE), [rows, sources])

  // A link to a folder that is gone, or to the whole library, opens the library.
  const lost = !!rows && !!sources && !!folderId && (!ix.byId.has(folderId) || (sources.length === 1 && !!ix.byId.get(folderId).source))
  useEffect(() => { if (lost) setFolderId('') }, [lost]) // eslint-disable-line react-hooks/exhaustive-deps

  // The course sheets fill themselves from the overview files in the library.
  const fillCourses = async (first) => {
    if (!live) return
    setNote(`${first} Reading the course overviews.`)
    try {
      const { filled } = await contentCall('courses')
      setNote(`${first} ${filled ? `${filled} course ${filled === 1 ? 'sheet' : 'sheets'} filled in from the overview files. Check them on the Courses page.` : 'No new course details found in the overview files.'}`)
    } catch (e) { setNote(`${first} ${e.message}`) }
  }
  const run = async (job, s) => {
    setBusy(job + s.id); setNote('')
    try {
      const r = await contentCall(job, { source_id: s.id })
      setNote(job === 'remove' ? `${s.name} is no longer listed here. The files are still in Google Drive.` : `Up to date: ${r.files} files.`)
      if (job === 'remove') setFolderId('')
      await load()
      if (job === 'refresh') await fillCourses(`Up to date: ${r.files} files.`)
    } catch (e) { setNote(e.message); await load() }
    setBusy('')
  }
  const go = (id) => { setQ(''); setFolderId(id); window.scrollTo({ top: 0 }) }

  if (!sources || !rows) return <Loading />
  const only = sources.length === 1 ? sources[0] : null
  const picked = ix.byId.get(folderId)
  const here = picked && !(only && picked.source) ? picked : null
  const trail = here ? ix.trail(here) : NONE
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const find = q.trim().length > 1
  const whereIs = (f) => ix.trail(f).slice(only ? 1 : 0, -1).map((x) => x.name).join(', ')
  // Every word must be in the name or the folders above it, so "scratch assessment" works.
  const hits = find ? rows.filter((f) => { const own = f.name.toLowerCase(), all = `${own} ${whereIs(f).toLowerCase()}`; return words.some((w) => own.includes(w)) && words.every((w) => all.includes(w)) }).sort(byName) : NONE

  // The course folders of every level together, like the Courses page, with the levels as tabs.
  const top = only ? ix.folders(only.folder_id) : NONE
  const rank = (f) => { const n = LEVELS.findIndex((l) => f.name.startsWith(l)); return n < 0 ? 9 : n }
  const groups = top.filter((f) => ix.folders(f.id).length).sort((x, y) => rank(x) - rank(y) || byName(x, y))
  const on = groups.find((g) => g.id === group)
  const label = (g) => g.name.replace(/ courses$/i, '')
  const allCards = groups.reduce((n, g) => n + ix.folders(g.id).length, top.length - groups.length)
  const tabs = !here && !find && groups.length > 1

  const home = () => {
    if (!only) return <Folders id="sources">{sources.map((s) => <li key={s.id}><FolderCard f={ix.byId.get(s.folder_id)} ix={ix} onOpen={go} /></li>)}</Folders>
    const cards = [...groups.filter((g) => !on || g === on).flatMap((g) => ix.folders(g.id).map((f) => [f, g])), ...(on ? NONE : top.filter((f) => !groups.includes(f)).map((f) => [f, null]))]
    const loose = [...(on ? NONE : ix.files(only.folder_id)), ...groups.filter((g) => !on || g === on).flatMap((g) => ix.files(g.id))]
    return (
      <>
        {cards.length > 0 && <Folders id="home">{cards.map(([f, g]) => <li key={f.id}><FolderCard f={f} ix={ix} where={[ix.kindOf(f)?.label, g && label(g)].filter(Boolean).join(', ')} onOpen={go} /></li>)}</Folders>}
        <Files key={group} files={loose} title={cards.length ? 'Other files' : 'Files'} view={view} setView={setView} onOpen={setOpen} />
        {!cards.length && !loose.length && <EmptyState text="This folder is empty." />}
      </>
    )
  }
  const inside = () => {
    const folders = ix.folders(here.id), files = ix.files(here.id)
    return (
      <>
        {folders.length > 0 && <Folders id={here.id}>{folders.map((f) => <li key={f.id}><FolderCard f={f} ix={ix} small={folders.length > 6} onOpen={go} /></li>)}</Folders>}
        <Files key={here.id} files={files} title={folders.length ? 'Files in this folder' : 'Files'} view={view} setView={setView} onOpen={setOpen} />
        {!folders.length && !files.length && <EmptyState text="This folder is empty." />}
      </>
    )
  }
  const results = () => {
    const folders = hits.filter((f) => f.is_folder), files = hits.filter((f) => !f.is_folder)
    return (
      <>
        <p role="status" className="mb-4 text-sm text-zinc-400">{hits.length ? `${[folders.length && some(folders.length, 'folder'), files.length && some(files.length, 'file')].filter(Boolean).join(' and ')} with “${q.trim()}”` : ''}</p>
        {folders.length > 0 && <Folders id="find">{folders.slice(0, 12).map((f) => <li key={f.id}><FolderCard f={f} ix={ix} small where={whereIs(f)} onOpen={go} /></li>)}</Folders>}
        <Files files={files} title="Files" view={view} setView={setView} where={whereIs} onOpen={setOpen} />
        {!hits.length && <EmptyState text="No files match. Try fewer or shorter words." />}
      </>
    )
  }
  const source = here ? trail[0]?.source : only

  return (
    <>
      {here && <>
        <button className="btn-ghost -ml-3 mb-2" onClick={() => { setQ(''); if (trail.length > (only ? 2 : 1)) go(trail[trail.length - 2].id); else setFolderId('') }}><ArrowLeft size={15} aria-hidden="true" /> {trail.length > (only ? 2 : 1) ? trail[trail.length - 2].name : 'All content'}</button>
        <div className="flex gap-5">
          <FolderCover f={here} ix={ix} className="mb-5 hidden h-16 w-28 shrink-0 rounded-md sm:block" />
          <PageHeader title={here.name} subtitle={[ix.kindOf(here)?.label, some(ix.count(here.id), 'file'), ix.folders(here.id).length > 0 && some(ix.folders(here.id).length, 'folder')].filter(Boolean).join(', ')} />
        </div>
        {trail.length > 2 && <nav aria-label="Folder" className="mb-4 flex flex-wrap items-center gap-1 text-sm">
          {trail.slice(only ? 1 : 0, -1).map((p) => <span key={p.id} className="flex items-center gap-1"><button className="rounded px-1 py-1 text-zinc-400 hover:underline" onClick={() => go(p.id)}>{p.name}</button><ChevronRight size={14} aria-hidden="true" className="text-zinc-500" /></span>)}
          <span aria-current="page" className="px-1 text-zinc-300">{here.name}</span>
        </nav>}
      </>}
      {sources.length > 0 && <div className="mb-5 flex flex-wrap items-center gap-3">
        <label className="relative min-w-52 flex-1 sm:max-w-xs">
          <span className="sr-only">Search all files</span>
          <Search size={15} aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input aria-label="Search all files" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search all files" className="input h-10 pl-10" />
        </label>
        {tabs && <Pills label="Level" value={on?.id ?? ''} onChange={setGroup} options={[['', 'All', allCards], ...groups.map((g) => [g.id, label(g), ix.folders(g.id).length])]} />}
        {!here && <span className="flex flex-wrap items-center gap-2 lg:ml-auto">
          {source && <SourceTools s={source} manage={manage && live} busy={busy} run={run} />}
          {manage && <button className="btn-ghost" onClick={() => setAdding(true)}><FolderPlus size={16} aria-hidden="true" /> Add Drive folder</button>}
        </span>}
        {here && !only && source && <span className="lg:ml-auto"><SourceTools s={source} manage={manage && live} busy={busy} run={run} /></span>}
      </div>}
      {note && <p role="status" className="mb-4 text-sm text-zinc-300">{note}</p>}

      {!sources.length ? (
        <div className="panel flex flex-col items-start gap-4 p-6">
          <span className="flex h-14 w-14 items-center justify-center rounded-md bg-zinc-800 text-zinc-400"><FolderPlus size={26} aria-hidden="true" /></span>
          <div className="max-w-xl">
            <h2 className="text-base font-semibold">Bring your Drive content here</h2>
            <p className="mt-1 text-sm text-zinc-400">{manage ? 'Choose the Google Drive folder that holds your teaching content. Everyone who teaches can then browse, search and open it from this page.' : 'The head of content has not added the Drive folder yet.'}</p>
          </div>
          {manage && <button className="btn-primary" onClick={() => setAdding(true)}><FolderPlus size={16} /> Add Drive folder</button>}
        </div>
      ) : find ? results() : here ? inside() : home()}

      <Modal open={!!open} title={open?.name ?? ''} onClose={() => setOpen(null)} width={960}>
        {open && <>
          {live ? <iframe title={open.name} src={viewer(open)} allow="fullscreen" className="aspect-[4/3] w-full rounded-lg border-0 bg-zinc-800" /> : <p className="flex aspect-[2/1] items-center justify-center rounded-lg bg-zinc-800 p-6 text-center text-sm text-zinc-400">The file shows here on the live site.</p>}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-zinc-400">Nothing showing? Sign in to Google with the account that can open this file.</p>
            <a href={open.url} target="_blank" rel="noreferrer" className="btn-primary"><ExternalLink size={15} aria-hidden="true" /> Open in Drive</a>
          </div>
        </>}
      </Modal>
      {adding && <AddFolder email={members.find((m) => m.id === me)?.email} live={live} onClose={() => setAdding(false)} onDone={(r) => { setAdding(false); const said = `${r.name} is in the library: ${r.files} files.`; setNote(said); setFolderId(''); load(); fillCourses(said) }} />}
    </>
  )
}

function SourceTools({ s, manage, busy, run }) {
  const [sure, setSure] = useState(false)
  const when = s.synced_at && new Date(s.synced_at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm text-zinc-500">
      <span>{s.error ? <span className="text-amber-400">{s.error}</span> : `${s.files} files${when ? `, checked ${when}` : ''}`}</span>
      {manage && (sure ? <>
        <span className="text-zinc-300">Stop listing {s.name}?</span>
        <button className="btn-ghost text-rose-400" disabled={!!busy} onClick={() => run('remove', s)}>Yes, remove</button>
        <button className="btn-ghost" onClick={() => setSure(false)}>Keep</button>
      </> : <>
        <button className="btn-ghost" disabled={!!busy} onClick={() => run('refresh', s)}><RefreshCw size={15} aria-hidden="true" className={busy === `refresh${s.id}` ? 'animate-spin' : ''} /> Check for new files</button>
        <button className="btn-ghost" aria-label={`Remove ${s.name} from the library`} disabled={!!busy} onClick={() => setSure(true)}><Unplug size={15} aria-hidden="true" /></button>
      </>)}
    </div>
  )
}

/** Two steps: allow WorkHub to see the file list, then paste the folder link. */
function AddFolder({ email, live, onClose, onDone }) {
  const [st, setSt] = useState(live ? null : { connected: true, content: true, google_email: 'content@example.com' })
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  useEffect(() => { if (live) contentCall('status').then(setSt).catch((e) => { setErr(e.message); setSt({}) }) }, [live])

  const connect = async () => { setBusy(true); try { await connectGoogle({ content: true, email }) } catch (e) { setErr(e.message); setBusy(false) } }
  const add = async (e) => {
    e.preventDefault(); setBusy(true); setErr('')
    if (!live) { onDone({ name: 'Sample folder', files: 0 }); return }
    try { onDone(await contentCall('connect', { url })) } catch (x) { setErr(x.message); setBusy(false) }
  }
  return (
    <Modal open title="Add Drive folder" onClose={busy ? () => {} : onClose}>
      {!st ? <p role="status" className="flex items-center gap-2 py-4 text-sm text-zinc-500"><Loader2 size={15} className="animate-spin" /> Checking your Google account</p> : !st.content ? (
        <div className="space-y-4">
          <p className="text-sm text-zinc-300">First, let WorkHub read your Drive files. Choose <b>{email || 'your work account'}</b> on the Google page and tick every box.</p>
          <p className="text-sm text-zinc-500">WorkHub lists the folder you add next and opens the course overview files to fill in the course sheets. It cannot change or delete anything in Drive.</p>
          {err && <p role="alert" className="text-sm text-rose-400">{err}</p>}
          <div className="flex justify-end"><button className="btn-primary" disabled={busy} onClick={connect}>{busy && <Loader2 size={15} className="animate-spin" />} Connect Google</button></div>
        </div>
      ) : (
        <form onSubmit={add} className="space-y-4">
          <div>
            <label className="label" htmlFor="cl-url">Link of the Google Drive folder</label>
            <input id="cl-url" required className="input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://drive.google.com/drive/folders/..." />
            <p className="mt-2 text-sm text-zinc-500">The folder must be shared with {st.google_email}. Add only the main folder. Every folder and file inside comes with it.</p>
          </div>
          {err && <p role="alert" className="text-sm text-rose-400">{err}</p>}
          <div className="flex items-center justify-end gap-3">
            {busy && <span role="status" className="text-sm text-zinc-500">Reading the folder, this can take a minute or two</span>}
            <button className="btn-primary" disabled={busy || !url.trim()}>{busy && <Loader2 size={15} className="animate-spin" />} Add folder</button>
          </div>
        </form>
      )}
    </Modal>
  )
}
