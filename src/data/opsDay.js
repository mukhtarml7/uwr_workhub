// Who has finished their classes for a day, with every report in. The alert in the database follows the same rule (wh_day_check).
import { meetsOn } from './schools'

const endedAt = (date, end) => Date.parse(`${date}T${end || '18:00'}:00+04:00`) <= Date.now()

/** One row per trainer who has something that day: { id, items: [{ id, time, title, state: 'in' | 'missing' | 'coming', to }] }. */
export function dayByTrainer(date, { sessions, trials, practices, competitions, schoolGroups, schoolLogs, students }) {
  const by = {}
  const put = (id, item) => { if (id) (by[id] ||= []).push(item) }
  const state = (done, end) => (done ? 'in' : endedAt(date, end) ? 'missing' : 'coming')
  sessions.filter((s) => s.date === date && s.status !== 'Cancelled').forEach((s) => put(s.trainerId, { id: s.id, time: s.start, title: students.find((x) => x.id === s.studentId)?.name ?? 'Class', state: state(s.status !== 'Scheduled', s.end), to: `/sessions?open=${s.id}` }))
  trials.filter((t) => t.date === date && ['Booked', 'Done', 'No-show'].includes(t.status)).forEach((t) => put(t.trainerId, { id: t.id, time: t.start, title: `${t.childName}, trial`, state: state(t.status !== 'Booked', t.end), to: `/sessions?open=${t.id}` }))
  practices.filter((p) => p.date === date && p.status !== 'Cancelled').forEach((p) => p.trainerIds.forEach((id) => put(id, { id: p.id, time: p.start, title: `Training, ${competitions.find((c) => c.id === p.competitionId)?.name ?? 'competition'}`, state: state(p.status === 'Done', p.end), to: `/sessions?practice=${p.id}` })))
  schoolGroups.filter((g) => meetsOn(g, date) || schoolLogs.some((l) => l.groupId === g.id && l.kind === 'session' && l.date === date))
    .forEach((g) => g.trainerIds.forEach((id) => put(id, { id: g.id, time: g.start, title: `${g.name}, ${g.school}`, state: state(schoolLogs.some((l) => l.groupId === g.id && l.date === date), g.end), to: `/schools/${g.id}` })))
  return Object.entries(by).map(([id, items]) => ({ id, items: items.sort((a, b) => (a.time || '').localeCompare(b.time || '')) }))
}
