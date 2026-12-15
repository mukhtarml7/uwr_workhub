import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, FolderKanban, CornerDownLeft, School } from 'lucide-react'
import { useStore } from '../data/store'
import { TypeIcon, useOpenIssue } from './issues'
import { openCreate } from './CreateIssue'
import { NAV_ITEMS, canSee } from '../data/nav'


export default function CommandPalette() {
  const { tasks, projects, students, issueKey, myAccess, amTrainer, inGrowth, myTeam } = useStore()
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [i, setI] = useState(0)
  const navigate = useNavigate()
  const openIssue = useOpenIssue()

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen((o) => !o); setQ(''); setI(0) }
      if (e.key === 'Escape') setOpen(false)
    }
    const onOpen = () => { setOpen(true); setQ(''); setI(0) }
    window.addEventListener('keydown', onKey)
    window.addEventListener('wh:palette', onOpen)
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('wh:palette', onOpen) }
  }, [])

  const results = useMemo(() => {
    const s = q.trim().toLowerCase()
    const out = [{ kind: 'action', label: 'Create issue', run: () => openCreate() }]
    const pages = NAV_ITEMS.filter((n) => canSee(n, { myAccess, amTrainer, inGrowth, myTeam }))
    out.push(...pages.filter((n) => !s || n.label.toLowerCase().includes(s) || (n.to === '/' && 'dashboard'.includes(s))).map((n) => ({ kind: 'page', label: n.label, run: () => navigate(n.to) })))
    out.push(...projects.filter((p) => !s || p.name.toLowerCase().includes(s) || (p.key || '').toLowerCase().includes(s)).map((p) => ({ kind: 'project', label: p.name, sub: p.key, run: () => navigate(`/projects/${p.id}`) })))
    if (s && pages.some((n) => n.to === '/students')) out.push(...students.filter((x) => x.name.toLowerCase().includes(s)).slice(0, 8).map((x) => ({ kind: 'student', label: x.name, sub: x.school || '', run: () => navigate(`/students/${x.id}`) })))
    out.push(...tasks.filter((t) => !s || t.title.toLowerCase().includes(s) || issueKey(t).toLowerCase().includes(s)).slice(0, 30).map((t) => ({ kind: 'issue', t, label: t.title, sub: issueKey(t), run: () => openIssue(t.id) })))
    return s ? out.filter((r) => r.kind !== 'action' || 'create issue'.includes(s)) : out.slice(0, 14)
  }, [q, tasks, projects, students, issueKey, navigate, openIssue, myAccess, amTrainer, inGrowth, myTeam])

  if (!open) return null
  const go = (r) => { setOpen(false); r?.run() }
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/30 p-4 pt-[12vh] backdrop-blur-[2px]" onMouseDown={() => setOpen(false)}>
      <div className="panel w-full max-w-xl overflow-hidden bg-zinc-900 shadow-2xl" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 border-b border-white/10 px-4">
          <Search size={16} className="text-zinc-500" />
          <input autoFocus value={q} onChange={(e) => { setQ(e.target.value); setI(0) }} placeholder="Search issues, projects, pages…"
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setI((x) => Math.min(x + 1, results.length - 1)) }
              if (e.key === 'ArrowUp') { e.preventDefault(); setI((x) => Math.max(x - 1, 0)) }
              if (e.key === 'Enter') go(results[i])
            }}
            className="h-12 flex-1 bg-transparent text-sm outline-none" />
          <kbd className="rounded border border-white/10 px-1.5 text-[10px] text-zinc-500">ESC</kbd>
        </div>
        <ul className="max-h-96 overflow-y-auto p-2">
          {results.map((r, idx) => (
            <li key={r.kind + (r.t?.id || r.label)}>
              <button onMouseEnter={() => setI(idx)} onClick={() => go(r)} className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm ${idx === i ? 'bg-brand-500/10 text-zinc-100' : 'text-zinc-300'}`}>
                {r.kind === 'issue' ? <TypeIcon type={r.t.type} /> : r.kind === 'project' ? <FolderKanban size={14} className="text-zinc-500" /> : r.kind === 'student' ? <School size={14} className="text-zinc-500" /> : <CornerDownLeft size={14} className="text-zinc-500" />}
                {r.sub && <span className="font-mono text-xs text-zinc-500">{r.sub}</span>}
                <span className="flex-1 truncate">{r.label}</span>
                <span className="text-[10px] text-zinc-600">{r.kind}</span>
              </button>
            </li>
          ))}
          {!results.length && <li className="px-3 py-6 text-center text-sm text-zinc-500">No matches.</li>}
        </ul>
      </div>
    </div>
  )
}
