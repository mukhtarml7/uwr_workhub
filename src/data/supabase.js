/* global __SUPABASE_URL__, __SUPABASE_KEY__ */
import { createClient } from '@supabase/supabase-js'

const url = __SUPABASE_URL__
const key = __SUPABASE_KEY__

export const supabase = url && key
  ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } })
  : null

// App collection name -> table and the columns we send (app field -> db column).
export const TABLES = {
  members: { table: 'wh_members', fields: { name: 'name', email: 'email', role: 'role', team: 'team', access: 'access', userId: 'user_id' } },
  projects: { table: 'wh_projects', fields: { name: 'name', client: 'client', team: 'team', status: 'status', ownerId: 'owner_id', start: 'start', due: 'due', description: 'description' } },
  tasks: { table: 'wh_tasks', fields: { title: 'title', projectId: 'project_id', assigneeId: 'assignee_id', status: 'status', priority: 'priority', due: 'due' } },
  trainings: { table: 'wh_trainings', fields: { title: 'title', location: 'location', mode: 'mode', trainerId: 'trainer_id', date: 'date', time: 'time', durationHrs: 'duration_hrs', participants: 'participants', status: 'status', notes: 'notes' } },
  content: { table: 'wh_content', fields: { title: 'title', type: 'type', stage: 'stage', ownerId: 'owner_id', reviewerId: 'reviewer_id', due: 'due', link: 'link' } },
}

// Columns where an empty form value must be stored as null (dates and links to other rows).
const NULLABLE = /(_id|^due|^start|^date)$/

export const toRow = (collection, item) => {
  const row = {}
  for (const [field, col] of Object.entries(TABLES[collection].fields)) {
    if (!(field in item)) continue
    const v = item[field]
    row[col] = v === '' && NULLABLE.test(col) ? null : v
  }
  return row
}

export const fromRow = (collection, row) => {
  const item = { id: row.id }
  for (const [field, col] of Object.entries(TABLES[collection].fields)) item[field] = row[col] ?? ''
  if (collection === 'trainings') {
    item.durationHrs = Number(row.duration_hrs ?? 0)
    item.participants = Number(row.participants ?? 0)
  }
  return item
}
