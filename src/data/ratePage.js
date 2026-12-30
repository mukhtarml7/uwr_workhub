// Demo mode only: the page behind a rating link reads and writes the sample data of this browser, the way wh_rating_open and wh_rating_answer do.
import { isLow, ratersOf } from './performance'
const KEY = 'uwr-workhub-v7'
const data = () => JSON.parse(localStorage.getItem(KEY) || '{}')
const missing = () => Promise.reject(Object.assign(new Error('not found'), { status: 404 }))
const shape = (db, r) => {
  const s = db.students.find((x) => x.id === r.studentId), done = db.sessions.filter((x) => x.studentId === r.studentId && x.status === 'Completed')
  return { kind: r.kind, about: r.about, child: s?.name.split(' ')[0] ?? '', trainers: r.trainerIds.map((id) => db.members.find((m) => m.id === id)?.name), answered: !!r.answeredAt,
    certificate: r.answeredAt && r.kind === 'End of course' && s ? { name: s.name, course: r.about, classes: done.length, date: done.map((x) => x.date).sort().at(-1) } : null }
}
export const demoOpenRating = async (token) => { const db = data(), r = db.ratings?.find((x) => x.token === token); return r ? shape(db, r) : missing() }
export const demoAnswerRating = async (token, a) => {
  const db = data(), r = db.ratings?.find((x) => x.token === token)
  if (!r) return missing()
  if (!r.answeredAt) {
    Object.assign(r, a, { comment: a.comment.trim(), answeredAt: new Date().toISOString(), problem: '' })
    const who = [...new Set([...db.members.filter((m) => m.isOwner).map((m) => m.id), ...r.trainerIds.flatMap((id) => ratersOf(db.members.find((m) => m.id === id) ?? {}, db.members))])].filter((id) => !r.trainerIds.includes(id))
    const title = isLow(r) ? 'Low rating: ' : r.next === 'No' ? 'Will not continue: ' : r.next === 'Maybe' ? 'Not sure about the next course: ' : ''
    if (title) db.notifications.push(...who.map((memberId, i) => ({ id: `rt${r.id}${i}`, memberId, title: title + (db.students.find((s) => s.id === r.studentId)?.name ?? r.about), body: r.comment, link: `/performance?view=ratings&show=${r.id}`, automationId: '', createdAt: r.answeredAt })))
    localStorage.setItem(KEY, JSON.stringify(db))
  }
  return shape(db, r)
}
