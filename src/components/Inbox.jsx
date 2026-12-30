import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Bell, AlertTriangle, CalendarCheck, MessageSquare, MessageSquareText, Clock, CheckCheck, History, NotebookPen, Zap, PhoneCall, Banknote, FileText, Megaphone } from 'lucide-react'
import { useStore } from '../data/store'
import { today, addDaysIso, fmtDate, mondayOf } from '../data/dates'
import { blockerOf } from '../data/daily'
import { reportLate, takes } from '../data/training'
import { isUnmarked } from '../data/practices'
import { trialOf } from '../data/trials'
import { dayItems, dayOf, latestList } from '../data/todos'
import { progress } from '../data/outline'
import { canSee, navItemFor } from '../data/nav'
import { Modal } from './ui'

const SEEN = 'wh-inbox-seen'
const ago = (iso) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m}m ago`
  if (m < 1440) return `${Math.round(m / 60)}h ago`
  return `${Math.round(m / 1440)}d ago`
}

/** Everything that needs me, worked out from the data, plus alerts sent by automations. */
export function useInbox() {
  const { me, tasks, comments, activity, sessions, trials = [], practices = [], competitions = [], students, memberName, issueKey, dailyReports = [], todoLists = [], dayLists = [], asks = [], isOps, can, amTrainer, leads = [], teamReports = [], campaigns = [], myTeam, myTeams = [], notifications = [] } = useStore()
  return useMemo(() => {
    if (!me) return { needs: [], updates: [] }
    const t0 = today(), t1 = addDaysIso(t0, 1)
    const mine = tasks.filter((t) => t.assigneeId === me && t.status !== 'Done')
    const studentName = (id) => students.find((s) => s.id === id)?.name ?? 'Student'
    const needs = [
      ...mine.filter((t) => t.due && t.due < t0).map((t) => ({ id: 'o' + t.id, icon: AlertTriangle, tone: 'text-rose-400', title: t.title, meta: `${issueKey(t)} overdue since ${fmtDate(t.due)}`, issue: t.id })),
      ...mine.filter((t) => t.due === t0 || t.due === t1).map((t) => ({ id: 'd' + t.id, icon: Clock, tone: 'text-amber-400', title: t.title, meta: `${issueKey(t)} due ${t.due === t0 ? 'today' : 'tomorrow'}`, issue: t.id })),
      ...sessions.filter((s) => takes(s, me) && s.date === t0 && s.status === 'Scheduled' && !reportLate(s)).sort((a, b) => a.start.localeCompare(b.start))
        .map((s) => ({ id: 's' + s.id, icon: CalendarCheck, tone: 'text-sky-400', title: `${studentName(s.studentId)} at ${s.start}`, meta: `Session today${s.location ? `, ${s.location}` : ''}`, to: `/sessions?open=${s.id}` })),
      ...sessions.filter((s) => s.trainerId === me && reportLate(s))
        .map((s) => ({ id: 'f' + s.id, icon: MessageSquareText, tone: 'text-violet-400', title: `Fill in the class report for ${studentName(s.studentId)}`, meta: `Session on ${fmtDate(s.date)}`, to: `/sessions?open=${s.id}` })),
      ...(can('classes') ? trials.filter((t) => t.status === 'Requested') : []).map((t) => ({ id: 'tq' + t.id, icon: CalendarCheck, tone: 'text-amber-400', title: `Book a trial for ${t.childName}`, meta: `Asked by ${memberName(t.requestedBy)}`, to: `/sessions?open=${t.id}` })),
      ...trials.filter((t) => t.trainerId === me && t.status === 'Booked' && (t.date === t0 || reportLate(t)))
        .map((t) => (reportLate(t)
          ? { id: 'tf' + t.id, icon: MessageSquareText, tone: 'text-violet-400', title: `Fill in the trial report for ${t.childName}`, meta: `Trial on ${fmtDate(t.date)}`, to: `/sessions?open=${t.id}` }
          : { id: 'tt' + t.id, icon: CalendarCheck, tone: 'text-sky-400', title: `Trial with ${t.childName} at ${t.start}`, meta: `Today${t.location ? `, ${t.location}` : ''}`, to: `/sessions?open=${t.id}` })),
      ...practices.filter((p) => takes(p, me) && p.status === 'Scheduled' && p.date <= t0).map((p) => { const name = competitions.find((c) => c.id === p.competitionId)?.name ?? 'Competition'; return isUnmarked(p)
        ? { id: 'pm' + p.id, icon: MessageSquareText, tone: 'text-violet-400', title: `Mark who came to the ${name} training`, meta: `Training on ${fmtDate(p.date)}`, to: `/sessions?practice=${p.id}` }
        : { id: 'pt' + p.id, icon: CalendarCheck, tone: 'text-sky-400', title: `${name} training at ${p.start}`, meta: `Today${p.location ? `, ${p.location}` : ''}`, to: `/sessions?practice=${p.id}` } }),
      ...leads.filter((l) => l.ownerId === me && l.status === 'Trial done' && trialOf(trials, l.id)?.status === 'Done')
        .map((l) => ({ id: 'tc' + l.id, icon: PhoneCall, tone: 'text-emerald-400', title: `Call ${l.parentName} about the trial`, meta: `By ${fmtDate(l.nextFollowUp)}`, to: `/sales?lead=${l.id}` })),
    ]
    asks.filter((a) => a.memberId === me && !a.doneAt).forEach((a) => needs.push({ id: 'ask' + a.id, icon: NotebookPen, tone: a.due && a.due < t0 ? 'text-rose-400' : 'text-violet-400', title: a.title, meta: `From ${memberName(a.fromId)}${a.due ? `, ${a.due < t0 ? 'was due' : 'due'} ${fmtDate(a.due)}` : ''}`, to: `/daily?show=${a.id}` }))
    // My day: to-dos for today. Others' reports are only here if I may read them.
    const weekday = ![0, 6].includes(new Date().getDay())
    const plan = dayItems(todoLists, me, t0), done = plan.filter((x) => x.done).length, left = plan.length - done
    const list = latestList(todoLists, me), open = list ? progress(list.lines) : { total: 0, done: 0 }
    if (left > 0) needs.push({ id: 'todo' + t0, icon: NotebookPen, tone: 'text-violet-400', title: `${left} to-do${left > 1 ? 's' : ''} for today`, meta: done ? `${done} finished so far today` : 'On your to-do list', to: '/daily' })
    else if (amTrainer && weekday && !done && open.total === open.done) needs.push({ id: 'plan' + t0, icon: NotebookPen, tone: 'text-violet-400', title: 'Plan your day', meta: 'Add your to-dos in My day', to: '/daily' })
    dailyReports.filter((r) => r.memberId !== me && r.submittedAt && blockerOf(r) && !r.reviewedAt && r.date >= addDaysIso(t0, -3))
      .forEach((r) => needs.push({ id: 'blk' + r.id, icon: AlertTriangle, tone: 'text-rose-400', title: `Blocker from ${memberName(r.memberId)}`, meta: blockerOf(r).slice(0, 90), to: `/daily?view=team&date=${r.date}&show=${r.memberId}` }))
    // Sales & Marketing
    const openLead = (l) => !['Paid', 'Active', 'Lost'].includes(l.status)
    const myCalls = leads.filter((l) => l.ownerId === me && openLead(l) && l.nextFollowUp && l.nextFollowUp <= t0)
    if (myCalls.length) needs.push({ id: 'calls' + t0, icon: PhoneCall, tone: 'text-emerald-400', title: `${myCalls.length} lead${myCalls.length > 1 ? 's' : ''} to follow up today`, meta: myCalls.slice(0, 3).map((l) => l.parentName).join(', '), to: '/sales' })
    if (myTeams.includes('Sales') || isOps) {
      const fresh = leads.filter((l) => l.status === 'New' && l.enquiryDate < t0)
      if (fresh.length) needs.push({ id: 'fresh' + t0 + fresh.length, icon: AlertTriangle, tone: 'text-rose-400', title: `${fresh.length} enquir${fresh.length > 1 ? 'ies' : 'y'} not contacted in 24 hours`, meta: 'First call within 24 hours', to: '/sales' })
    }
    if (isOps) {
      leads.filter((l) => l.status === 'Enrolled - unpaid' && l.unpaidSince && l.unpaidSince < addDaysIso(t0, -14)).forEach((l) => needs.push({ id: 'fee' + l.id, icon: Banknote, tone: 'text-amber-400', title: `Unpaid fee: ${l.parentName}`, meta: `Over 14 days${l.fee ? `, AED ${l.fee}` : ''}, escalated to you`, to: `/sales?lead=${l.id}` }))
      campaigns.filter((c) => !c.approved && (!c.endDate || c.endDate >= t0)).forEach((c) => needs.push({ id: 'cmp' + c.id, icon: Megaphone, tone: 'text-pink-400', title: `Approve campaign: ${c.name}`, meta: c.startDate ? `Starts ${fmtDate(c.startDate)}` : 'Brief waiting', to: `/marketing?tab=campaigns&show=${c.id}` }))
      teamReports.filter((r) => r.submittedAt && !r.reviewedAt).forEach((r) => needs.push({ id: 'rep' + r.id, icon: FileText, tone: 'text-brand-400', title: `Review ${r.team} weekly report`, meta: `Week of ${fmtDate(r.weekStart)}`, to: `/${r.team.toLowerCase()}?tab=report&week=${r.weekStart}` }))
    }
    if ((myTeam === 'Sales' || myTeam === 'Marketing') && new Date().getDay() === 0) {
      const ws = mondayOf(addDaysIso(t0, -6))
      if (!teamReports.some((r) => r.team === myTeam && r.weekStart === ws && r.submittedAt)) needs.push({ id: 'wr' + ws, icon: FileText, tone: 'text-brand-400', title: `Send the ${myTeam} weekly report`, meta: 'Due today, 6 pm', to: myTeam === 'Sales' ? '/sales?tab=report' : '/marketing?tab=report' })
    }
    const myIssueIds = new Set(tasks.filter((t) => t.assigneeId === me || t.reporterId === me).map((t) => t.id))
    const byId = Object.fromEntries(tasks.map((t) => [t.id, t]))
    const weekAgo = Date.now() - 7 * 864e5
    const recent = (x) => x.createdAt && new Date(x.createdAt).getTime() > weekAgo
    const updates = [
      ...notifications.filter((n) => n.memberId === me).map((n) => {
        const issue = /[?&]issue=([^&]+)/.exec(n.link || '')?.[1]
        return { id: 'nt' + n.id, icon: Zap, tone: 'text-brand-400', at: n.createdAt, title: n.title, meta: n.body, issue, to: issue ? undefined : n.link || undefined }
      }),
      ...comments.filter((c) => myIssueIds.has(c.taskId) && c.authorId !== me && recent(c)).map((c) => ({
        id: 'c' + c.id, icon: MessageSquare, tone: 'text-brand-400', at: c.createdAt,
        title: `${memberName(c.authorId)} commented on ${byId[c.taskId]?.title ?? 'a task'}`, meta: c.body.slice(0, 90), issue: c.taskId })),
      ...activity.filter((a) => myIssueIds.has(a.taskId) && a.actorId && a.actorId !== me && recent(a)).map((a) => ({
        id: 'a' + a.id, icon: History, tone: 'text-zinc-400', at: a.createdAt,
        title: `${memberName(a.actorId)} changed ${a.field === 'assigneeId' ? 'the assignee' : a.field} on ${byId[a.taskId]?.title ?? 'a task'}`, meta: a.newValue ? `→ ${a.newValue}` : '', issue: a.taskId })),
      ...sessions.filter((s) => takes(s, me) && s.status === 'Scheduled' && s.date >= t0 && recent(s)).map((s) => ({
        id: 'n' + s.id, icon: CalendarCheck, tone: 'text-sky-400', at: s.createdAt,
        title: `New session: ${studentName(s.studentId)}`, meta: `${fmtDate(s.date)}, ${s.start}–${s.end}${s.location ? `, ${s.location}` : ''}`, to: `/sessions?open=${s.id}` })),
      ...dailyReports.filter((r) => r.memberId !== me && r.submittedAt && recent({ createdAt: r.submittedAt })).map((r) => {
        const n = dayItems(dayLists, r.memberId, r.date).filter((x) => x.done).length
        return { id: 'dr' + r.id + r.submittedAt, icon: NotebookPen, tone: 'text-violet-400', at: r.submittedAt, title: `${memberName(r.memberId)} sent their daily report`, meta: `${fmtDate(r.date)}, ${n} to-do${n === 1 ? '' : 's'} finished`, to: `/daily?view=team&date=${r.date}&show=${r.memberId}` }
      }),
      ...(isOps ? teamReports.filter((r) => r.submittedAt && recent({ createdAt: r.submittedAt })) : []).map((r) => ({
        id: 'trs' + r.id + r.submittedAt, icon: FileText, tone: 'text-brand-400', at: r.submittedAt, title: `${r.team} sent their weekly report`, meta: `Week of ${fmtDate(r.weekStart)}`, to: `/${r.team.toLowerCase()}?tab=report&week=${r.weekStart}` })),
      ...dailyReports.filter((r) => r.memberId === me && r.reviewedAt && r.managerNote && recent({ createdAt: r.reviewedAt })).map((r) => ({
        id: 'rv' + r.id + r.reviewedAt, icon: MessageSquareText, tone: 'text-brand-400', at: r.reviewedAt, title: `${memberName(r.reviewerId)} commented on your report`, meta: r.managerNote.slice(0, 90), to: `/daily?date=${r.date}&show=report` })),
    ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 30)
    return { needs, updates }
  }, [me, tasks, comments, activity, sessions, trials, practices, competitions, students, memberName, issueKey, dailyReports, todoLists, dayLists, asks, isOps, can, amTrainer, leads, teamReports, campaigns, myTeam, myTeams, notifications])
}

const Row = ({ item, unread, go }) => (
    <button onClick={() => go(item)} className="flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left transition hover:bg-white/[0.05]">
      <span className={`mt-0.5 ${item.tone}`}><item.icon size={16} /></span>
      <span className="min-w-0 flex-1">
        <span className="block break-words text-[13px] font-medium text-zinc-200">{item.title}</span>
        {item.meta && <span className="line-clamp-3 break-words text-xs text-zinc-500">{item.meta}</span>}
      </span>
      {item.at && <span className="shrink-0 text-[11px] text-zinc-500">{ago(item.at)}</span>}
      {unread && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-500" />}
    </button>
  )

/** Why an alert can't open what it is about, or '' when it can. */
function useBlocked() {
  const s = useStore()
  return (item) => {
    if (!item.issue && !item.to) return 'There is nothing more to open for this one.'
    const gone = 'It was removed since, or it is not one of yours any more.'
    const has = (id, ...lists) => lists.some((l) => l.some((x) => x.id === id))
    if (item.issue) return has(item.issue, s.tasks) ? '' : gone
    const { pathname, searchParams: q } = new URL(item.to, window.location.origin)
    const nav = navItemFor(pathname)
    if (nav && nav.to !== '/' && s.myself && !canSee(nav, s.myself)) return `${nav.label} is not part of your WorkHub. Ask Mukhtar if you need it.`
    const [, page, id] = pathname.split('/')
    const list = { students: s.students, projects: s.projects, competitions: s.competitions, schools: s.schoolGroups }[page]
    if (id && list && !has(id, list)) return gone
    if (q.get('open') && !has(q.get('open'), s.sessions, s.trials, s.planStudents)) return gone
    if (q.get('practice') && !has(q.get('practice'), s.practices)) return gone
    if (q.get('lead') && !has(q.get('lead'), s.leads)) return gone
    const show = q.get('show')
    if (show && page === 'requests' && !has(show, s.requests)) return gone
    if (show && page === 'daily' && show !== 'report' && !has(show, s.members)) {
      const a = s.asks.find((x) => x.id === show)
      if (!a) return gone
      // My day keeps a finished one until midnight, and for whoever gave it, a week.
      if (a.doneAt && (a.fromId === s.me ? Date.parse(a.doneAt) < Date.now() - 7 * 864e5 : dayOf(a.doneAt) !== today())) return `This to-do was finished on ${fmtDate(dayOf(a.doneAt))}.`
    }
    return ''
  }
}

export default function Inbox() {
  const { needs, updates } = useInbox()
  const [open, setOpen] = useState(false)
  const [seen, setSeen] = useState(() => localStorage.getItem(SEEN) || '')
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const blocked = useBlocked()
  const [note, setNote] = useState(null)
  const fresh = updates.filter((u) => u.at > seen).length
  const count = needs.length + fresh

  const toggle = () => {
    if (open) {
      const now = new Date().toISOString()
      localStorage.setItem(SEEN, now); setSeen(now)
    }
    setOpen((o) => !o)
  }
  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => { if (e.key === 'Escape') toggle() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  const go = (item) => {
    toggle()
    const why = blocked(item)
    if (why) { setNote({ ...item, why }); return }
    if (item.issue) { const q = new URLSearchParams(search); q.set('issue', item.issue); navigate(`${pathname}?${q}`) }
    else navigate(item.to, { state: { visit: String(Date.now()) } })
  }
  return (
    <div className="relative">
      <button onClick={toggle} aria-label={count ? `Inbox ${count > 9 ? '9+' : count} waiting` : 'Inbox'} aria-expanded={open} className="relative flex h-9 w-9 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-white/[0.06] hover:text-zinc-100">
        <Bell size={18} />
        {count > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-700 px-1 text-[10px] font-semibold text-snow ring-2 ring-zinc-950">{count > 9 ? '9+' : count}</span>}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={toggle} />
          <div className="anim-pop panel fixed inset-x-3 top-16 z-50 flex max-h-[70dvh] flex-col sm:absolute sm:inset-x-auto sm:right-0 sm:top-11 sm:w-[380px] overflow-hidden shadow-xl">
            <div className="flex items-center justify-between border-b border-zinc-700/70 px-4 py-3">
              <p className="text-sm font-semibold">Inbox</p>
              <span className="text-xs text-zinc-500">{needs.length} need you, {fresh} new</span>
            </div>
            <div className="overflow-y-auto p-1.5">
              {needs.length > 0 && <p className="px-3 pb-1 pt-2 text-xs font-medium text-zinc-500">Needs you</p>}
              {needs.map((n) => <Row key={n.id} item={n} go={go} />)}
              {updates.length > 0 && <p className="px-3 pb-1 pt-3 text-xs font-medium text-zinc-500">Updates for you</p>}
              {updates.map((u) => <Row key={u.id} item={u} unread={u.at > seen} go={go} />)}
              {!needs.length && !updates.length && (
                <div className="flex flex-col items-center gap-2 px-6 py-10 text-center text-sm text-zinc-500">
                  <CheckCheck size={28} className="text-emerald-400" /> You're all caught up.
                </div>
              )}
            </div>
          </div>
        </>
      )}
      <Modal open={!!note} title="Notification" onClose={() => setNote(null)}>
        {note && <div className="space-y-3 text-sm">
          <p className="break-words text-base font-medium text-zinc-100">{note.title}</p>
          {note.meta && <p className="whitespace-pre-line break-words text-zinc-300">{note.meta}</p>}
          {note.at && <p className="text-zinc-500">{new Date(note.at).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p>}
          <p className="text-zinc-400">{note.why}</p>
        </div>}
      </Modal>
    </div>
  )
}
