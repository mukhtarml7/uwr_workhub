// Batches: students who take a course together, with one trainer at the same time. Rules live in supabase/v36_batches.sql.
import { DAY_NAMES, addDaysIso, fmtDate, today, toMin } from './dates'
import { leaveOn } from './leave'
import { trainerSlotStatus } from './training'

export const dayOf = (iso) => (new Date(`${iso}T00:00:00`).getDay() + 6) % 7
export const batchTime = (b) => `${[...b.days].sort((x, y) => x - y).map((d) => DAY_NAMES[d]).join(', ') || 'No day chosen'}, ${b.start}–${b.end}`
export const batchMinutes = (b) => toMin(b.end) - toMin(b.start)
/** The enrolments in this batch (for a competition: its entries), in the order of the students' names. */
export const inBatch = (b, { enrolments, entries, students }) => (b.competitionId ? entries.filter((e) => e.batchId === b.id && e.status !== 'Withdrawn') : enrolments.filter((e) => e.batchId === b.id && e.status === 'Active'))
  .map((e) => ({ e, name: students.find((s) => s.id === e.studentId)?.name ?? 'Student' })).sort((x, y) => x.name.localeCompare(y.name))

/** The class rows of a batch, one entry for each class: { key, batchId, date, start, end, trainerId, coTrainerIds, location, rows }. */
export function batchClasses(sessions) {
  const map = new Map()
  for (const s of sessions) {
    if (!s.batchId || s.status === 'Cancelled') continue
    const key = `${s.batchId}_${s.date}_${s.start}`
    if (!map.has(key)) map.set(key, { key, batchId: s.batchId, date: s.date, start: s.start, end: s.end, trainerId: s.trainerId, coTrainerIds: s.coTrainerIds || [], location: s.location, rows: [] })
    const c = map.get(key)
    c.rows.push(s)
    if (s.end > c.end) c.end = s.end
  }
  return [...map.values()].sort((x, y) => (x.date + x.start).localeCompare(y.date + y.start))
}
export const isAhead = (c) => Date.parse(`${c.date}T${c.start}:00+04:00`) > Date.now() // class times are Dubai time
/** The next day this batch could meet, from today or a given day. */
export const nextDay = (days, from = today()) => { for (let i = 0; i < 7; i++) { const d = addDaysIso(from, i); if (days.includes(dayOf(d))) return d } return from }

const LIVE = ['Scheduled', 'Completed']
/** Demo mode only: what the functions in the database do. Gives [db, result], or throws the reason why not. */
export function demoBatch(db, action, a, uid) {
  const b = db.batches.find((x) => x.id === a.p_batch), next = { ...db }
  if (!b) throw new Error('This batch was not found.')
  const row = (e, c, tell) => ({ id: uid(), createdAt: new Date().toISOString(), enrolmentId: e.id, studentId: e.studentId, trainerId: c.trainerId, coTrainerIds: c.coTrainerIds || [], date: c.date, start: c.start, end: c.end, location: c.location, status: 'Scheduled', attendance: '', topics: '', ratings: {}, feedback: '', homework: '', batchId: b.id, bookingNotify: tell })
  const room = (e) => e.sessionsPlanned - next.sessions.filter((s) => s.enrolmentId === e.id && LIVE.includes(s.status)).length
  const has = (e, date) => next.sessions.some((s) => s.enrolmentId === e.id && s.date === date && LIVE.includes(s.status))
  const ahead = (s) => s.batchId === b.id && s.status === 'Scheduled' && isAhead(s)
  const patch = (pick, p) => { let n = 0; next.sessions = next.sessions.map((s) => (pick(s) ? (n++, { ...s, ...p }) : s)); return n }
  const busy = (trainerId, date, start, end) => trainerSlotStatus(trainerId, date, start, end, { ...next, batchId: b.id }) === 'busy'
  const free = (ids, main, date, start, end) => ids.filter((id) => id !== main && !['busy', 'leave'].includes(trainerSlotStatus(id, date, start, end, { ...next, batchId: b.id })))
  const TAKEN = 'This trainer already has a session or a trial at that time.'
  if (action === 'enter') {
    next.entries = next.entries.map((e) => (e.competitionId === b.competitionId && a.p_students.includes(e.studentId) ? { ...e, batchId: b.id, status: e.status === 'Withdrawn' ? 'To register' : e.status } : e))
    a.p_students.filter((id) => !next.entries.some((e) => e.competitionId === b.competitionId && e.studentId === id))
      .forEach((studentId) => { next.entries = [...next.entries, { id: uid(), competitionId: b.competitionId, studentId, teamId: '', batchId: b.id, status: 'To register', feePaid: false, consent: false, note: '', createdAt: new Date().toISOString() }] })
    return [next, a.p_students.length]
  }
  if (action === 'add') {
    for (const studentId of a.p_students) {
      const mine = next.enrolments.filter((e) => e.studentId === studentId && e.courseId === b.courseId && ['Active', 'Paused'].includes(e.status)), e = mine.find((x) => x.batchId === b.id) || mine[0]
      if (e?.batchId === b.id) continue
      const other = e?.batchId && next.batches.find((x) => x.id === e.batchId && x.status === 'Active')
      if (other) throw new Error(`${next.students.find((s) => s.id === studentId)?.name} is already in the batch ${other.name}. Remove them there first.`)
      if (e) {
        next.enrolments = next.enrolments.map((x) => (x.id === e.id ? { ...x, batchId: b.id, trainerId: b.trainerId, status: 'Active' } : x))
        patch((s) => s.enrolmentId === e.id && !s.batchId && s.status === 'Scheduled' && isAhead(s) && s.trainerId === b.trainerId && s.start === b.start && b.days.includes(dayOf(s.date)), { batchId: b.id })
      } else next.enrolments = [...next.enrolments, { id: uid(), studentId, courseId: b.courseId, trainerId: b.trainerId, sessionsPlanned: a.p_plan.planned, classMinutes: a.p_plan.minutes || '', courseHours: a.p_plan.hours || '', startDate: today(), status: 'Active', batchId: b.id }]
    }
    let n = 0
    for (const e of next.enrolments.filter((x) => x.batchId === b.id && x.status === 'Active')) {
      for (const c of batchClasses(next.sessions.filter(ahead))) if (room(e) > 0 && !has(e, c.date)) { next.sessions = [...next.sessions, row(e, c, a.p_tell ? 'parent' : 'none')]; n++ }
    }
    return [next, n]
  }
  if (action === 'remove') {
    const n = patch((s) => ahead(s) && s.enrolmentId === a.p_enrolment, { status: 'Cancelled' })
    next.enrolments = next.enrolments.map((e) => (e.id === a.p_enrolment ? { ...e, batchId: '' } : e))
    return [next, n]
  }
  if (action === 'book') {
    const group = next.enrolments.filter((e) => e.batchId === b.id && e.status === 'Active'), out = { dates: 0, classes: 0, busy: [], leave: [], without: [], full: group.filter((e) => room(e) <= 0).length }
    for (let i = 0; i < a.p_weeks * 7; i++) {
      const date = addDaysIso(a.p_from, i)
      if (!b.days.includes(dayOf(date))) continue
      if (leaveOn(next.leave, b.trainerId, date, b.start, b.end)) { out.leave.push(date); continue }
      if (busy(b.trainerId, date, b.start, b.end)) { out.busy.push(date); continue }
      const go = group.filter((e) => room(e) > 0 && !has(e, date))
      const coTrainerIds = free(b.coTrainerIds || [], b.trainerId, date, b.start, b.end)
      if (go.length) (b.coTrainerIds || []).filter((id) => !coTrainerIds.includes(id)).forEach((who) => out.without.push({ who, date }))
      next.sessions = [...next.sessions, ...go.map((e) => row(e, { ...b, coTrainerIds, date }, ['both', 'parent'].includes(a.p_tell) ? 'parent' : 'none'))]
      if (go.length) { out.dates++; out.classes += go.length }
    }
    return [next, out]
  }
  if (action === 'class') {
    const pick = (s) => s.batchId === b.id && s.date === a.p_date && s.start === a.p_start && s.status === 'Scheduled'
    if (!a.p_new) return [next, patch(pick, { status: 'Cancelled' })]
    const { date, start, end, trainer, location } = a.p_new
    if (busy(trainer, date, start, end)) throw new Error(TAKEN)
    if (!(date === a.p_date && next.sessions.some((s) => pick(s) && s.trainerId === trainer)) && leaveOn(next.leave, trainer, date, start, end)) throw new Error('This trainer is on leave then. Choose another trainer or day.')
    return [next, patch(pick, { date, start, end, trainerId: trainer, location, coTrainerIds: free(a.p_new.co, trainer, date, start, end) })]
  }
  // save
  const { trainer, co, ...f } = a.p_new, others = co.filter((id) => id !== trainer)
  const mine = next.sessions.filter((s) => ahead(s) && s.start === b.start)
  if (f.status === 'Finished' && next.sessions.some(ahead)) throw new Error('This batch still has classes booked. Cancel them first.')
  const moved = f.start !== b.start || f.end !== b.end || trainer !== b.trainerId || f.location !== b.location || others.join() !== (b.coTrainerIds || []).join()
  const off = trainer !== b.trainerId && mine.find((s) => leaveOn(next.leave, trainer, s.date, f.start, f.end))
  if (off) throw new Error(`This trainer is on leave on ${fmtDate(off.date)}. Choose another trainer or day.`)
  if (moved && mine.some((s) => busy(trainer, s.date, f.start, f.end))) throw new Error(TAKEN)
  next.batches = next.batches.map((x) => (x.id === b.id ? { ...x, ...f, trainerId: trainer, coTrainerIds: others } : x))
  next.enrolments = next.enrolments.map((e) => (e.batchId === b.id ? { ...e, trainerId: trainer } : e))
  const ids = new Set(mine.map((s) => s.id))
  if (moved) next.sessions = next.sessions.map((s) => (ids.has(s.id) ? { ...s, start: f.start, end: f.end, trainerId: trainer, location: f.location, coTrainerIds: free(others, trainer, s.date, f.start, f.end) } : s))
  return [next, moved ? ids.size : 0]
}

/** What booking did, in words. */
export const bookedText = ({ dates, classes, busy, leave = [], full }) => [
  dates ? `Booked ${dates} ${dates === 1 ? 'class' : 'classes'} for the batch (${classes} student ${classes === 1 ? 'place' : 'places'}).` : 'Nothing new to book.',
  busy.length ? `The trainer is busy on ${busy.map(fmtDate).join(', ')}, so those days are left out.` : '',
  leave.length ? `The trainer is on leave on ${leave.map(fmtDate).join(', ')}, so those days are left out.` : '',
  full ? `${full} ${full === 1 ? 'student has' : 'students have'} all the classes of the course already.` : '',
].filter(Boolean).join(' ')
