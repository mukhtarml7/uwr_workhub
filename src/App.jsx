import { NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { ChevronRight, Plus, Search, LogOut, X, Loader2, Bot, Sun, Moon, Monitor, ChevronsUpDown, Keyboard, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'
import ClickSpark from './components/reactbits/ClickSpark'
import { Avatar, EmptyState } from './components/ui'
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
import Daily from './pages/Daily'
import Sales from './pages/Sales'
import Marketing from './pages/Marketing'
import TrainingDashboard from './pages/TrainingDashboard'
import StudentReport from './pages/StudentReport'
import Integrations from './pages/Integrations'
import Automations from './pages/Automations'
import Mission from './pages/Mission'
import Meetings, { MeetingDetail } from './pages/Meetings'
import CourseLibrary, { CourseSheet } from './pages/CourseLibrary'
import Issues from './pages/Issues'
import PortfolioTimeline from './pages/Timeline'
import IssueDrawer from './components/IssueDrawer'
import CreateIssue, { openCreate } from './components/CreateIssue'
import CommandPalette from './components/CommandPalette'
import { useStore } from './data/store'
import { logout } from './components/AuthGate'
import Inbox from './components/Inbox'
import Shortcuts, { openShortcuts } from './components/Shortcuts'
import { getThemeChoice, setTheme } from './data/theme'
import { today } from './data/dates'

import { SECTIONS, canSee, navItemFor } from './data/nav'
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

const ROLE_LABEL = { admin: 'Admin', ops: 'Ops admin', trainer: 'Trainer', member: 'Member' }
const THEMES = [['light', Sun, 'Light'], ['dark', Moon, 'Dark'], ['system', Monitor, 'Auto']]

function ThemeSwitch() {
  const [choice, setChoice] = useState(getThemeChoice)
  useEffect(() => {
    const on = () => setChoice(getThemeChoice())
    window.addEventListener('wh-theme', on)
    return () => window.removeEventListener('wh-theme', on)
  }, [])
  return (
    <SegmentedControl label="Theme" size="sm" layout="fill" value={choice} onChange={setTheme}>
      {THEMES.map(([k, Icon, label]) => <SegmentedControlItem key={k} value={k} label={label} icon={<Icon size={13} />} />)}
    </SegmentedControl>
  )
}

function UserMenu({ compact = false, up = false }) {
  const { me, memberName, live, myAccess, amTrainer, amOwner } = useStore()
  const [open, setOpen] = useState(false)
  const name = me ? memberName(me) : 'You'
  return (
    <div className="relative">
      <button onClick={() => setOpen((o) => !o)} className={`flex w-full items-center gap-2.5 rounded-lg p-1.5 text-left text-sm text-zinc-300 transition hover:bg-white/[0.06] ${compact ? 'justify-center' : ''}`}>
        <Avatar name={name} size="h-8 w-8" />
        {!compact && <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-[13px] font-medium text-zinc-100">{name}</span>
          <span className="block text-[11px] text-zinc-500">{amOwner ? 'Owner' : ROLE_LABEL[myAccess] ?? 'Member'}{amTrainer && myAccess !== 'trainer' ? ', also trains' : ''}</span>
        </span>}
        {!compact && <ChevronsUpDown size={14} className="text-zinc-500" />}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className={`anim-pop panel absolute z-50 w-60 p-1.5 shadow-xl ${up ? 'bottom-12 left-0' : 'right-0 top-11'}`}>
            <p className="px-2.5 py-2 text-xs text-zinc-500">{live ? 'Live workspace, shared with the team' : 'Demo data, saved in this browser'}</p>
            <div className="px-1.5 pb-1.5"><ThemeSwitch /></div>
            <button onClick={() => { setOpen(false); openShortcuts() }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-sm text-zinc-300 hover:bg-white/[0.06]"><Keyboard size={15} /> Keyboard shortcuts <kbd className="ml-auto rounded border border-zinc-700 px-1.5 font-sans text-[10px] text-zinc-500">?</kbd></button>
            {live && <button onClick={logout} className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-sm text-zinc-300 hover:bg-white/[0.06]"><LogOut size={15} /> Log out</button>}
          </div>
        </>
      )}
    </div>
  )
}

export default function App() {
  const { loading, error, clearError, projects, myAccess, isOps, amTrainer, inGrowth, myTeam, me, tasks, sessions, leads, previewing, stopPreview, memberName, members } = useStore()
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('wh-nav') === 'mini')
  const allowed = (n) => canSee(n, { myAccess, amTrainer, inGrowth, myTeam })
  const { pathname } = useLocation()
  const hit = navItemFor(pathname)
  const closed = !!hit && hit.to !== '/' && !allowed(hit)
  if (pathname === '/mission' && !closed) return loading ? null : <Mission />
  const [section, page] = titleFor(pathname, projects)
  const isMac = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform)
  const t0 = today()
  const counts = {
    '/issues': tasks.filter((t) => t.assigneeId === me && t.status !== 'Done').length,
    '/sessions': sessions.filter((s) => s.trainerId === me && s.status === 'Scheduled' && s.date <= t0).length,
    '/sales': inGrowth ? leads.filter((l) => !['Paid', 'Active', 'Lost'].includes(l.status) && ((l.nextFollowUp && l.nextFollowUp <= t0) || (l.status === 'New' && l.enquiryDate < t0))).length : 0,
  }
  const toggleNav = () => setCollapsed((c) => { localStorage.setItem('wh-nav', c ? 'full' : 'mini'); return !c })
  return (
    <ClickSpark sparkColor={['#d9563f', '#ef8b7b']} sparkCount={8} sparkRadius={18} sparkSize={8} duration={360}>
    <div className="flex h-full">
      <aside className={`sidebar theme-dark relative hidden shrink-0 print:!hidden flex-col md:flex ${collapsed ? 'nav-mini w-[68px]' : 'w-[248px]'}`}>
                <div className={`relative flex h-16 items-center gap-2.5 ${collapsed ? 'justify-center px-2' : 'px-4'}`}>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-brand-500 text-on-brand"><Bot size={18} /></span>
          {!collapsed && <div className="min-w-0 flex-1 leading-tight">
            <p className="text-sm font-semibold tracking-tight text-zinc-100">WorkHub</p>
            <p className="truncate text-[11px] text-zinc-500">Unique World Robotics</p>
          </div>}
          {!collapsed && <button onClick={toggleNav} title="Collapse sidebar" className="rounded-md p-1 text-zinc-500 transition hover:bg-white/[0.06] hover:text-zinc-200"><PanelLeftClose size={16} /></button>}
        </div>
        {collapsed && <button onClick={toggleNav} title="Expand sidebar" className="mx-auto mb-1 rounded-md p-1.5 text-zinc-500 transition hover:bg-white/[0.06] hover:text-zinc-200"><PanelLeftOpen size={16} /></button>}
        <nav className={`relative flex-1 overflow-y-auto py-2 ${collapsed ? 'px-2' : 'px-3'}`}>
          {SECTIONS.map((sec) => {
            const items = sec.items.filter(allowed)
            if (!items.length) return null
            return (
            <div key={sec.title || 'main'} className="mb-4">
              {sec.title && (collapsed
                ? <div className="mx-2 mb-2 border-t border-zinc-700/70" />
                : <p className="mb-1 px-2.5 text-xs text-zinc-500">{sec.title}</p>)}
              {items.map(({ to, label, icon: Icon, end }) => (
                <NavLink
                  key={to} to={to} end={end} title={collapsed ? label : undefined}
                  className={`nav-item group relative flex h-9 items-center gap-2.5 rounded-md text-[13px] ${collapsed ? 'justify-center' : 'px-2.5'}`}
                >
                  {({ isActive }) => (<>
                    <Icon size={17} />
                    {!collapsed && <span className="flex-1 truncate">{label}</span>}
                    {counts[to] > 0 && (collapsed
                      ? <span className="absolute -right-0.5 -top-0.5 rounded-full bg-brand-500 px-1 text-[10px] font-medium tabular-nums text-on-brand">{counts[to]}</span>
                      : <span className={`rounded-full px-1.5 text-[11px] font-medium tabular-nums ${isActive ? 'bg-brand-500 text-on-brand' : 'bg-white/[0.08] text-zinc-300'}`}>{counts[to]}</span>)}
                  </>)}
                </NavLink>
              ))}
            </div>
            )
          })}
        </nav>
        <div className={`relative border-t border-white/[0.08] ${collapsed ? 'p-2' : 'p-3'}`}>
          <UserMenu compact={collapsed} up />
          {!collapsed && <div className="mt-2 flex items-center justify-between px-1.5 text-[11px] text-zinc-500">
            <span>v2.3.2</span>
            <button onClick={openShortcuts} className="flex items-center gap-1 hover:text-zinc-300"><Keyboard size={12} /> Shortcuts</button>
          </div>}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="relative z-30 flex h-16 print:hidden shrink-0 items-center gap-3 border-b border-zinc-700 bg-zinc-950 px-4 lg:px-7">
          <div className="flex min-w-0 items-center gap-2 text-sm">
            <span className={page ? 'text-zinc-500' : 'font-medium text-zinc-200'}>{section}</span>
            {page && <><ChevronRight size={14} className="text-zinc-600" /><span className="truncate font-medium text-zinc-200">{page}</span></>}
          </div>
          <div className="ml-auto flex items-center gap-1.5">
            <button onClick={() => window.dispatchEvent(new Event('wh:palette'))}
              className="hidden h-9 w-64 items-center gap-2 rounded-md bg-zinc-900 px-3 text-sm text-zinc-500 shadow-[var(--shadow-stock)] transition-colors hover:text-zinc-300 sm:flex lg:w-80">
              <Search size={15} /> Search or jump to…
              <kbd className="ml-auto rounded border border-zinc-700 px-1.5 font-sans text-[10px] text-zinc-500">{isMac ? '⌘' : 'Ctrl'} K</kbd>
            </button>
            <Inbox />
            <span className="ml-1"><Button variant="primary" label="Create" icon={<Plus size={16} />} onClick={() => openCreate()} /></span>
            <div className="md:hidden"><UserMenu compact /></div>
          </div>
        </header>
        <nav className="flex gap-1 overflow-x-auto border-b border-white/[0.06] p-2 md:hidden print:hidden">
          {NAV.filter(allowed).map(({ to, label, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => `whitespace-nowrap rounded-md px-3 py-1.5 text-sm ${isActive ? 'bg-white/[0.06] text-zinc-100' : 'text-zinc-400'}`}>{label}</NavLink>
          ))}
        </nav>
        <main className="flex-1 overflow-y-auto">
          <div key={pathname} className="anim-page mx-auto w-full max-w-[1600px] p-5 lg:p-8">
          {error && (
            <div className="mb-4 flex items-start justify-between gap-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
              <span>{error}</span>
              <button onClick={clearError} aria-label="Dismiss"><X size={16} /></button>
            </div>
          )}
          {previewing && (
            <div role="status" className="mb-4 flex flex-wrap print:hidden items-center justify-between gap-3 rounded-lg border border-brand-500/40 bg-brand-500/10 px-4 py-3 text-sm text-zinc-200">
              <span><strong>Previewing as {memberName(previewing)}</strong>, {members.find((m) => m.id === previewing)?.team || 'no team'}. This is what they see. Changes are switched off.</span>
              <button onClick={stopPreview} className="btn-primary h-8 px-3 text-xs">Exit preview</button>
            </div>
          )}
          {loading ? <div className="flex h-64 items-center justify-center text-zinc-500"><Loader2 className="animate-spin" /></div> : closed ? (
            <EmptyState text={`${hit.label} is not part of ${previewing ? `${memberName(previewing)}'s` : 'your'} WorkHub. Ask an admin if you need it.`} />
          ) : (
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
            <Route path="/daily" element={<Daily />} />
            <Route path="/sales" element={<Sales />} />
            <Route path="/marketing" element={<Marketing />} />
            <Route path="/training-dashboard" element={<TrainingDashboard />} />
            <Route path="/team" element={<Team />} />
            <Route path="/meetings" element={<Meetings />} />
            <Route path="/meetings/:id" element={<MeetingDetail />} />
            <Route path="/courses" element={<CourseLibrary />} />
            <Route path="/courses/:id" element={<CourseSheet />} />
            <Route path="/integrations" element={<Integrations />} />
            <Route path="/automations" element={isOps ? <Automations /> : <Dashboard />} />
          </Routes>
          )}
          </div>
        </main>
        <IssueDrawer />
        <CreateIssue />
        <CommandPalette />
        <Shortcuts />
      </div>
    </div>
    </ClickSpark>
  )
}
