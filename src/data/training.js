// Helpers for students, enrolments and sessions.
import { mondayOf, toMin } from './dates'
import { leaveOn } from './leave'

export const STUDENT_STATUSES = ['Active', 'Paused', 'Completed', 'Left']
export const ENROLMENT_STATUSES = ['Active', 'Paused', 'Completed', 'Cancelled']
export const SESSION_STATUSES = ['Scheduled', 'Completed', 'Missed', 'Cancelled']
export const ATTENDANCE = ['Present', 'Late', 'Absent']
export const RATING_WORDS = ['', 'Needs support', 'Developing', 'Good', 'Very good', 'Excellent']

export const enrolmentProgress = (enrolment, sessions) => {
  const mine = sessions.filter((s) => s.enrolmentId === enrolment.id)
  const done = mine.filter((s) => s.status === 'Completed').length
  const planned = enrolment.sessionsPlanned || 0
  return { done, planned, pct: planned ? Math.min(100, Math.round((done / planned) * 100)) : 0, missed: mine.filter((s) => s.status === 'Missed').length, upcoming: mine.filter((s) => s.status === 'Scheduled').length }
}

export const avgRating = (ratings = {}) => {
  const v = Object.values(ratings).map(Number).filter((n) => n > 0)
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0
}

/** Is this class, batch or training one of this person's? The main trainer and every other trainer in it. */
export const takes = (x, id) => !!id && (x.trainerId === id || !!x.coTrainerIds?.includes(id) || !!x.trainerIds?.includes(id))
/** Everybody who gives it, the main trainer first. */
export const trainersOf = (x) => x.trainerIds || [x.trainerId, ...(x.coTrainerIds || [])]

// batchId: classes of that batch don't count, the trainer teaches them together.
// Can this trainer take date/start-end? free = marked free and no clash; leave = on leave, busy = clash; unmarked = no availability covering it.
export function trainerSlotStatus(trainerId, date, start, end, { availability, sessions, trials = [], practices = [], leave = [], ignoreId, batchId }) {
  if (leaveOn(leave, trainerId, date, start, end)) return 'leave'
  const clash = [...sessions, ...trials, ...practices].some((s) => takes(s, trainerId) && s.date === date && s.id !== ignoreId && !(batchId && s.batchId === batchId) && ['Scheduled', 'Completed', 'Booked', 'Done'].includes(s.status)
    && toMin(s.start) < toMin(end) && toMin(start) < toMin(s.end))
  if (clash) return 'busy'
  const week = mondayOf(date)
  const day = (new Date(date + 'T00:00:00').getDay() + 6) % 7
  const free = availability.some((a) => a.memberId === trainerId && a.weekStart === week && a.day === day && toMin(a.start) <= toMin(start) && toMin(a.end) >= toMin(end))
  return free ? 'free' : 'unmarked'
}

/** Every trainer with their status for one slot, free ones first. */
export const rankTrainers = (trainers, date, start, end, ctx) => {
  const order = ['free', 'unmarked', 'busy', 'leave']
  return trainers.map((m) => ({ m, st: trainerSlotStatus(m.id, date, start, end, ctx), away: leaveOn(ctx.leave || [], m.id, date, start, end) })).sort((a, b) => order.indexOf(a.st) - order.indexOf(b.st))
}

export const SLOT_BADGE = {
  free: ['Free', 'bg-emerald-500/15 text-emerald-400'],
  leave: ['On leave', 'bg-zinc-900 text-rose-400 ring-1 ring-inset ring-rose-500/40'],
  busy: ['Already booked', 'bg-zinc-900 text-rose-400 ring-1 ring-inset ring-rose-500/40'],
  unmarked: ['Not marked free', 'bg-amber-500/15 text-amber-400'],
}

/** Trainers: anyone with Trainer access, or a member / ops / admin who also takes sessions. */
export const isTrainer = (m) => !!m && (m.access === 'trainer' || !!m.isTrainer)

export const sessionDue = (s, todayIso) => s.status === 'Scheduled' && s.date <= todayIso

const endOf = (s) => Date.parse(`${s.date}T${s.end}:00+04:00`)
/** No feedback an hour after the class ended, or as soon as a trial ended (class times are Dubai time, UTC+4). Same rule as the alert in the database. */
export const reportLate = (s) => ['Scheduled', 'Booked'].includes(s.status) && endOf(s) + (s.childName ? 0 : 3600e3) <= Date.now()

/** The length of one class in a course's own words: "1.5 Hour/Session", "90 mins", "10 weeks, one 2 hour class a week". */
export const classHours = (text = '') => {
  const h = /(\d+(?:\.\d+)?)\s*-?\s*(?:hours?|hrs?|h)\b/i.exec(text), m = /(\d+)\s*-?\s*(?:minutes?|mins?)\b/i.exec(text)
  return h ? Number(h[1]) : m ? Number(m[1]) / 60 : 0
}
export const hoursOf = (s) => (toMin(s.end) - toMin(s.start)) / 60
const round = (n) => Math.round(n * 100) / 100

/** Hours of one course for one student: in total, and done so far. The total stays the same when the class length changes. Missed classes are not counted as done. */
export const courseHours = (enrolment, sessions, course) => {
  const mine = sessions.filter((s) => s.enrolmentId === enrolment.id && s.status !== 'Cancelled')
  const each = Number(enrolment.classMinutes) / 60 || classHours(course?.duration) || (mine[0] ? hoursOf(mine[0]) : 0)
  const done = mine.filter((s) => s.status === 'Completed').reduce((n, s) => n + hoursOf(s), 0)
  return { done: round(done), total: round(Math.max(done, Number(enrolment.courseHours) || (enrolment.sessionsPlanned || 0) * each)) }
}

/** Mid-course feedback goes to the parents after 6 classes with a written report. */
export const MID_COURSE = 6
export const midCourseDue = (enrolment, sessions) => enrolment.status === 'Active' && !enrolment.midcourseSentAt
  && sessions.filter((s) => s.enrolmentId === enrolment.id && s.status === 'Completed' && s.feedback?.trim()).length >= MID_COURSE
