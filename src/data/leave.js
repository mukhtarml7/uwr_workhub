// Approved leave of trainers. It comes from UWR Leave by itself, every minute (supabase/v37_leave.sql); WorkHub never changes it.
// Only who is away and when: the kind of leave and the reason stay in UWR Leave.
import { addDaysIso, fmtDate, toMin, today } from './dates'
import { batchClasses } from './batches'
import { meetsOn } from './schools'
import { takes } from './training'

/** Half a day off: "until 15:00" or "from 15:00". Empty for whole days. */
export const leaveHalf = (l) => (l.to !== '24:00' ? `until ${l.to}` : l.from !== '00:00' ? `from ${l.from}` : '')
export const leaveDates = (l) => (l.start === l.end ? [fmtDate(l.start), leaveHalf(l)].filter(Boolean).join(', ') : `${fmtDate(l.start)} to ${fmtDate(l.end)}`)
/** After the word "leave": "until 9 Jan", or for one day "on 9 Jan". */
export const leaveTill = (l) => (l.start === l.end ? `on ${leaveDates(l)}` : `until ${fmtDate(l.end)}`)

/** The leave this person has on a day, or at a time of that day. */
export const leaveOn = (leave, memberId, date, start = '00:00', end = '24:00') =>
  leave.find((l) => l.memberId === memberId && l.start <= date && date <= l.end && toMin(l.from) < toMin(end) && toMin(start) < toMin(l.to))

/** What is still booked for a trainer during their leave: { id, date, time, title, to }. The alert in the database counts the same things. */
export function bookedInLeave(l, { sessions, trials, practices, competitions, schoolGroups, students, batches }) {
  const hit = (x) => takes(x, l.memberId) && x.date >= today() && leaveOn([l], l.memberId, x.date, x.start, x.end)
  const mine = sessions.filter((s) => s.status === 'Scheduled' && hit(s)), out = []
  mine.filter((s) => !s.batchId).forEach((s) => out.push({ id: s.id, date: s.date, time: s.start, title: students.find((x) => x.id === s.studentId)?.name ?? 'Class', to: `/sessions?open=${s.id}` }))
  batchClasses(mine).forEach((c) => out.push({ id: c.key, date: c.date, time: c.start, title: batches.find((b) => b.id === c.batchId)?.name ?? 'Batch', to: `/sessions?class=${c.key}` }))
  trials.filter((t) => t.status === 'Booked' && hit(t)).forEach((t) => out.push({ id: t.id, date: t.date, time: t.start, title: `Trial, ${t.childName}`, to: `/sessions?open=${t.id}` }))
  practices.filter((p) => p.status === 'Scheduled' && hit(p)).forEach((p) => out.push({ id: p.id, date: p.date, time: p.start, title: `Training, ${competitions.find((c) => c.id === p.competitionId)?.name ?? 'competition'}`, to: `/sessions?practice=${p.id}` }))
  const groups = schoolGroups.filter((g) => g.trainerIds.includes(l.memberId))
  for (let d = l.start > today() ? l.start : today(); groups.length && d <= l.end; d = addDaysIso(d, 1)) {
    groups.filter((g) => meetsOn(g, d) && leaveOn([l], l.memberId, d, g.start || '00:00', g.end || '24:00')).forEach((g) => out.push({ id: g.id + d, date: d, time: g.start, title: `${g.name}, ${g.school}`, to: `/schools/${g.id}` }))
  }
  return out.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
}
