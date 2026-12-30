import { isHead, teamsOf } from './teams'
import { mayRequest } from './requests'
import { AREAS, levelOf, mayWork } from './areas'
import { Boxes, Building2, ListChecks, GanttChart, Rocket, LayoutDashboard, FolderKanban, GraduationCap, FileText, Users, CalendarDays, Plug, CalendarClock, School, CalendarCheck, BarChart3, NotebookPen, TrendingUp, Megaphone, Zap, UsersRound, BookOpenText, Route, Trophy, KeyRound, MessageSquarePlus, Gauge } from 'lucide-react'

/** The left menu: pages on their own, then groups that open and close. */
export const TOP = [
  { to: '/', label: 'Home', icon: LayoutDashboard, end: true },
  { to: '/daily', label: 'My day', icon: NotebookPen },
  { to: '/performance', label: 'Performance', icon: Gauge, growth: true },
]
export const GROUPS = [
  { key: 'work', title: 'Work', icon: FolderKanban, items: [
    { to: '/projects', label: 'Projects', icon: FolderKanban, area: 'projects' },
    // Not in the menu: tasks live inside their project. Projects, Home and alerts lead here.
    { to: '/issues', label: 'All tasks', icon: ListChecks, hidden: true },
    { to: '/timeline', label: 'Timeline', icon: GanttChart },
    { to: '/meetings', label: 'Meetings', icon: UsersRound },
    { to: '/calendar', label: 'Calendar', icon: CalendarDays },
  ] },
  { key: 'classes', title: 'Classes', icon: School, items: [
    { to: '/sessions', label: 'Sessions', icon: CalendarCheck, area: 'classes' },
    { to: '/students', label: 'Students', icon: School, students: true },
    { to: '/availability', label: 'Availability', icon: CalendarClock, delivery: true },
    { to: '/class-overview', label: 'Class overview', icon: BarChart3, area: 'classes' },
  ] },
  { key: 'programs', title: 'Programs', icon: Trophy, items: [
    { to: '/year-long', label: 'Year-long', icon: Route, area: 'yearlong' },
    { to: '/batches', label: 'Batches', icon: Boxes, area: 'classes' },
    { to: '/workshops', label: 'Workshops', icon: GraduationCap, area: 'workshops' },
    { to: '/competitions', label: 'Competitions', icon: Trophy, area: 'competitions' },
    { to: '/schools', label: 'Schools', icon: Building2, area: 'schools' },
  ] },
  { key: 'teaching', title: 'Courses and content', icon: BookOpenText, items: [
    { to: '/courses', label: 'Courses', icon: BookOpenText, area: 'courses' },
    { to: '/content', label: 'Content', icon: FileText, area: 'content' },
  ] },
  { key: 'growth', title: 'Sales, marketing', icon: TrendingUp, items: [
    { to: '/sales', label: 'Sales', icon: TrendingUp, area: 'sales' },
    { to: '/marketing', label: 'Marketing', icon: Megaphone, area: 'marketing' },
  ] },
  { key: 'admin', title: 'Team, settings', icon: Users, items: [
    { to: '/team', label: 'Team', icon: Users },
    { to: '/access', label: 'Access', icon: KeyRound, owner: true },
    { to: '/requests', label: 'Requests', icon: MessageSquarePlus, heads: true },
    { to: '/automations', label: 'Automations', icon: Zap, roles: ['ops', 'admin'] },
    { to: '/integrations', label: 'Integrations', icon: Plug },
    { to: '/mission', label: 'Mission Control', icon: Rocket, roles: ['ops', 'admin'] },
  ] },
]

export const NAV_ITEMS = [...TOP, ...GROUPS.flatMap((g) => g.items)]

export const pageMeta = (pathname) => {
  const hit = NAV_ITEMS.find((n) => (n.end ? pathname === n.to : pathname === n.to || pathname.startsWith(n.to + '/')))
  return hit ? { icon: hit.icon, to: hit.to } : null
}

// People on these teams work on growth, not delivery.
export const GROWTH_TEAMS = ['Sales', 'Marketing']

/** Whoever has trainers under them: the owner, the head of training, and a manager of a trainer. */
export const leadsTrainers = (m) => !!m && (!!m.isOwner || !!m.leadsTrainer || (m.access === 'ops' && isHead(m)))
/** Whether a page is open to someone (the same rule for the sidebar, the search palette and page guards). Takes a row of members. */
export const canSee = (n, m) => {
  if (n.area) return levelOf(m, n.area) !== 'none'
  if (n.heads) return mayRequest(m)
  // Trainers read their own, and whoever leads trainers reads theirs. Mirrors wh_can_rate.
  if (n.growth) return !!m && (m.access === 'trainer' || !!m.isTrainer || leadsTrainers(m))
  if (n.owner) return !!m?.isOwner
  // Student records: whoever teaches, or registers students for a year plan or a competition.
  if (n.students) return levelOf(m, 'classes') !== 'none' || levelOf(m, 'yearlong') !== 'none' || mayWork(levelOf(m, 'competitions'))
  if (n.roles) return n.roles.includes(m?.access)
  if (n.delivery) return ['ops', 'admin', 'trainer'].includes(m?.access) || !!m?.isTrainer || teamsOf(m).some((t) => ['Operations', 'Technical'].includes(t))
  return true
}

/**
 * The few pages each person keeps up front in the sidebar, in order. Everything else they can open
 * sits under a closed "More" section (Mukhtar, Dec 27: "too much, need to simplify").
 */
export const pinnedFor = (who) => {
  const pins = mainPins(who)
  if (who.myAccess === 'admin') return pins
  // Someone who also works for Sales or Marketing, or was put in charge of an area, gets that page up front too.
  const also = AREAS.filter((a) => mayWork(who.myself?.areas?.[a.key]) || (GROWTH_TEAMS.map((t) => t.toLowerCase()).includes(a.key) && who.myTeams?.includes(a.label))).map((a) => a.to).filter((p) => !pins.includes(p))
  return [...pins.slice(0, 2), ...also, ...pins.slice(2), ...(mayRequest(who.myself) ? ['/requests'] : [])]
}
const mainPins = ({ myAccess, amTrainer, myTeam, isContent }) => {
  if (myAccess === 'ops') return ['/', '/daily', '/performance', '/issues', '/projects', '/meetings', '/sessions', '/students', '/schools', '/year-long', '/competitions', '/courses', '/content', '/team']
  if (myAccess === 'admin') return ['/', '/daily', '/performance', '/issues', '/projects', '/meetings', '/sessions', '/students', '/schools', '/year-long', '/competitions', '/courses', '/sales', '/marketing', '/team', '/access', '/requests']
  if (isContent) return ['/', '/daily', '/performance', '/content', '/projects', '/courses', '/issues', ...(amTrainer ? ['/sessions', '/students', '/schools', '/availability'] : [])]
  if (GROWTH_TEAMS.includes(myTeam)) {
    // Someone in Sales or Marketing who also trains keeps their team page first, then their classes.
    return ['/', '/daily', '/performance', `/${myTeam.toLowerCase()}`, '/courses', '/meetings', '/issues', ...(amTrainer ? ['/sessions', '/schools', '/availability'] : [])]
  }
  if (amTrainer || myAccess === 'trainer') return ['/', '/daily', '/performance', '/sessions', '/students', '/schools', '/competitions', '/availability', '/issues']
  return ['/', '/issues', '/projects', '/daily', '/meetings']
}

/** The nav item a path belongs to, for guarding pages someone opens by link. */
export const navItemFor = (pathname) => NAV_ITEMS.find((n) => (n.end ? pathname === n.to : pathname === n.to || pathname.startsWith(n.to + '/')))
