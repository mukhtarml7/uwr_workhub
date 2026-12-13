/* global __SUPABASE_URL__, __SUPABASE_KEY__ */
import { createClient } from '@supabase/supabase-js'

const url = __SUPABASE_URL__
const key = __SUPABASE_KEY__
export const SUPABASE_URL = url

export const supabase = url && key
  ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } })
  : null

// App collection name -> table and the columns we send (app field -> db column).
export const TABLES = {
  members: { table: 'wh_members', fields: { name: 'name', email: 'email', role: 'role', team: 'team', access: 'access', userId: 'user_id', phone: 'phone', notifyEmail: 'notify_email', notifyWhatsapp: 'notify_whatsapp' } },
  projects: { table: 'wh_projects', fields: { key: 'key', name: 'name', client: 'client', team: 'team', status: 'status', ownerId: 'owner_id', start: 'start', due: 'due', description: 'description' } },
  tasks: { table: 'wh_tasks', fields: { title: 'title', projectId: 'project_id', assigneeId: 'assignee_id', status: 'status', priority: 'priority', due: 'due', type: 'type', description: 'description', start: 'start', estimate: 'estimate', labels: 'labels', parentId: 'parent_id', reporterId: 'reporter_id', number: 'number', updatedAt: 'updated_at', createdAt: 'created_at' } },
  comments: { table: 'wh_comments', fields: { taskId: 'task_id', body: 'body', authorId: 'author_id', createdAt: 'created_at' } },
  attachments: { table: 'wh_attachments', fields: { taskId: 'task_id', kind: 'kind', name: 'name', url: 'url', path: 'path', size: 'size', mime: 'mime', authorId: 'author_id', createdAt: 'created_at' } },
  activity: { table: 'wh_activity', readOnly: true, fields: { taskId: 'task_id', actorId: 'actor_id', field: 'field', oldValue: 'old_value', newValue: 'new_value', createdAt: 'created_at' } },
  availability: { table: 'wh_availability', fields: { memberId: 'member_id', weekStart: 'week_start', day: 'day', start: 'start_time', end: 'end_time', note: 'note' } },
  trainings: { table: 'wh_trainings', fields: { title: 'title', location: 'location', mode: 'mode', trainerId: 'trainer_id', date: 'date', time: 'time', durationHrs: 'duration_hrs', participants: 'participants', status: 'status', notes: 'notes' } },
  content: { table: 'wh_content', fields: { title: 'title', type: 'type', stage: 'stage', ownerId: 'owner_id', reviewerId: 'reviewer_id', due: 'due', link: 'link' } },
}

// Columns where an empty form value must be stored as null (dates, numbers and links to other rows).
const NULLABLE = /(_id|^due|^start|^date|^estimate)$/
// Columns the database fills in itself.
const SERVER_SET = new Set(['number', 'updated_at', 'created_at', 'author_id'])

export const toRow = (collection, item) => {
  const row = {}
  for (const [field, col] of Object.entries(TABLES[collection].fields)) {
    if (!(field in item) || SERVER_SET.has(col)) continue
    const v = item[field]
    row[col] = v === '' && NULLABLE.test(col) ? null : v
  }
  return row
}

export const fromRow = (collection, row) => {
  const item = { id: row.id }
  for (const [field, col] of Object.entries(TABLES[collection].fields)) item[field] = row[col] ?? ''
  if (collection === 'tasks') {
    item.labels = row.labels ?? []
    item.number = row.number ?? 0
    item.estimate = row.estimate ?? ''
  }
  if (collection === 'members') {
    item.notifyEmail = row.notify_email ?? true
    item.notifyWhatsapp = row.notify_whatsapp ?? false
  }
  if (collection === 'availability') { item.start = String(row.start_time).slice(0, 5); item.end = String(row.end_time).slice(0, 5); item.day = Number(row.day) }
  if (collection === 'attachments') item.size = Number(row.size ?? 0)
  if (collection === 'trainings') {
    item.durationHrs = Number(row.duration_hrs ?? 0)
    item.participants = Number(row.participants ?? 0)
  }
  return item
}
