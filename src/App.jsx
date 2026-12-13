import { NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { ChevronRight, ListChecks, GanttChart, Plus, Search, Rocket, LogOut, X, Loader2, LayoutDashboard, FolderKanban, GraduationCap, FileText, Users, CalendarDays, Plug, Bot, CalendarClock, School, CalendarCheck, BarChart3 } from 'lucide-react'
import { useState } from 'react'
import { Avatar } from './components/ui'
import Dashboard from './pages/Dashboard'
import Projects from './pages/Projects'
import ProjectDetail from './pages/ProjectDetail'
import Training from './pages/Training'
import Content from './pages/Content'
import Team from './pages/Team'
import CalendarPage from './pages/Calendar'
import Availability from './pages/Availability'
import Students from './pages/Students'
import StudentDetail from './pages/StudentDetail'
import Sessions from './pages/Sessions'
import TrainingDashboard from './pages/TrainingDashboard'
import StudentReport from './pages/StudentReport'
import Integrations from './pages/Integrations'
import Mission from './pages/Mission'
import Issues from './pages/Issues'
import PortfolioTimeline from './pages/Timeline'
import IssueDrawer from './components/IssueDrawer'
import CreateIssue, { openCreate } from './components/CreateIssue'
import CommandPalette from './components/CommandPalette'
import { useStore } from './data/store'
import { logout } from './components/AuthGate'

const SECTIONS = [
  { title: '', items: [
    { to: '/', label: 'Home', icon: LayoutDashboard, end: true },
    { to: '/issues', label: 'Issues', icon: ListChecks },
    { to: '/timeline', label: 'Timeline', icon: GanttChart },
    { to: '/projects', label: 'Projects', icon: FolderKanban },
  ] },
  { title: 'Delivery', items: [
    { to: '/training', label: 'Training', icon: GraduationCap },
    { to: '/content', label: 'Content', icon: FileText },
    { to: '/calendar', label: 'Calendar', icon: CalendarDays },
    { to: '/training-dashboard', label: 'Training dashboard', icon: BarChart3, roles: ['trainer', 'ops', 'admin'] },
    { to: '/students', label: 'Students', icon: School, roles: ['trainer', 'ops', 'admin'] },
    { to: '/sessions', label: 'Sessions', icon: CalendarCheck, roles: ['trainer', 'ops', 'admin'] },
    { to: '/availability', label: 'Availability', icon: CalendarClock },
  ] },
  { title: 'Organisation', items: [
    { to: '/team', label: 'Team', icon: Users },
    { to: '/integrations', label: 'Integrations', icon: Plug },
    { to: '/mission', label: 'Mission Control', icon: Rocket },
  ] },
]
const NAV = SECTIONS.flatMap((s) => s.items)

const titleFor = (pathname, projects) => {
  if (pathname.startsWith('/projects/')) {
    const p = projects.find((x) => x.id === pathname.split('/')[2])
    return ['Projects', p?.name]
  }
  if (pathname.startsWith('/students/')) return ['Students', pathname.endsWith('/report') ? 'Report' : 'Student']
  const hit = NAV.find((n) => (n.end ? pathname === n.to : (pathname === n.to || pathname.startsWith(n.to + '/'))))
  return [hit?.label ?? 'WorkHub']
}

function UserMenu() {
  const { me, memberName, live } = useStore()
  const [open, setOpen] = useState(false)
  const name = me ? memberName(me) : 'You'
  return (
    <div className="relative">
      <button onClick={() => setOpen((o) => !o)} className="flex items-center gap-2 rounded-lg p-1 pr-2 text-sm text-zinc-300 transition hover:bg-white/[0.06]">
        <Avatar name={name} size="h-7 w-7" />
        <span className="hidden max-w-28 truncate lg:block">{name}</span>
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="anim-pop panel absolute right-0 top-11 z-50 w-56 p-1.5">
            <p className="px-2.5 py-2 text-xs text-zinc-500">{live ? 'Live workspace, shared with the team' : 'Demo data, saved in this browser'}</p>
            {live && <button onClick={logout} className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-sm text-zinc-300 hover:bg-white/[0.06]"><LogOut size={15} /> Log out</button>}
          </div>
        </>
      )}
    </div>
  )
}

export default function App() {
  const { loading, error, clearError, projects, myAccess } = useStore()
  const allowed = (n) => !n.roles || n.roles.includes(myAccess)
  const { pathname } = useLocation()
  if (pathname === '/mission') return loading ? null : <Mission />
  const [section, page] = titleFor(pathname, projects)
  const isMac = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform)
  return (
    <div className="flex h-full">
      <aside className="hidden w-[232px] shrink-0 flex-col border-r border-zinc-700/70 bg-zinc-900 md:flex">
        <div className="flex h-14 items-center gap-2.5 px-4">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-brand-400 to-brand-600 text-snow shadow-[0_4px_14px_-4px_rgb(99_130_246/0.7)]"><Bot size={17} /></span>
          <div className="leading-tight">
            <p className="text-sm font-semibold tracking-tight text-zinc-100">WorkHub</p>
            <p className="text-[11px] text-zinc-500">Unique World Robotics</p>
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 py-2">
          {SECTIONS.map((sec) => (
            <div key={sec.title || 'main'} className="mb-4">
              {sec.title && <p className="mb-1 px-2.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-zinc-600">{sec.title}</p>}
              {sec.items.filter(allowed).map(({ to, label, icon: Icon, end }) => (
                <NavLink
                  key={to} to={to} end={end}
                  className={({ isActive }) =>
                    `group relative flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[13px] transition duration-150 ${isActive ? 'bg-white/[0.06] font-medium text-zinc-100' : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'}`
                  }
                >
                  {({ isActive }) => (<>
                    <span className={`absolute -left-3 h-4 w-[3px] rounded-r-full bg-brand-500 transition-opacity ${isActive ? 'opacity-100' : 'opacity-0'}`} />
                    <Icon size={16} className={isActive ? 'text-brand-400' : 'text-zinc-500 group-hover:text-zinc-300'} /> {label}
                  </>)}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <p className="px-5 pb-4 text-[11px] text-zinc-600">v0.8</p>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-zinc-700/70 bg-zinc-900/85 px-4 backdrop-blur lg:px-6">
          <div className="flex min-w-0 items-center gap-2 text-sm">
            <span className={page ? 'text-zinc-500' : 'font-medium text-zinc-200'}>{section}</span>
            {page && <><ChevronRight size={14} className="text-zinc-600" /><span className="truncate font-medium text-zinc-200">{page}</span></>}
          </div>
          <div className="ml-auto flex items-center gap-2">
            <button onClick={() => window.dispatchEvent(new Event('wh:palette'))}
              className="hidden h-9 w-72 items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-500 transition hover:border-white/15 hover:text-zinc-300 sm:flex">
              <Search size={15} /> Search issues, projects…
              <kbd className="ml-auto rounded border border-white/10 px-1.5 font-sans text-[10px] text-zinc-500">{isMac ? '⌘' : 'Ctrl'} K</kbd>
            </button>
            <button onClick={() => openCreate()} className="btn-primary"><Plus size={16} /> Create</button>
            <UserMenu />
          </div>
        </header>
        <nav className="flex gap-1 overflow-x-auto border-b border-white/[0.06] p-2 md:hidden">
          {NAV.filter(allowed).map(({ to, label, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => `whitespace-nowrap rounded-md px-3 py-1.5 text-sm ${isActive ? 'bg-white/[0.06] text-zinc-100' : 'text-zinc-400'}`}>{label}</NavLink>
          ))}
        </nav>
        <main className="flex-1 overflow-y-auto">
          <div key={pathname} className="anim-page mx-auto w-full max-w-[1600px] p-5 lg:p-8">
          {error && (
            <div className="mb-4 flex items-start justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
              <span>{error}</span>
              <button onClick={clearError} aria-label="Dismiss"><X size={16} /></button>
            </div>
          )}
          {loading ? <div className="flex h-64 items-center justify-center text-zinc-500"><Loader2 className="animate-spin" /></div> : (
          <Routes>            <Route path="/" element={<Dashboard />} />
            <Route path="/issues" element={<Issues />} />
            <Route path="/timeline" element={<PortfolioTimeline />} />
            <Route path="/projects" element={<Projects />} />
            <Route path="/projects/:id" element={<ProjectDetail />} />
            <Route path="/training" element={<Training />} />
            <Route path="/content" element={<Content />} />
            <Route path="/calendar" element={<CalendarPage />} />
            <Route path="/availability" element={<Availability />} />
            <Route path="/students" element={<Students />} />
            <Route path="/students/:id" element={<StudentDetail />} />
            <Route path="/students/:id/report" element={<StudentReport />} />
            <Route path="/sessions" element={<Sessions />} />
            <Route path="/training-dashboard" element={<TrainingDashboard />} />
            <Route path="/team" element={<Team />} />
            <Route path="/integrations" element={<Integrations />} />
          </Routes>
          )}
          </div>
        </main>
        <IssueDrawer />
        <CreateIssue />
        <CommandPalette />
      </div>
    </div>
  )
}
