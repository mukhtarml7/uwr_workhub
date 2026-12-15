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
  members: { table: 'wh_members', fields: { name: 'name', email: 'email', role: 'role', team: 'team', access: 'access', userId: 'user_id', phone: 'phone', notifyEmail: 'notify_email', notifyWhatsapp: 'notify_whatsapp', isTrainer: 'is_trainer', isOwner: 'is_owner' } },
  projects: { table: 'wh_projects', fields: { key: 'key', name: 'name', client: 'client', team: 'team', status: 'status', ownerId: 'owner_id', start: 'start', due: 'due', description: 'description' } },
  tasks: { table: 'wh_tasks', fields: { title: 'title', projectId: 'project_id', assigneeId: 'assignee_id', status: 'status', priority: 'priority', due: 'due', type: 'type', description: 'description', start: 'start', estimate: 'estimate', labels: 'labels', parentId: 'parent_id', reporterId: 'reporter_id', number: 'number', updatedAt: 'updated_at', createdAt: 'created_at' } },
  comments: { table: 'wh_comments', fields: { taskId: 'task_id', body: 'body', authorId: 'author_id', createdAt: 'created_at' } },
  attachments: { table: 'wh_attachments', fields: { taskId: 'task_id', kind: 'kind', name: 'name', url: 'url', path: 'path', size: 'size', mime: 'mime', authorId: 'author_id', createdAt: 'created_at' } },
  activity: { table: 'wh_activity', readOnly: true, fields: { taskId: 'task_id', actorId: 'actor_id', field: 'field', oldValue: 'old_value', newValue: 'new_value', createdAt: 'created_at' } },
  availability: { table: 'wh_availability', fields: { memberId: 'member_id', weekStart: 'week_start', day: 'day', start: 'start_time', end: 'end_time', note: 'note' } },
  courses: { table: 'wh_courses', fields: { name: 'name', level: 'level', sessionsPlanned: 'sessions_planned', skills: 'skills', description: 'description', programId: 'program_id', audience: 'audience', duration: 'duration', format: 'format', outcomes: 'outcomes', builds: 'builds', price: 'price', pitch: 'pitch', faq: 'faq', brochureUrl: 'brochure_url', sampleUrl: 'sample_url', published: 'published', createdAt: 'created_at' } },
  students: { table: 'wh_students', fields: { name: 'name', school: 'school', grade: 'grade', className: 'class_name', guardianName: 'guardian_name', guardianPhone: 'guardian_phone', guardianEmail: 'guardian_email', notifyGuardian: 'notify_guardian', status: 'status', notes: 'notes', driveFolderUrl: 'drive_folder_url', createdAt: 'created_at' } },
  enrolments: { table: 'wh_enrolments', fields: { studentId: 'student_id', courseId: 'course_id', trainerId: 'trainer_id', sessionsPlanned: 'sessions_planned', startDate: 'start_date', status: 'status', createdAt: 'created_at' } },
  sessions: { table: 'wh_sessions', fields: { enrolmentId: 'enrolment_id', studentId: 'student_id', trainerId: 'trainer_id', date: 'date', start: 'start_time', end: 'end_time', location: 'location', status: 'status', attendance: 'attendance', topics: 'topics', ratings: 'ratings', feedback: 'feedback', homework: 'homework', feedbackAt: 'feedback_at', bookingNotify: 'booking_notify', bookingAlert: 'booking_alert', bookingAlertAt: 'booking_alert_at', createdAt: 'created_at' } },
  trainings: { table: 'wh_trainings', fields: { title: 'title', location: 'location', mode: 'mode', trainerId: 'trainer_id', date: 'date', time: 'time', durationHrs: 'duration_hrs', participants: 'participants', status: 'status', notes: 'notes' } },
  dailyReports: { table: 'wh_daily_reports', fields: { memberId: 'member_id', date: 'date', items: 'items', summary: 'summary', blockers: 'blockers', hours: 'hours', submittedAt: 'submitted_at', managerNote: 'manager_note', reviewerId: 'reviewer_id', reviewedAt: 'reviewed_at', updatedAt: 'updated_at', createdAt: 'created_at' } },
  programs: { table: 'wh_programs', fields: { name: 'name', active: 'active', sort: 'sort' } },
  leads: { table: 'wh_leads', fields: { enquiryDate: 'enquiry_date', parentName: 'parent_name', studentName: 'student_name', grade: 'grade', phone: 'phone', programId: 'program_id', source: 'source', campaignId: 'campaign_id', ownerId: 'owner_id', status: 'status', trialDate: 'trial_date', nextFollowUp: 'next_follow_up', closedDate: 'closed_date', fee: 'fee', reasonLost: 'reason_lost', notes: 'notes', firstContactAt: 'first_contact_at', unpaidSince: 'unpaid_since', createdAt: 'created_at' } },
  targets: { table: 'wh_targets', fields: { month: 'month', programId: 'program_id', focus: 'focus', enrolmentTarget: 'enrolment_target', conversionRate: 'conversion_rate' } },
  campaigns: { table: 'wh_campaigns', fields: { name: 'name', programId: 'program_id', startDate: 'start_date', endDate: 'end_date', channels: 'channels', budget: 'budget', spent: 'spent', notes: 'notes', approved: 'approved' } },
  mktContent: { table: 'wh_mkt_content', fields: { date: 'date', channel: 'channel', programId: 'program_id', contentType: 'content_type', topic: 'topic', ownerId: 'owner_id', status: 'status', link: 'link', enquiries: 'enquiries' } },
  activities: { table: 'wh_activities', fields: { name: 'name', type: 'type', programId: 'program_id', startDate: 'start_date', endDate: 'end_date', ownerId: 'owner_id', beforeStatus: 'before_status', duringStatus: 'during_status', afterStatus: 'after_status', enquiries: 'enquiries', enrolled: 'enrolled', notes: 'notes' } },
  websiteLog: { table: 'wh_website_log', fields: { date: 'date', page: 'page', changeType: 'change_type', what: 'what', doneBy: 'done_by', approvedBy: 'approved_by', status: 'status' } },
  teamReports: { table: 'wh_team_reports', fields: { team: 'team', weekStart: 'week_start', numbers: 'numbers', answers: 'answers', submittedBy: 'submitted_by', submittedAt: 'submitted_at', reviewNote: 'review_note', reviewedAt: 'reviewed_at' } },
  teamActions: { table: 'wh_team_actions', fields: { team: 'team', weekOf: 'week_of', action: 'action', ownerId: 'owner_id', due: 'due', status: 'status', notes: 'notes', meetingId: 'meeting_id', createdAt: 'created_at' } },
  meetings: { table: 'wh_meetings', fields: { title: 'title', teams: 'teams', date: 'date', attendees: 'attendees', agenda: 'agenda', notes: 'notes', decisions: 'decisions', createdBy: 'created_by', updatedAt: 'updated_at', createdAt: 'created_at' } },
  automations: { table: 'wh_automations', fields: { name: 'name', preset: 'preset', trigger: 'trigger', config: 'config', action: 'action', params: 'params', enabled: 'enabled', createdBy: 'created_by', runCount: 'run_count', lastRunAt: 'last_run_at', createdAt: 'created_at' } },
  notifications: { table: 'wh_notifications', fields: { memberId: 'member_id', title: 'title', body: 'body', link: 'link', automationId: 'automation_id', createdAt: 'created_at' } },
  content: { table: 'wh_content', fields: { title: 'title', type: 'type', stage: 'stage', ownerId: 'owner_id', reviewerId: 'reviewer_id', due: 'due', link: 'link' } },
}

// Columns where an empty form value must be stored as null (dates, numbers and links to other rows).
const NULLABLE = /(_id|_date|_at|^due|^start|^date|^estimate|^hours|^fee|^next_follow_up|^unpaid_since|^done_by|^approved_by|^submitted_by)$/
// Columns the database fills in itself.
const SERVER_SET = new Set(['number', 'updated_at', 'created_at', 'author_id', 'feedback_at', 'drive_folder_url', 'first_contact_at', 'unpaid_since', 'is_owner', 'preset', 'created_by', 'run_count', 'last_run_at', 'booking_alert', 'booking_alert_at'])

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
    item.isTrainer = !!row.is_trainer
    item.isOwner = !!row.is_owner
  }
  if (collection === 'availability') { item.start = String(row.start_time).slice(0, 5); item.end = String(row.end_time).slice(0, 5); item.day = Number(row.day) }
  if (collection === 'students') item.notifyGuardian = row.notify_guardian !== false
  if (collection === 'sessions') { item.start = String(row.start_time).slice(0, 5); item.end = String(row.end_time).slice(0, 5); item.ratings = row.ratings ?? {} }
  if (collection === 'courses') { item.skills = row.skills ?? []; item.sessionsPlanned = Number(row.sessions_planned ?? 0); item.published = row.published !== false }
  if (collection === 'meetings') { item.teams = row.teams ?? []; item.attendees = row.attendees ?? [] }
  if (collection === 'enrolments') item.sessionsPlanned = Number(row.sessions_planned ?? 0)
  if (collection === 'dailyReports') { item.items = Array.isArray(row.items) ? row.items : []; item.hours = row.hours == null ? '' : Number(row.hours) }
  if (collection === 'leads') item.fee = row.fee == null ? '' : Number(row.fee)
  if (collection === 'targets') { item.enrolmentTarget = Number(row.enrolment_target ?? 0); item.conversionRate = Number(row.conversion_rate ?? 0.3); item.focus = !!row.focus }
  if (collection === 'campaigns') { item.budget = Number(row.budget ?? 0); item.spent = Number(row.spent ?? 0); item.approved = !!row.approved }
  if (collection === 'mktContent') item.enquiries = Number(row.enquiries ?? 0)
  if (collection === 'activities') { item.enquiries = Number(row.enquiries ?? 0); item.enrolled = Number(row.enrolled ?? 0) }
  if (collection === 'teamReports') { item.numbers = row.numbers ?? {}; item.answers = row.answers ?? {} }
  if (collection === 'programs') { item.active = row.active !== false; item.sort = Number(row.sort ?? 0) }
  if (collection === 'automations') { item.config = row.config ?? {}; item.params = row.params ?? {}; item.enabled = !!row.enabled; item.runCount = Number(row.run_count ?? 0); item.preset = row.preset ?? '' }
  if (collection === 'attachments') item.size = Number(row.size ?? 0)
  if (collection === 'trainings') {
    item.durationHrs = Number(row.duration_hrs ?? 0)
    item.participants = Number(row.participants ?? 0)
  }
  return item
}
