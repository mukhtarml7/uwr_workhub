// Builds a student report from session records: numbers, skill growth and a written summary.
import { avgRating } from './training'

const r1 = (n) => Math.round(n * 10) / 10

export function buildReport(student, { enrolments, sessions, courses, memberName }) {
  const ens = enrolments.filter((e) => e.studentId === student.id && e.status !== 'Cancelled')
  const all = sessions.filter((s) => s.studentId === student.id && s.status !== 'Cancelled').sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))
  const done = all.filter((s) => s.status === 'Completed')
  const held = all.filter((s) => s.status === 'Completed' || s.status === 'Missed')
  const present = held.filter((s) => s.attendance === 'Present' || s.attendance === 'Late').length
  const planned = ens.reduce((n, e) => n + (e.sessionsPlanned || 0), 0)

  // Skill levels: average of the first third vs the last third of rated sessions.
  const rated = done.filter((s) => avgRating(s.ratings) > 0)
  const skillNames = [...new Set(rated.flatMap((s) => Object.keys(s.ratings).filter((k) => Number(s.ratings[k]) > 0)))]
  const avgOf = (list, k) => { const v = list.map((s) => Number(s.ratings[k])).filter((n) => n > 0); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0 }
  const third = Math.max(1, Math.ceil(rated.length / 3))
  const skills = skillNames.map((k) => {
    const start = avgOf(rated.slice(0, third), k), now = avgOf(rated.slice(-third), k)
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
  if (improved && improved.change >= 0.5) parts.push(`The biggest improvement is in ${improved.skill.toLowerCase()}, up ${improved.change} points since the first sessions.`)
  if (focus && focus.skill !== strongest?.skill) parts.push(`Next, we will focus on ${focus.skill.toLowerCase()} (${focus.now}/5).`)
  if (overall) parts.push(overall >= 4 ? `Overall, ${first} is doing excellent work.` : overall >= 3 ? `Overall, ${first} is making good, steady progress.` : `${first} is building confidence and benefits from extra support and practice.`)

  return {
    ens, all, done, planned, attendance, overall, skills, trend, summary: parts.join(' '),
    comments: done.filter((s) => s.feedback).slice(-6).reverse().map((s) => ({ date: s.date, text: s.feedback, trainer: memberName(s.trainerId) })),
    topics: done.map((s) => s.topics).filter(Boolean),
    homework: [...done].reverse().find((s) => s.homework)?.homework || '',
    trainers: [...new Set(ens.map((e) => memberName(e.trainerId)))],
    courseNames,
    period: all.length ? [all[0].date, (done.at(-1) || all.at(-1)).date] : null,
  }
}
