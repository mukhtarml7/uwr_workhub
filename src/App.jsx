import { NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { ListChecks, GanttChart, Plus, Search, Rocket, LogOut, X, Loader2, LayoutDashboard, FolderKanban, GraduationCap, FileText, Users, CalendarDays, Plug, Bot } from 'lucide-react'
import ShinyText from './components/reactbits/ShinyText'
import Dashboard from './pages/Dashboard'
import Projects from './pages/Projects'
import ProjectDetail from './pages/ProjectDetail'
import Training from './pages/Training'
import Content from './pages/Content'
import Team from './pages/Team'
import CalendarPage from './pages/Calendar'
import Integrations from './pages/Integrations'
import Mission from './pages/Mission'
import Issues from './pages/Issues'
import PortfolioTimeline from './pages/Timeline'
import IssueDrawer from './components/IssueDrawer'
import CreateIssue, { openCreate } from './components/CreateIssue'
import CommandPalette from './components/CommandPalette'
import { useStore } from './data/store'
import { logout } from './components/AuthGate'

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/issues', label: 'Issues', icon: ListChecks },
  { to: '/timeline', label: 'Timeline', icon: GanttChart },
  { to: '/projects', label: 'Projects', icon: FolderKanban },
  { to: '/training', label: 'Training', icon: GraduationCap },
  { to: '/content', label: 'Content', icon: FileText },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays },
  { to: '/team', label: 'Team', icon: Users },
  { to: '/integrations', label: 'Integrations', icon: Plug },
  { to: '/mission', label: 'Mission Control', icon: Rocket },
]

export default function App() {
  const { live, loading, error, clearError } = useStore()
  const { pathname } = useLocation()
  if (pathname === '/mission') return loading ? null : <Mission />
  return (
    <div className="flex h-full">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-white/10 bg-zinc-950 p-4 md:flex">
        <div className="mb-8 flex items-center gap-2 px-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-500/20 text-brand-400"><Bot size={20} /></span>
          <div className="leading-tight">
            <ShinyText text="UWR WorkHub" className="text-base font-semibold" color="#d4d4d8" shineColor="#5aa9ff" speed={3} delay={2} />
            <p className="text-[11px] text-zinc-500">Unique World Robotics</p>
          </div>
        </div>
        <div className="mb-4 flex gap-2">
          <button onClick={() => openCreate()} className="btn-primary flex-1 justify-center"><Plus size={16} /> Create</button>
          <button onClick={() => window.dispatchEvent(new Event('wh:palette'))} title="Search (Ctrl/Cmd+K)" className="btn border border-white/10 text-zinc-400 hover:bg-white/5"><Search size={16} /></button>
        </div>
        <nav className="flex flex-col gap-1">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to} to={to} end={end}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${isActive ? 'bg-brand-500/15 text-brand-400' : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-200'}`
              }
            >
              <Icon size={17} /> {label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto px-2">
          {live && <button onClick={logout} className="btn-ghost -ml-3 mb-2 text-zinc-400"><LogOut size={15} /> Log out</button>}
          <p className="text-[11px] text-zinc-600">v0.3 · {live ? 'live, shared with the team' : 'demo, saved in this browser'}</p>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <nav className="flex gap-1 overflow-x-auto border-b border-white/10 p-2 md:hidden">
          {NAV.map(({ to, label, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => `whitespace-nowrap rounded-lg px-3 py-1.5 text-sm ${isActive ? 'bg-brand-500/15 text-brand-400' : 'text-zinc-400'}`}>{label}</NavLink>
          ))}
        </nav>
        <main className="flex-1 overflow-y-auto p-6 lg:p-8">
          {error && (
            <div className="mb-4 flex items-start justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
              <span>{/schema cache|does not exist/i.test(error) ? 'WorkHub needs its database tables. Run supabase/schema.sql in Supabase.' : error}</span>
              <button onClick={clearError} aria-label="Dismiss"><X size={16} /></button>
            </div>
          )}
          {loading ? <div className="flex h-64 items-center justify-center text-zinc-500"><Loader2 className="animate-spin" /></div> : (
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/issues" element={<Issues />} />
            <Route path="/timeline" element={<PortfolioTimeline />} />
            <Route path="/projects" element={<Projects />} />
            <Route path="/projects/:id" element={<ProjectDetail />} />
            <Route path="/training" element={<Training />} />
            <Route path="/content" element={<Content />} />
            <Route path="/calendar" element={<CalendarPage />} />
            <Route path="/team" element={<Team />} />
            <Route path="/integrations" element={<Integrations />} />
          </Routes>
          )}
        </main>
        <IssueDrawer />
        <CreateIssue />
        <CommandPalette />
      </div>
    </div>
  )
}
