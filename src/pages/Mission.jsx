import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { setStill, useStill } from '../data/theme'
import { Maximize2, Minimize2, X, Flame, Trophy, Radio, Pause, Play } from 'lucide-react'
import confetti from 'canvas-confetti'
import Aurora from '../components/reactbits/Aurora'
import DecryptedText from '../components/reactbits/DecryptedText'
import CountUp from '../components/reactbits/CountUp'
import { useStore } from '../data/store'
import { Avatar } from '../components/ui'
import { CONTENT_STAGES } from '../data/constants'
import { daysFromToday, toIso } from '../data/dates'

const useNow = (ms = 1000) => {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const t = setInterval(() => setNow(new Date()), ms); return () => clearInterval(t) }, [ms])
  return now
}

function Clock() {
  const now = useNow()
  return (
    <div className="text-right">
      <p className="whitespace-nowrap font-mono text-2xl font-semibold sm:text-4xl tabular-nums tracking-tight">{now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</p>
      <p className="text-sm text-zinc-400">{now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
    </div>
  )
}

function Countdown({ to }) {
  const now = useNow()
  const ms = Math.max(0, to - now)
  const d = Math.floor(ms / 86400000)
  const h = Math.floor((ms % 86400000) / 3600000)
  const m = Math.floor((ms % 3600000) / 60000)
  const s = Math.floor((ms % 60000) / 1000)
  const parts = d > 0 ? [[d, 'd'], [h, 'h'], [m, 'm']] : [[h, 'h'], [m, 'm'], [s, 's']]
  return (
    <div className="flex gap-2">
      {parts.map(([v, u]) => (
        <div key={u} className="min-w-16 rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-center">
          <p className="font-mono text-3xl font-semibold tabular-nums">{String(v).padStart(2, '0')}</p>
          <p className="text-[10px]st text-zinc-500">{u}</p>
        </div>
      ))}
    </div>
  )
}

const Glass = ({ className = '', children }) => (
  <section className={`rounded-3xl border border-white/10 bg-zinc-950/55 p-5 shadow-2xl backdrop-blur-xl ${className}`}>{children}</section>
)

const Title = ({ children, right }) => (
  <div className="mb-4 flex items-center justify-between">
    <h2 className="text-xs font-semibold text-zinc-400">{children}</h2>
    {right}
  </div>
)

function Kpi({ label, value, tone, alert, to }) {
  return (
    <Link to={to} className="block rounded-2xl transition-transform hover:-translate-y-0.5"><Glass className={`relative overflow-hidden !p-5 ${alert ? 'ring-1 ring-rose-500/60' : ''}`}>
      {alert && <span className="absolute right-4 top-4 h-3 w-3 animate-ping rounded-full bg-rose-500" />}
      <p className="text-xs text-zinc-400">{label}</p>
      <CountUp to={value} duration={1.6} mode="roll" easing="spring" separator="," className={`mt-2 block text-6xl font-bold ${tone}`} />
    </Glass></Link>
  )
}

function Ring({ pct, label, sub }) {
  const r = 38, c = 2 * Math.PI * r
  return (
    <div className="flex items-center gap-3">
      <div className="relative shrink-0">
      <svg aria-hidden="true" width="92" height="92" viewBox="0 0 92 92" className="-rotate-90">
        <circle cx="46" cy="46" r={r} fill="none" stroke="rgba(255,255,255,.08)" strokeWidth="8" />
        <circle cx="46" cy="46" r={r} fill="none" stroke="var(--color-sun)" strokeWidth="8" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} style={{ transition: 'stroke-dashoffset 1.2s cubic-bezier(.2,.8,.2,1)' }} />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-lg font-bold">{pct}%</span>
      </div>
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{label}</p>
        <p className="truncate text-xs text-zinc-500">{sub}</p>
      </div>
    </div>
  )
}

let winTimer
let setWinGlobal = () => {}
function celebrate(w) {
  setWinGlobal(w)
  const burst = (x) => confetti({ particleCount: 140, spread: 80, startVelocity: 55, origin: { x, y: 0.7 }, colors: ['#ffcf45', '#4fd092', '#ea5338', '#8ccbf5', '#ffffff'] })
  burst(0.2); setTimeout(() => burst(0.8), 250); setTimeout(() => burst(0.5), 500)
  clearTimeout(winTimer)
  winTimer = setTimeout(() => setWinGlobal(null), 7000)
}

const STAGE_COLOR = { Idea: '#7f9a8c', Draft: '#8ccbf5', Review: '#ffcf45', Approved: '#4fd092', Published: '#0a7a4c' }
const HEAT_DAYS = 14

export default function Mission() {
  const { projects, tasks, trainings, content, members, memberName } = useStore()
  const [full, setFull] = useState(false)
  const still = useStill()
  const [win, setWin] = useState(null)
  const minute = useNow(60000)
  useEffect(() => { setWinGlobal = setWin; return () => { setWinGlobal = () => {} } }, [])

  useEffect(() => {
    const onFs = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', onFs)
    return () => document.removeEventListener('fullscreenchange', onFs)
  }, [])
  const toggleFull = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())

  // ----- numbers -----
  const open = tasks.filter((t) => t.status !== 'Done' && t.type !== 'Epic')
  const overdue = open.filter((t) => daysFromToday(t.due) < 0)
  const delivered = trainings.filter((t) => t.status === 'Delivered')
  const learners = delivered.reduce((s, t) => s + Number(t.participants || 0), 0)
  const upcoming = trainings
    .filter((t) => t.status !== 'Cancelled' && t.status !== 'Delivered')
    .map((t) => ({ ...t, at: new Date(`${t.date}T${t.time || '09:00'}`) }))
    .filter((t) => t.at > new Date(minute.getTime() - 3600000))
    .sort((a, b) => a.at - b.at)
  const next = upcoming[0]
  const deadlines = [
    ...open.map((t) => ({ id: t.id, title: t.title, due: t.due, who: t.assigneeId, kind: 'Task', to: `/issues?issue=${t.id}` })),
    ...content.filter((c) => !['Published', 'Approved'].includes(c.stage)).map((c) => ({ id: c.id, title: c.title, due: c.due, who: c.ownerId, kind: c.type, to: `/content?view=pipeline&open=${c.id}` })),
  ].filter((d) => d.due && daysFromToday(d.due) >= 0).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 4)

  // ----- workload heatmap: person x next 14 days -----
  const days = useMemo(() => Array.from({ length: HEAT_DAYS }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return d }), [])
  const heat = members.map((m) => {
    const late = open.filter((t) => t.assigneeId === m.id && daysFromToday(t.due) < 0).length
    const cells = days.map((d) => {
      const key = toIso(d)
      return open.filter((t) => t.assigneeId === m.id && t.due === key).length
        + trainings.filter((t) => t.trainerId === m.id && t.date === key && t.status !== 'Cancelled').length * 2
        + content.filter((c) => c.ownerId === m.id && c.due === key && c.stage !== 'Published').length
    })
    return { m, late, cells }
  })
  const heatColor = (v) => v === 0 ? 'rgba(255,255,255,0.04)' : v === 1 ? 'rgba(79,208,146,0.35)' : v === 2 ? 'rgba(79,208,146,0.7)' : v === 3 ? 'rgba(255,207,69,0.85)' : 'rgba(234,83,56,0.95)'

  // ----- celebrations: fire when something is finished while the screen is open -----
  const seen = useRef(null)
  useEffect(() => {
    const finished = [
      ...tasks.filter((t) => t.status === 'Done').map((t) => ({ id: 't' + t.id, text: t.title, who: t.assigneeId })),
      ...content.filter((c) => c.stage === 'Published').map((c) => ({ id: 'c' + c.id, text: `${c.title} published`, who: c.ownerId })),
      ...trainings.filter((t) => t.status === 'Delivered').map((t) => ({ id: 's' + t.id, text: `${t.title} delivered`, who: t.trainerId })),
    ]
    if (seen.current === null) { seen.current = new Set(finished.map((f) => f.id)); return undefined }
    const fresh = finished.filter((f) => !seen.current.has(f.id))
    fresh.forEach((f) => seen.current.add(f.id))
    if (!fresh.length) return undefined
    const f = fresh[fresh.length - 1]
    celebrate({ ...f, name: memberName(f.who) })
    return undefined
  }, [tasks, content, trainings, memberName])

  // Press C to preview a celebration (handy for showing it off).
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'c' || e.key === 'C') celebrate({ name: 'Test run', text: 'This is what a finished task looks like' }) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const active = projects.filter((p) => p.status === 'Active')
  const ticker = [
    ...overdue.map((t) => `⚠ OVERDUE, ${t.title}, ${memberName(t.assigneeId)}`),
    ...upcoming.slice(0, 3).map((t) => `🎓 ${t.title}, ${t.location}, ${t.at.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })} ${t.time}`),
    ...content.filter((c) => c.stage === 'Review').map((c) => `📝 Waiting for review, ${c.title}`),
    `🤖 ${learners} learners reached, ${delivered.length} sessions delivered`,
  ]

  return (
    <main className="theme-dark relative h-full overflow-hidden bg-black text-zinc-100">
      <div className="pointer-events-none absolute inset-0 opacity-70">
        {!still && <Aurora colorStops={['#0a7a4c', '#ffcf45', '#2f8f6b']} amplitude={1.1} blend={0.6} speed={0.6} />}
      </div>
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_bottom,transparent_0%,var(--color-board)_75%)]" />

      <div className="relative z-10 flex h-full flex-col gap-4 overflow-y-auto p-6 xl:p-8">
        {/* header */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="font-display text-4xl font-bold tracking-tight text-snow xl:text-5xl">Mission Control</h1>
              <span className="flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-400/10 px-2.5 py-1 text-xs font-semibold text-emerald-300">
                <Radio size={12} className="animate-pulse" /> LIVE
              </span>
            </div>
            <DecryptedText text="Unique World Robotics, live from WorkHub" animateOn="view" sequential speed={40} className="text-sm text-zinc-300" encryptedClassName="text-sm text-brand-400" />
          </div>
          <div className="flex items-center gap-5">
            <Clock />
            <div className="flex gap-1">
              <button onClick={() => setStill(!still)} aria-pressed={still} title="Pause animations" className="rounded-xl p-2.5 text-zinc-400 hover:bg-white/10 hover:text-snow">{still ? <Play size={18} /> : <Pause size={18} />}</button>
              <button onClick={toggleFull} className="rounded-xl p-2.5 text-zinc-400 hover:bg-white/10 hover:text-snow" title="Full screen">{full ? <Minimize2 size={18} /> : <Maximize2 size={18} />}</button>
              <Link to="/" className="rounded-xl p-2.5 text-zinc-400 hover:bg-white/10 hover:text-snow" title="Back to WorkHub"><X size={18} /></Link>
            </div>
          </div>
        </header>

        {/* KPIs */}
        <div className="stat-grid grid grid-cols-2 gap-4 lg:grid-cols-5">
          <Kpi label="Active projects" value={active.length} to="/projects" tone="text-snow" />
          <Kpi label="Open tasks" value={open.length} to="/issues" tone="text-emerald-300" />
          <Kpi label="Overdue" value={overdue.length} to="/issues" tone={overdue.length ? 'text-rose-400' : 'text-emerald-300'} alert={overdue.length > 0} />
          <Kpi label="Sessions ahead" value={upcoming.length} to="/workshops" tone="text-sun" />
          <Kpi label="Learners reached" value={learners} to="/workshops" tone="text-amber-300" />
        </div>

        <div className="grid flex-1 gap-4 xl:grid-cols-3">
          {/* heatmap */}
          <Glass className="xl:col-span-2">
            <Title right={<span className="flex items-center gap-2 text-[11px] text-zinc-500">quiet {[0, 1, 2, 3, 4].map((v) => <i key={v} className="h-3 w-3 rounded" style={{ background: heatColor(v) }} />)} overloaded</span>}>
              <span className="flex items-center gap-2"><Flame size={14} className="text-orange-400" /> Workload, next 14 days</span>
            </Title>
            <div tabIndex={0} role="region" aria-label="Workload, next 14 days" className="overflow-x-auto">
              <table className="w-full border-separate border-spacing-1">
                <thead>
                  <tr className="text-[10px] text-zinc-500">
                    <th className="w-40 text-left font-medium"><span className="sr-only">Person</span></th>
                    <th className="font-medium text-rose-400">Late</th>
                    {days.map((d, i) => (
                      <th key={i} className={`font-medium ${i === 0 ? 'text-brand-400' : ''} ${[0, 6].includes(d.getDay()) ? 'font-normal' : ''}`}>
                        {d.toLocaleDateString(undefined, { weekday: 'narrow' })}<br />{d.getDate()}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {heat.map(({ m, late, cells }) => (
                    <tr key={m.id}>
                      <td><Link to={`/issues?who=${m.id}`} className="flex items-center gap-2 text-sm hover:underline"><Avatar name={m.name} size="h-7 w-7" /><span className="truncate">{m.name}</span></Link></td>
                      <td><div className={`flex h-8 items-center justify-center rounded-md text-xs font-bold ${late ? 'animate-pulse bg-rose-500/30 text-rose-200' : 'bg-white/[0.03] text-zinc-500'}`}>{late || ''}</div></td>
                      {cells.map((v, i) => (
                        <td key={i}>
                          <div title={`${v} load`} className={`h-8 rounded-md transition-opacity ${i === 0 ? 'ring-1 ring-brand-400/60' : ''}`} style={{ background: heatColor(Math.min(v, 4)) }} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Glass>

          {/* next up */}
          <Glass className="flex flex-col">
            <Title>Next session</Title>
            {next ? (
              <div className="rounded-2xl border border-board-line bg-board-tint p-4">
                <Link to={`/workshops?open=${next.id}`} className="block text-lg font-semibold hover:underline">{next.title}</Link>
                <p className="mb-3 text-sm text-zinc-400">{next.location}, {memberName(next.trainerId)}, {next.participants} learners</p>
                <Countdown to={next.at} />
              </div>
            ) : <p className="text-sm text-zinc-500">No sessions scheduled.</p>}
            <div className="mt-6"><Title>Coming deadlines</Title></div>
            <ul className="space-y-2">
              {deadlines.map((d) => {
                const n = daysFromToday(d.due)
                return (
                  <li key={d.kind + d.id}><Link to={d.to} className="flex items-center gap-3 rounded-xl bg-white/[0.04] px-3 py-2 hover:bg-white/10">
                    <Avatar name={memberName(d.who)} size="h-7 w-7" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm">{d.title}</p>
                      <p className="text-[11px] text-zinc-500">{d.kind}</p>
                    </div>
                    <span className={`font-mono text-sm font-semibold ${n <= 1 ? 'text-amber-300' : 'text-zinc-300'}`}>{n === 0 ? 'TODAY' : `T-${n}d`}</span>
                  </Link></li>
                )
              })}
              {!deadlines.length && <p className="text-sm text-zinc-500">All clear.</p>}
            </ul>
          </Glass>

          {/* projects */}
          <Glass className="xl:col-span-2">
            <Title>Active projects</Title>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {active.map((p) => {
                const pt = tasks.filter((t) => t.projectId === p.id)
                const pct = pt.length ? Math.round((pt.filter((t) => t.status === 'Done').length / pt.length) * 100) : 0
                const n = daysFromToday(p.due)
                return <Link key={p.id} to={`/projects/${p.id}`} className="block rounded-xl hover:bg-white/[0.04]"><Ring pct={pct} label={p.name} sub={n === null ? p.client : n < 0 ? `${-n}d past due` : `${n} days left, ${p.client}`} /></Link>
              })}
              {!active.length && <p className="text-sm text-zinc-500">No active projects.</p>}
            </div>
          </Glass>

          {/* content pipeline */}
          <Glass>
            <Title>Content pipeline</Title>
            <div className="flex h-4 overflow-hidden rounded-full bg-white/5">
              {CONTENT_STAGES.map((s) => {
                const n = content.filter((c) => c.stage === s).length
                return n ? <div key={s} className="transition-opacity" style={{ flex: n, background: STAGE_COLOR[s] }} title={`${s}: ${n}`} /> : null
              })}
            </div>
            <div className="mt-4 grid grid-cols-5 gap-2 text-center">
              {CONTENT_STAGES.map((s) => (
                <Link key={s} to="/content?view=pipeline" className="block rounded-lg hover:bg-white/[0.04]">
                  <span className="block text-2xl font-bold" style={{ color: STAGE_COLOR[s] }}>{content.filter((c) => c.stage === s).length}</span>
                  <span className="block text-[10px] text-zinc-500">{s}</span>
                </Link>
              ))}
            </div>
          </Glass>
        </div>

        {/* ticker */}
        <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-black/50 py-3 backdrop-blur">
          <div className="mc-marquee flex w-max gap-12 whitespace-nowrap text-sm text-zinc-300">
            {[...ticker, ...ticker].map((t, i) => <span key={i}>{t}</span>)}
          </div>
        </div>
      </div>

      {/* celebration */}
      {win && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
          <div className="mc-pop rounded-3xl border border-amber-300/40 bg-zinc-950/80 px-10 py-8 text-center shadow-[0_0_80px_var(--color-amber-400)] backdrop-blur-xl">
            <Trophy size={44} className="mx-auto text-amber-300" />
            <p className="mt-3 text-sm text-amber-300">Mission accomplished</p>
            <p className="mt-2 text-3xl font-bold">{win.name}</p>
            <p className="mt-1 text-lg text-zinc-300">{win.text}</p>
          </div>
        </div>
      )}
    </main>
  )
}
