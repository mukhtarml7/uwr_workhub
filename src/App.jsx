import { NavLink, Route, Routes } from 'react-router-dom'
import { LayoutDashboard, FolderKanban, GraduationCap, FileText, Users, CalendarDays, Plug, Bot } from 'lucide-react'
import ShinyText from './components/reactbits/ShinyText'
import Dashboard from './pages/Dashboard'
import Projects from './pages/Projects'
import ProjectDetail from './pages/ProjectDetail'
import Training from './pages/Training'
import Content from './pages/Content'
import Team from './pages/Team'
import CalendarPage from './pages/Calendar'
import Integrations from './pages/Integrations'

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/projects', label: 'Projects', icon: FolderKanban },
  { to: '/training', label: 'Training', icon: GraduationCap },
  { to: '/content', label: 'Content', icon: FileText },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays },
  { to: '/team', label: 'Team', icon: Users },
  { to: '/integrations', label: 'Integrations', icon: Plug },
]

export default function App() {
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
        <p className="mt-auto px-2 text-[11px] text-zinc-600">v0.1 · data saved in this browser</p>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <nav className="flex gap-1 overflow-x-auto border-b border-white/10 p-2 md:hidden">
          {NAV.map(({ to, label, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => `whitespace-nowrap rounded-lg px-3 py-1.5 text-sm ${isActive ? 'bg-brand-500/15 text-brand-400' : 'text-zinc-400'}`}>{label}</NavLink>
          ))}
        </nav>
        <main className="flex-1 overflow-y-auto p-6 lg:p-8">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/projects" element={<Projects />} />
            <Route path="/projects/:id" element={<ProjectDetail />} />
            <Route path="/training" element={<Training />} />
            <Route path="/content" element={<Content />} />
            <Route path="/calendar" element={<CalendarPage />} />
            <Route path="/team" element={<Team />} />
            <Route path="/integrations" element={<Integrations />} />
          </Routes>
        </main>
      </div>
    </div>
  )
}
