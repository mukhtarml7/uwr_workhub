import { ListChecks, GanttChart, Rocket, LayoutDashboard, FolderKanban, GraduationCap, FileText, Users, CalendarDays, Plug, CalendarClock, School, CalendarCheck, BarChart3, NotebookPen, TrendingUp, Megaphone, Zap } from 'lucide-react'

// Sidebar sections.
export const SECTIONS = [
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
    { to: '/daily', label: 'Daily report', icon: NotebookPen },
    { to: '/training-dashboard', label: 'Training dashboard', icon: BarChart3, roles: ['trainer', 'ops', 'admin'] },
    { to: '/students', label: 'Students', icon: School, roles: ['trainer', 'ops', 'admin'] },
    { to: '/sessions', label: 'Sessions', icon: CalendarCheck, roles: ['trainer', 'ops', 'admin'] },
    { to: '/availability', label: 'Availability', icon: CalendarClock },
  ] },
  { title: 'Growth', items: [
    { to: '/sales', label: 'Sales', icon: TrendingUp, growth: true },
    { to: '/marketing', label: 'Marketing', icon: Megaphone, growth: true },
  ] },
  { title: 'Organisation', items: [
    { to: '/team', label: 'Team', icon: Users },
    { to: '/automations', label: 'Automations', icon: Zap, roles: ['ops', 'admin'] },
    { to: '/integrations', label: 'Integrations', icon: Plug },
    { to: '/mission', label: 'Mission Control', icon: Rocket },
  ] },
]

export const NAV_ITEMS = SECTIONS.flatMap((s) => s.items)

export const pageMeta = (pathname) => {
  const hit = NAV_ITEMS.find((n) => (n.end ? pathname === n.to : pathname === n.to || pathname.startsWith(n.to + '/')))
  return hit ? { icon: hit.icon } : null
}

/** Whether a nav item is open to this person (the same rule for the sidebar and the search palette). */
export const canSee = (n, { myAccess, amTrainer, inGrowth }) =>
  n.growth ? inGrowth : !n.roles || n.roles.includes(myAccess) || (amTrainer && n.roles.includes('trainer'))
