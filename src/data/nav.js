import { ListChecks, GanttChart, Rocket, LayoutDashboard, FolderKanban, GraduationCap, FileText, Users, CalendarDays, Plug, CalendarClock, School, CalendarCheck, BarChart3, NotebookPen, TrendingUp, Megaphone } from 'lucide-react'

// Sidebar sections. tone = the gradient used for the page's icon tile.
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
    { to: '/integrations', label: 'Integrations', icon: Plug },
    { to: '/mission', label: 'Mission Control', icon: Rocket },
  ] },
]

export const NAV_ITEMS = SECTIONS.flatMap((s) => s.items)

const TONES = {
  '/': 'from-indigo-500 to-violet-500', '/issues': 'from-sky-500 to-indigo-500', '/timeline': 'from-cyan-500 to-sky-600',
  '/projects': 'from-violet-500 to-fuchsia-500', '/training': 'from-emerald-500 to-teal-600', '/content': 'from-amber-500 to-orange-500',
  '/calendar': 'from-rose-500 to-pink-500', '/training-dashboard': 'from-indigo-500 to-sky-500', '/students': 'from-teal-500 to-emerald-600',
  '/sessions': 'from-sky-500 to-cyan-500', '/daily': 'from-violet-500 to-indigo-600', '/sales': 'from-emerald-500 to-sky-600', '/marketing': 'from-pink-500 to-orange-500', '/availability': 'from-lime-500 to-emerald-600', '/team': 'from-fuchsia-500 to-violet-600',
  '/integrations': 'from-slate-500 to-slate-700', '/mission': 'from-orange-500 to-rose-500',
}
export const pageMeta = (pathname) => {
  const hit = NAV_ITEMS.find((n) => (n.end ? pathname === n.to : pathname === n.to || pathname.startsWith(n.to + '/')))
  return hit ? { icon: hit.icon, tone: TONES[hit.to] ?? 'from-indigo-500 to-violet-500' } : null
}
