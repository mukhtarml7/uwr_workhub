// Builds a student report from session records: numbers, skill growth and a written summary.
import { fmtDate } from './dates'
import { avgRating, courseHours, hoursOf } from './training'

const r1 = (n) => Math.round(n * 10) / 10

/** The courses a report can be about, for the choice at the top: [enrolment id, name]. The start date tells two runs of one course apart. */
export const reportCourses = (studentId, { enrolments, courses }) => {
  const ens = enrolments.filter((e) => e.studentId === studentId && e.status !== 'Cancelled'), name = (e) => courses.find((c) => c.id === e.courseId)?.name || 'Course'
  return ens.map((e) => [e.id, ens.some((x) => x !== e && x.courseId === e.courseId) && e.startDate ? `${name(e)}, from ${fmtDate(e.startDate)}` : name(e)])
}

/** only: the id of one enrolment, for a report about that course alone. */
export function buildReport(student, { enrolments, sessions, courses, memberName }, only = '') {
  const ens = enrolments.filter((e) => e.studentId === student.id && e.status !== 'Cancelled' && (!only || e.id === only))
  const all = sessions.filter((s) => s.studentId === student.id && s.status !== 'Cancelled' && (!only || s.enrolmentId === only)).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))
  const done = all.filter((s) => s.status === 'Completed')
  const held = all.filter((s) => s.status === 'Completed' || s.status === 'Missed')
  const present = held.filter((s) => s.attendance === 'Present' || s.attendance === 'Late').length
  const planned = ens.reduce((n, e) => n + (e.sessionsPlanned || 0), 0)

  const hours = ens.map((e) => courseHours(e, all, courses.find((c) => c.id === e.courseId))).reduce((a, h) => ({ done: Math.round((a.done + h.done) * 100) / 100, total: Math.round((a.total + h.total) * 100) / 100 }), { done: 0, total: 0 })

  // Skill levels: average of the first third vs the last third of the sessions where that skill was rated. Courses rate different skills.
  const rated = done.filter((s) => avgRating(s.ratings) > 0)
  const skillNames = [...new Set(rated.flatMap((s) => Object.keys(s.ratings).filter((k) => Number(s.ratings[k]) > 0)))]
  const avgOf = (list, k) => { const v = list.map((s) => Number(s.ratings[k])).filter((n) => n > 0); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0 }
  const skills = skillNames.map((k) => {
    const own = rated.filter((s) => Number(s.ratings[k]) > 0), third = Math.max(1, Math.ceil(own.length / 3))
    const start = avgOf(own.slice(0, third), k), now = avgOf(own.slice(-third), k)
    return { skill: k, start: r1(start), now: r1(now), change: r1(now - start), overall: r1(avgOf(rated, k)) }
  }).sort((a, b) => b.now - a.now)
  const trend = rated.map((s) => ({ date: s.date, avg: r1(avgRating(s.ratings)), topics: s.topics }))
  const overall = rated.length ? r1(rated.reduce((n, s) => n + avgRating(s.ratings), 0) / rated.length) : 0

  const first = student.name.split(' ')[0]
  const courseNames = ens.map((e) => courses.find((c) => c.id === e.courseId)?.name).filter(Boolean)
  const attendance = held.length ? Math.round((present / held.length) * 100) : null
  const strongest = skills[0]
  const improved = [...skills].sort((a, b) => b.change - a.change)[0]
  const focus = skills.length > 1 ? skills[skills.length - 1] : null
  const parts = []
  parts.push(`${first} has completed ${done.length}${planned ? ` of ${planned}` : ''} sessions${courseNames.length ? ` of ${courseNames.join(' and ')}` : ''}${attendance !== null ? `, with ${attendance}% attendance` : ''}.`)
  if (strongest) parts.push(`${first}'s strongest area is ${strongest.skill.toLowerCase()} (${strongest.now}/5).`)
  if (improved && improved.change >= 0.5) parts.push(`The biggest improvement is in ${improved.skill.toLowerCase()}, up ${improved.change} point${improved.change === 1 ? '' : 's'} since the first sessions.`)
  if (focus && focus.skill !== strongest?.skill) parts.push(`Next, we will focus on ${focus.skill.toLowerCase()} (${focus.now}/5).`)
  if (overall) parts.push(overall >= 4 ? `Overall, ${first} is doing excellent work.` : overall >= 3 ? `Overall, ${first} is making good, steady progress.` : `${first} is building confidence and benefits from extra support and practice.`)

  return {
    ens, all, done, planned, hours, attendance, overall, skills, trend, summary: parts.join(' '),
    // Every class that was held, by course, first to last. Missed classes have no number, because they are not one of the planned classes.
    byCourse: ens.map((e) => {
      let n = 0
      const rows = held.filter((s) => s.enrolmentId === e.id).map((s) => ({ s, n: s.status === 'Completed' ? ++n : 0, minutes: Math.round(hoursOf(s) * 60), trainer: memberName(s.trainerId), avg: r1(avgRating(s.ratings)) }))
      return { id: e.id, name: courses.find((c) => c.id === e.courseId)?.name || 'Course', planned: e.sessionsPlanned || 0, rows }
    }).filter((g) => g.rows.length),
    trainers: [...new Set(ens.map((e) => memberName(e.trainerId)))],
    courseNames,
    period: all.length ? [all[0].date, (done.at(-1) || all.at(-1)).date] : null,
  }
}
