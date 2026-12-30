// Competition training: who trains, who came, and what a batch for a competition does to its trainings. Rules live in supabase/v41_competition_training.sql.
import { addDaysIso, fmtDate, today } from './dates'
import { isOver } from './competitions'
import { leaveOn } from './leave'
import { takes, trainerSlotStatus } from './training'

export const CAME = ['Present', 'Late', 'Absent']
const starts = (p) => Date.parse(`${p.date}T${p.start}:00+04:00`), ends = (p) => Date.parse(`${p.date}T${p.end}:00+04:00`) // Dubai time, like the classes
export const isComing = (p) => p.status === 'Scheduled' && starts(p) > Date.now()
/** Over, and nobody has marked who came. */
export const isUnmarked = (p) => p.status === 'Scheduled' && ends(p) <= Date.now()

/** The students a training is for, as things stand now: the batch, the team, or everybody in the competition. */
export const groupIds = (p, entries) => entries.filter((e) => e.competitionId === p.competitionId && e.status !== 'Withdrawn' && (p.batchId ? e.batchId === p.batchId : !p.teamId || e.teamId === p.teamId)).map((e) => e.studentId)
/** The students to show: once it is marked, the ones who were marked. */
export const studentsOf = (p, entries) => (p.status === 'Done' ? Object.keys(p.attendance) : [...new Set([...Object.keys(p.attendance), ...groupIds(p, entries)])])
export const groupName = (p, { batches, compTeams }) => (p.batchId ? batches.find((b) => b.id === p.batchId)?.name ?? 'Batch' : p.teamId ? `Team ${compTeams.find((t) => t.id === p.teamId)?.name ?? ''}`.trim() : 'Everyone in it')
export const cameText = (p) => { const all = Object.values(p.attendance); return `${all.filter((v) => v !== 'Absent').length} of ${all.length} came` }

/** What one student came to: { came, of }. */
export const attended = (studentId, practices) => { const mine = practices.filter((p) => p.status === 'Done' && p.attendance[studentId]); return { came: mine.filter((p) => p.attendance[studentId] !== 'Absent').length, of: mine.length } }

/** The groups of a competition this person may add a training for. Mirrors wh_practice_may_add. */
export function groupsFor(c, { batches, compTeams, can, me }) {
  const all = can('competitions') || c.coachId === me
  return [
    ...(all ? [{ key: '', label: 'Everyone in the competition' }] : []),
    ...compTeams.filter((t) => t.competitionId === c.id && (all || t.coachId === me)).map((t) => ({ key: `t:${t.id}`, teamId: t.id, label: `Team ${t.name}` })),
    ...batches.filter((b) => b.competitionId === c.id && b.status === 'Active' && (can('competitions') || takes(b, me))).map((b) => ({ key: `b:${b.id}`, batchId: b.id, label: `Batch ${b.name}`, batch: b })),
  ]
}
/** The competitions this person may add a training for: running ones, and any that ended in the last two weeks. */
export const trainable = (store) => store.competitions.filter((c) => (!isOver(c) || (c.endDate || c.eventDate) >= addDaysIso(today(), -14)) && groupsFor(c, store).length)

/** Of these trainers, the ones who can take this time. */
export const freeOf = (ids, date, start, end, ctx) => ids.filter((id) => !['busy', 'leave'].includes(trainerSlotStatus(id, date, start, end, ctx)))

/** The trainings of a batch for some weeks: { rows, busy, leave, without }. Days the main trainer can't take are left out, and other trainers only on the days they can't come. */
export function planPractices(b, from, weeks, ctx) {
  const out = { rows: [], busy: [], leave: [], without: [] }
  for (let i = 0; i < weeks * 7; i++) {
    const date = addDaysIso(from, i)
    if (!b.days.includes((new Date(`${date}T00:00:00`).getDay() + 6) % 7) || ctx.practices.some((p) => p.batchId === b.id && p.date === date && p.status !== 'Cancelled')) continue
    const st = trainerSlotStatus(b.trainerId, date, b.start, b.end, ctx)
    if (st === 'leave' || st === 'busy') { out[st].push(date); continue }
    const co = freeOf(b.coTrainerIds || [], date, b.start, b.end, ctx)
    ;(b.coTrainerIds || []).filter((id) => !co.includes(id)).forEach((who) => out.without.push({ who, date }))
    out.rows.push({ competitionId: b.competitionId, batchId: b.id, teamId: '', date, start: b.start, end: b.end, trainerIds: [b.trainerId, ...co], location: b.location, status: 'Scheduled', attendance: {}, note: '' })
  }
  return out
}
/** "Reema is not free on 4 Jan and 11 Jan." for every other trainer who misses a class. */
export const withoutText = (without, memberName) => [...new Set(without.map((x) => x.who))].map((id) => `${memberName(id)} can’t come on ${without.filter((x) => x.who === id).map((x) => fmtDate(x.date)).join(', ')} and is left out then.`).join(' ')

/** Demo mode only: the trainings ahead follow a change of their batch, like wh_batches_practices in the database. */
export function demoFollow(db, was) {
  const b = db.batches.find((x) => x.id === was.id)
  if (!b.competitionId) return db
  return { ...db, practices: db.practices.map((p) => (p.batchId === b.id && isComing(p) && p.start === was.start
    ? { ...p, start: b.start, end: b.end, location: b.location, trainerIds: [b.trainerId, ...(b.coTrainerIds || []).filter((id) => !leaveOn(db.leave, id, p.date, b.start, b.end) && freeOf([id], p.date, b.start, b.end, { ...db, batchId: b.id }).length)] } : p)) }
}
