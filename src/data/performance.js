// Performance of trainers: who rates whom, points, and what to do next. The database counts (wh_facts in supabase/v40_performance.sql);
// this file turns the counts into points. In demo mode it counts too, by the same rules.
import { addDaysIso, mondayOf, toIso, toMin, today } from './dates'
import { leaveOn } from './leave'
import { isLeaf } from './outline'
import { periodStart } from './schools'
import { isHead } from './teams'
import { hoursOf, isTrainer, takes } from './training'

/** Who writes the weekly check of someone and reads their numbers. Mirrors wh_can_rate. */
export const canRate = (me, m) => !!me && !!m && m.id !== me.id && !m.isOwner && (!!me.isOwner || m.managerId === me.id || (me.access === 'ops' && isHead(me) && isTrainer(m)))
/** Who is reminded about it: their manager, else the head of training, else the owner. Mirrors wh_raters. */
export const ratersOf = (m, members) => {
  if (m.managerId) return [m.managerId]
  const heads = members.filter((h) => h.id !== m.id && h.access === 'ops' && isHead(h) && isTrainer(m))
  return (heads.length ? heads : members.filter((x) => x.isOwner)).map((x) => x.id)
}

const round = (n) => Math.round(n * 10) / 10
const part = (key, label, max, share, says) => ({ key, label, max, got: share == null ? null : round(max * Math.max(0, Math.min(1, share))), says })
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`

/** The 25 points for reports and discipline, and what was lost. Late gives half, missing gives nothing. */
export function discipline(f) {
  const r = f.reports, parts = [
    part('reports', 'Class reports on the same day', 15, r.due ? (r.due - r.missing - r.late / 2) / r.due : null, r.due ? `${r.due - r.missing - r.late} of ${r.due} on time` : 'None due yet'),
    part('daily', 'Daily report on working days', 5, f.daily.due ? f.daily.sent / f.daily.due : null, f.daily.due ? `${f.daily.sent} of ${f.daily.due} sent` : 'None due yet'),
    part('weeks', 'Availability filled in every week', 5, f.weeks.due ? f.weeks.filled / f.weeks.due : null, f.weeks.due ? `${f.weeks.filled} of ${many(f.weeks.due, 'week')}` : 'None due yet'),
  ]
  const lost = [
    r.missing && { key: 'missing', text: `${many(r.missing, 'class report')} missing`, points: round(15 * r.missing / r.due) },
    r.late && { key: 'late', text: `${many(r.late, 'class report')} after the day of the class`, points: round(7.5 * r.late / r.due) },
    f.daily.sent < f.daily.due && { key: 'daily', text: `${many(f.daily.due - f.daily.sent, 'daily report')} not sent`, points: round(5 * (f.daily.due - f.daily.sent) / f.daily.due), to: '/daily' },
    f.weeks.filled < f.weeks.due && { key: 'weeks', text: `${many(f.weeks.due - f.weeks.filled, 'week')} without availability`, points: round(5 * (f.weeks.due - f.weeks.filled) / f.weeks.due), to: '/availability' },
  ].filter(Boolean)
  const known = parts.filter((p) => p.got != null)
  return { parts, lost, got: round(known.reduce((n, p) => n + p.got, 0)), of: known.reduce((n, p) => n + p.max, 0) }
}

export const doneShare = (t) => (t.done + t.open ? Math.round((t.done / (t.done + t.open)) * 100) : null)
/** The whole month out of 100. Only parts with numbers count, so nobody is marked down for something that didn't come up. */
export function score(f) {
  const d = discipline(f), todo = doneShare(f.todos)
  const parts = [
    { key: 'discipline', label: 'Reports and discipline', max: 25, got: d.of ? round(25 * d.got / d.of) : null, says: d.of ? `${d.got} of ${d.of}` : 'None due yet' },
    part('checks', 'Weekly check by the manager', 15, f.checks.n ? f.checks.avg / 5 : null, f.checks.n ? `${Number(f.checks.avg).toFixed(1)} of 5` : 'No check yet'),
    part('parents', 'Ratings from parents', 15, f.parents.avg != null ? f.parents.avg / 5 : null, f.parents.avg != null ? `${Number(f.parents.avg).toFixed(1)} of 5` : `${f.parents.n} of the 3 answers it needs`),
    part('todos', 'To-dos and tasks finished', 10, todo == null ? null : todo / 100, todo == null ? 'None due yet' : `${todo}%`),
    part('retention', 'Students who took another course', 10, f.courses.ended ? f.courses.again / f.courses.ended : null, f.courses.ended ? `${f.courses.again} of ${f.courses.ended}` : 'No finished course yet'),
    // Half of the trials joining is excellent, so that gives every point.
    part('trials', 'Trials that joined', 5, f.trials.decided >= 3 ? (f.trials.joined / f.trials.decided) * 2 : null, f.trials.decided >= 3 ? `${f.trials.joined} of ${f.trials.decided}` : `${f.trials.decided} of the 3 trials it needs`),
    part('attendance', 'Students who came to class', 5, f.attendance.of ? f.attendance.came / f.attendance.of : null, f.attendance.of ? `${f.attendance.came} of ${f.attendance.of}` : 'No classes yet'),
  ]
  const known = parts.filter((p) => p.got != null), of = known.reduce((n, p) => n + p.max, 0)
  return { parts, of, total: of ? Math.round((100 * known.reduce((n, p) => n + p.got, 0)) / of) : null }
}

export const QUESTIONS = [
  ['enjoy', 'enjoys the classes and takes part'], ['teach', 'explains well and shows the progress'], ['ready', 'is on time and prepared'],
]
/** What a trainer reads about themselves: averages and comments without names, once 3 have answered. Mirrors wh_my_ratings. */
export function ratingSummary(ratings, id) {
  const mine = ratings.filter((r) => r.answeredAt && r.trainerIds.includes(id) && r.answeredAt.slice(0, 10) > addDaysIso(today(), -180))
  if (mine.length < 3) return { n: mine.length }
  return { n: mine.length, ...Object.fromEntries(QUESTIONS.map(([k]) => [k, round(mine.reduce((n, r) => n + r[k], 0) / mine.length)])), comments: mine.map((r) => r.comment).filter(Boolean) }
}
export const stars = (r) => round((r.enjoy + r.teach + r.ready) / 3)
export const LOW = 2
export const isLow = (r) => !!r.answeredAt && Math.min(r.enjoy, r.teach, r.ready) <= LOW

const TIPS = {
  enjoy: 'Parents rate how much their child enjoys the class lowest. Start with something to build in the first 10 minutes.',
  teach: 'Parents rate explaining and progress lowest. Write in each report what the child can do now that they could not do before.',
  ready: 'Parents rate being on time and prepared lowest. Have the kits charged and ready 10 minutes before the class.',
}
/** What this person can do to do better, most urgent first. */
export function nextSteps(row, { check, ratings }) {
  const f = row.month, out = []
  if (f.reports.missing) out.push({ text: `Send ${f.reports.missing === 1 ? 'the class report that is' : `the ${f.reports.missing} class reports that are`} missing. A late report gives half of the points back.`, to: f.reports.open[0]?.to })
  if (row.week.weeks.filled < row.week.weeks.due) out.push({ text: 'Fill in your availability for this week.', to: '/availability' })
  if (check?.note) out.push({ text: `From your weekly check: ${check.note}` })
  if (f.todos.open) out.push({ text: `Finish ${many(f.todos.open, 'to-do')} past the date, or give ${f.todos.open === 1 ? 'it' : 'them'} a new date.`, to: '/daily' })
  const worst = ratings?.n >= 3 && [...QUESTIONS].sort(([a], [b]) => ratings[a] - ratings[b])[0][0]
  if (worst && ratings[worst] < 4) out.push({ text: TIPS[worst] })
  if (f.trials.decided >= 3 && f.trials.joined / f.trials.decided < 0.34) out.push({ text: 'Few trials joined. In the trial report, write what the child built and which course fits, so Sales can use it when they call.' })
  if (f.courses.ended >= 3 && f.courses.again / f.courses.ended < 0.5) out.push({ text: 'Fewer than half of your students took another course. Two classes before the end, tell the parent what comes next.' })
  if (f.attendance.of >= 5 && f.attendance.came / f.attendance.of < 0.85) out.push({ text: 'Many students miss classes. Tell whoever plans the classes which ones, so they can call the parents.' })
  return out
}

/** Did someone teach in this week? Then a weekly check is needed. Mirrors wh_taught_in. */
export const taughtIn = (f) => f.booked > 0

// ---------- Demo mode only: what the database counts and does.
export const teaches = (m, db) => !!m && !m.isOwner && isTrainer(m) && [db.enrolments, db.sessions, db.trials, db.practices].some((rows) => rows.some((r) => takes(r, m.id) && r.status !== 'Cancelled')) // or a school group
  || (!!m && !m.isOwner && isTrainer(m) && db.schoolGroups.some((g) => g.trainerIds.includes(m.id)))

const dayOf = (iso) => (iso ? toIso(new Date(iso)) : '')
const daysFrom = (a, b) => { const out = []; for (let d = a; d <= b; d = addDaysIso(d, 1)) out.push(d); return out }
export function demoFacts(db, id, from, to) {
  const t0 = today(), till = to < t0 ? to : t0, last = to < t0 ? to : addDaysIso(t0, -1), within = (d, a = from, b = to) => !!d && d >= a && d <= b
  const mine = (rows) => rows.filter((r) => r.trainerId === id)
  const sessions = mine(db.sessions).filter((s) => s.status !== 'Cancelled'), trials = mine(db.trials), groups = db.schoolGroups.filter((g) => g.trainerIds.includes(id) && g.status === 'Active')
  const slots = new Map(), slot = (key, done, hours) => { const x = slots.get(key) || { done: false, hours: 0 }; slots.set(key, { done: x.done || done, hours: Math.max(x.hours, hours) }) }
  // Counted for everybody who gave the class; the report is asked of the main trainer.
  db.sessions.filter((s) => takes(s, id) && s.status !== 'Cancelled' && within(s.date)).forEach((s) => slot(s.batchId ? s.batchId + s.date + s.start : s.id, s.status === 'Completed', hoursOf(s)))
  db.practices.filter((p) => takes(p, id) && p.status !== 'Cancelled' && within(p.date)).forEach((p) => slot(p.id, p.status === 'Done', hoursOf(p)))
  trials.filter((t) => within(t.date) && ['Booked', 'Done', 'No-show'].includes(t.status)).forEach((t) => slot(t.id, t.status === 'Done', hoursOf(t)))
  mine(db.schoolLogs).filter((l) => l.kind === 'session' && l.held && within(l.date)).forEach((l) => slot(l.id, true, l.start ? (toMin(l.end) - toMin(l.start)) / 60 : 0))
  const all = [...slots.values()], done = all.filter((x) => x.done)

  const logged = (g, kind, date) => dayOf(db.schoolLogs.filter((l) => l.groupId === g.id && l.kind === kind && l.date === date).map((l) => l.createdAt).sort()[0])
  const reports = [
    ...sessions.filter((s) => within(s.date, from, till)).map((s) => ({ id: s.id, to: `/sessions?open=${s.id}`, date: s.date, start: s.start, end: s.end, came: ['Completed', 'Missed'].includes(s.status) ? dayOf(s.reportedAt) || s.date : '' })),
    ...trials.filter((t) => within(t.date, from, till) && ['Booked', 'Done', 'No-show'].includes(t.status)).map((t) => ({ id: t.id, to: `/sessions?open=${t.id}`, date: t.date, start: t.start, end: t.end, came: t.status === 'Done' ? dayOf(t.reportAt) || t.date : t.status === 'No-show' ? t.date : '' })),
    ...groups.filter((g) => g.kind === 'activity').flatMap((g) => daysFrom(from, till).filter((d) => g.days.includes((new Date(`${d}T00:00:00`).getDay() + 6) % 7) && d >= (g.startDate || '') && (!g.endDate || d <= g.endDate)).map((d) => ({ id: g.id, to: `/schools/${g.id}?add=${d}`, date: d, start: g.start, end: g.end, came: logged(g, 'session', d) }))),
    ...groups.filter((g) => g.kind === 'program').flatMap((g) => daysFrom(from, till).filter((d) => periodStart(g.reportEvery, addDaysIso(d, 1)) === addDaysIso(d, 1) && d >= (g.startDate || '')).map((d) => ({ id: g.id, to: `/schools/${g.id}?add=${periodStart(g.reportEvery, d)}`, date: d, start: '09:00', end: '18:00', came: logged(g, g.reportEvery, periodStart(g.reportEvery, d)) }))),
  ].filter((r) => r.came || (r.date < t0 && !leaveOn(db.leave, id, r.date, r.start || '09:00', r.end || '18:00')))
  const away = (d) => db.leave.some((l) => l.memberId === id && l.start <= d && l.end >= d)
  const work = daysFrom(from, last).filter((d) => ![0, 6].includes(new Date(`${d}T00:00:00`).getDay()) && !away(d))
  const weeks = daysFrom(from, till).filter((d) => mondayOf(d) === d && !(away(d) && away(addDaysIso(d, 4))))
  const jobs = [
    ...db.todoLists.filter((l) => l.memberId === id).flatMap((l) => l.lines.filter((x, i) => x.text.trim() && isLeaf(l.lines, i)).map((x) => [dayOf(x.doneAt), x.due])),
    ...db.asks.filter((a) => a.memberId === id).map((a) => [dayOf(a.doneAt), a.due]),
    ...db.tasks.filter((t) => t.assigneeId === id && t.type !== 'Epic' && t.due).map((t) => [t.status === 'Done' ? t.due : '', t.due]),
  ]
  const three = trials.filter((t) => t.status === 'Done' && within(t.date, addDaysIso(to, -90), to))
  const ended = mine(db.enrolments).filter((e) => e.status === 'Completed').map((e) => ({ e, day: sessions.filter((s) => s.enrolmentId === e.id && s.status === 'Completed').map((s) => s.date).sort().at(-1) })).filter((x) => within(x.day, addDaysIso(to, -120), to))
    .map((x) => ({ ...x, again: db.enrolments.some((n) => n.studentId === x.e.studentId && n.id !== x.e.id && n.status !== 'Cancelled' && (n.startDate || '') > (x.e.startDate || '')) }))
  const held = sessions.filter((s) => within(s.date, from, till) && ['Completed', 'Missed'].includes(s.status))
  const checks = db.checks.filter((c) => c.memberId === id && within(c.weekStart, addDaysIso(from, -6), to))
  const told = db.ratings.filter((r) => r.trainerIds.includes(id) && within(dayOf(r.answeredAt), addDaysIso(to, -90), to)), mean = (rows, of) => rows.reduce((n, r) => n + of(r), 0) / rows.length
  return {
    since: from, classes: done.length, booked: all.length, hours: round(done.reduce((n, x) => n + x.hours, 0)),
    reports: { due: reports.length, late: reports.filter((r) => r.came > r.date).length, missing: reports.filter((r) => !r.came).length, open: reports.filter((r) => !r.came).sort((a, b) => a.date.localeCompare(b.date)) },
    daily: { due: work.length, sent: work.filter((d) => db.dailyReports.some((r) => r.memberId === id && r.date === d && r.submittedAt)).length },
    weeks: { due: weeks.length, filled: weeks.filter((w) => db.availability.some((a) => a.memberId === id && a.weekStart === w)).length },
    todos: { done: jobs.filter(([d]) => within(d)).length, open: jobs.filter(([d, due]) => !d && within(due, from, last)).length },
    competitions: db.competitions.filter((c) => (c.coachId === id || db.compTeams.some((t) => t.competitionId === c.id && t.coachId === id)) && (c.endDate || c.eventDate || c.registerBy || to) >= from).length,
    trials: { taught: three.length, joined: three.filter((t) => t.studentId).length, decided: three.filter((t) => t.studentId || t.date < addDaysIso(t0, -30) || db.leads.find((l) => l.id === t.leadId)?.status === 'Lost').length },
    courses: { ended: ended.filter((x) => x.again || x.day < addDaysIso(t0, -30)).length, again: ended.filter((x) => x.again).length },
    attendance: { came: held.filter((s) => s.status === 'Completed').length, of: held.length },
    checks: { n: checks.length, avg: checks.length ? mean(checks, (c) => c.work) : null }, parents: { n: told.length, avg: told.length >= 3 ? mean(told, stars) : null },
  }
}

/** A class report, a workshop, a program or a project that is finished asks for a rating. Mirrors the triggers in the database. */
export function demoRatingEffects(db, collection, old, uid) {
  const now = db[collection].find((r) => r.id === old?.id), at = new Date().toISOString()
  if (!now || now.status === old.status) return db
  const ask = (key, kind, about, trainerIds, studentId = '', problem = '') => {
    if (db.ratings.some((r) => r.key === key) || !trainerIds.filter(Boolean).length) return db
    const token = Array.from({ length: 36 }, () => Math.floor(Math.random() * 16).toString(16)).join('')
    return { ...db, ratings: [...db.ratings, { id: uid(), key, token, kind, about, trainerIds, studentId, dueAt: at, sends: 0, lastSentAt: '', problem, next: '', comment: '', answeredAt: '', createdAt: at }] }
  }
  if (collection === 'trainings') return now.status === 'Delivered' ? ask(`workshop:${now.id}`, 'Program', now.title, [now.trainerId], '', now.contactEmail ? '' : 'No email of the contact') : db
  if (collection === 'schoolGroups') return now.status === 'Finished' ? ask(`school:${now.id}`, 'Program', `${now.name}, ${now.school}`, now.trainerIds, '', now.contactEmail ? '' : 'No email of the contact') : db
  if (collection === 'projects') return now.status === 'Completed' && now.contactEmail ? ask(`project:${now.id}`, 'Program', now.name, [now.ownerId]) : db
  db = { ...db, sessions: db.sessions.map((s) => (s.id === now.id ? { ...s, reportedAt: now.status === 'Scheduled' ? '' : s.reportedAt || at } : s)) }
  const e = db.enrolments.find((x) => x.id === now.enrolmentId), n = db.sessions.filter((s) => s.enrolmentId === now.enrolmentId && s.status === 'Completed').length
  if (!e || now.status !== 'Completed') return db
  const student = db.students.find((s) => s.id === e.studentId), about = db.courses.find((c) => c.id === e.courseId)?.name ?? '', problem = student?.guardianEmail ? '' : 'No email of the parent'
  if (e.sessionsPlanned && n >= e.sessionsPlanned) return ask(`end:${e.id}`, 'End of course', about, [e.trainerId], e.studentId, problem)
  return n >= 6 && !(e.sessionsPlanned && e.sessionsPlanned <= 7) ? ask(`six:${e.id}`, 'Class 6', about, [e.trainerId], e.studentId, problem) : db
}

/** The week a check is asked for: this one from Thursday on, else the last one. Mirrors wh_auto_performance. */
export const checkWeek = () => (((new Date(`${today()}T00:00:00`).getDay() + 6) % 7) >= 3 ? mondayOf() : addDaysIso(mondayOf(), -7))
/** Trainers whose weekly check waits for this person, as far as they can see the classes. */
export const checksWaiting = (db, me) => {
  const week = checkWeek(), end = addDaysIso(week, 6) < today() ? addDaysIso(week, 6) : today()
  return db.members.filter((m) => teaches(m, db) && ratersOf(m, db.members).includes(me) && !db.checks.some((c) => c.memberId === m.id && c.weekStart === week)
    && [...db.sessions, ...db.trials, ...db.practices].some((s) => takes(s, m.id) && s.date >= week && s.date <= end && !['Cancelled', 'Requested', 'No-show'].includes(s.status)))
}
