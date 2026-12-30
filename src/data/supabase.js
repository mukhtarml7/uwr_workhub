/* global __SUPABASE_URL__, __SUPABASE_KEY__ */
import { cleanLines } from './outline'
import { countedFetch } from './saving'
import { createClient } from '@supabase/supabase-js'

const url = __SUPABASE_URL__
const key = __SUPABASE_KEY__
export const SUPABASE_URL = url

export const supabase = url && key
  ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true }, global: { fetch: countedFetch } })
  : null

// App collection name -> table and the columns we send (app field -> db column).
export const TABLES = {
  members: { table: 'wh_members', fields: { name: 'name', email: 'email', role: 'role', team: 'team', access: 'access', userId: 'user_id', phone: 'phone', notifyEmail: 'notify_email', notifyWhatsapp: 'notify_whatsapp', isTrainer: 'is_trainer', contentLead: 'content_lead', managerId: 'manager_id', alsoTeams: 'also_teams', isOwner: 'is_owner', areas: 'areas' } },
  projects: { table: 'wh_projects', fields: { key: 'key', name: 'name', client: 'client', team: 'team', status: 'status', ownerId: 'owner_id', start: 'start', due: 'due', description: 'description', color: 'color', contactName: 'contact_name', contactEmail: 'contact_email' } },
  tasks: { table: 'wh_tasks', fields: { title: 'title', projectId: 'project_id', assigneeId: 'assignee_id', status: 'status', priority: 'priority', due: 'due', type: 'type', description: 'description', start: 'start', estimate: 'estimate', labels: 'labels', parentId: 'parent_id', reporterId: 'reporter_id', number: 'number', color: 'color', updatedAt: 'updated_at', createdAt: 'created_at' } },
  comments: { table: 'wh_comments', fields: { taskId: 'task_id', body: 'body', authorId: 'author_id', createdAt: 'created_at' } },
  attachments: { table: 'wh_attachments', fields: { taskId: 'task_id', kind: 'kind', name: 'name', url: 'url', path: 'path', size: 'size', mime: 'mime', authorId: 'author_id', createdAt: 'created_at' } },
  activity: { table: 'wh_activity', readOnly: true, fields: { taskId: 'task_id', actorId: 'actor_id', field: 'field', oldValue: 'old_value', newValue: 'new_value', createdAt: 'created_at' } },
  availability: { table: 'wh_availability', fields: { memberId: 'member_id', weekStart: 'week_start', day: 'day', start: 'start_time', end: 'end_time', note: 'note' } },
  leave: { table: 'wh_leave', readOnly: true, fields: { memberId: 'member_id', start: 'start_date', end: 'end_date', from: 'from_time', to: 'to_time' } },
  courses: { table: 'wh_courses', fields: { name: 'name', level: 'level', sessionsPlanned: 'sessions_planned', skills: 'skills', description: 'description', programId: 'program_id', audience: 'audience', duration: 'duration', format: 'format', outcomes: 'outcomes', builds: 'builds', price: 'price', pitch: 'pitch', faq: 'faq', brochureUrl: 'brochure_url', sampleUrl: 'sample_url', overviewNote: 'overview_note', published: 'published', createdAt: 'created_at' } },
  students: { table: 'wh_students', fields: { name: 'name', school: 'school', grade: 'grade', className: 'class_name', guardianName: 'guardian_name', guardianPhone: 'guardian_phone', guardianEmail: 'guardian_email', notifyGuardian: 'notify_guardian', status: 'status', notes: 'notes', driveFolderUrl: 'drive_folder_url', createdAt: 'created_at' } },
  enrolments: { table: 'wh_enrolments', fields: { studentId: 'student_id', courseId: 'course_id', trainerId: 'trainer_id', sessionsPlanned: 'sessions_planned', courseHours: 'course_hours', classMinutes: 'class_minutes', startDate: 'start_date', status: 'status', batchId: 'batch_id', midcourseSentAt: 'midcourse_sent_at', createdAt: 'created_at' } },
  batches: { table: 'wh_batches', fields: { name: 'name', courseId: 'course_id', competitionId: 'competition_id', trainerId: 'trainer_id', coTrainerIds: 'co_trainer_ids', days: 'days', start: 'start_time', end: 'end_time', location: 'location', status: 'status', note: 'note', createdAt: 'created_at' } },
  sessions: { table: 'wh_sessions', fields: { batchId: 'batch_id', enrolmentId: 'enrolment_id', studentId: 'student_id', trainerId: 'trainer_id', coTrainerIds: 'co_trainer_ids', date: 'date', start: 'start_time', end: 'end_time', location: 'location', status: 'status', attendance: 'attendance', topics: 'topics', ratings: 'ratings', feedback: 'feedback', homework: 'homework', feedbackAt: 'feedback_at', bookingNotify: 'booking_notify', bookingAlert: 'booking_alert', bookingAlertAt: 'booking_alert_at', createdAt: 'created_at' } },
  schoolGroups: { table: 'wh_school_groups', fields: { kind: 'kind', school: 'school', name: 'name', grades: 'grades', trainerIds: 'trainer_ids', days: 'days', start: 'start_time', end: 'end_time', startDate: 'start_date', endDate: 'end_date', students: 'students', reportEvery: 'report_every', status: 'status', note: 'note', contactName: 'contact_name', contactEmail: 'contact_email', createdAt: 'created_at' } },
  schoolLogs: { table: 'wh_school_logs', fields: { groupId: 'group_id', trainerId: 'trainer_id', kind: 'kind', date: 'date', start: 'start_time', end: 'end_time', held: 'held', covered: 'covered', activities: 'activities', next: 'next', attendance: 'attendance', headcount: 'headcount', createdAt: 'created_at', updatedAt: 'updated_at' } },
  media: { table: 'wh_media', fields: { sessionId: 'session_id', logId: 'log_id', groupId: 'group_id', kind: 'kind', name: 'name', url: 'url', path: 'path', size: 'size', mime: 'mime', authorId: 'author_id', createdAt: 'created_at' } },
  trials: { table: 'wh_trials', fields: { leadId: 'lead_id', childName: 'child_name', grade: 'grade', parentName: 'parent_name', courseId: 'course_id', preferred: 'preferred', note: 'note', requestedBy: 'requested_by', status: 'status', trainerId: 'trainer_id', date: 'date', start: 'start_time', end: 'end_time', location: 'location', level: 'level', report: 'report', fitCourseId: 'fit_course_id', reportAt: 'report_at', studentId: 'student_id', createdAt: 'created_at' } },
  plans: { table: 'wh_plans', fields: { name: 'name', audience: 'audience', courseIds: 'course_ids', note: 'note', createdAt: 'created_at' } },
  planStudents: { table: 'wh_plan_students', fields: { planId: 'plan_id', studentId: 'student_id', courseIds: 'course_ids', startDate: 'start_date', endDate: 'end_date', status: 'status', note: 'note', started: 'started', finished: 'finished', createdAt: 'created_at' } },
  competitions: { table: 'wh_competitions', fields: { name: 'name', season: 'season', location: 'location', registerBy: 'register_by', eventDate: 'event_date', endDate: 'end_date', coachId: 'coach_id', link: 'link', fee: 'fee', note: 'note', createdAt: 'created_at' } },
  compTeams: { table: 'wh_competition_teams', fields: { competitionId: 'competition_id', name: 'name', number: 'number', coachId: 'coach_id', result: 'result', createdAt: 'created_at' } },
  entries: { table: 'wh_competition_entries', fields: { competitionId: 'competition_id', studentId: 'student_id', teamId: 'team_id', batchId: 'batch_id', status: 'status', feePaid: 'fee_paid', consent: 'consent', note: 'note', createdAt: 'created_at' } },
  practices: { table: 'wh_practices', fields: { competitionId: 'competition_id', batchId: 'batch_id', teamId: 'team_id', date: 'date', start: 'start_time', end: 'end_time', trainerIds: 'trainer_ids', location: 'location', status: 'status', attendance: 'attendance', note: 'note', markedBy: 'marked_by', createdBy: 'created_by', createdAt: 'created_at' } },
  trainings: { table: 'wh_trainings', fields: { title: 'title', location: 'location', mode: 'mode', trainerId: 'trainer_id', date: 'date', time: 'time', durationHrs: 'duration_hrs', participants: 'participants', status: 'status', notes: 'notes', contactName: 'contact_name', contactEmail: 'contact_email' } },
  checks: { table: 'wh_checks', fields: { memberId: 'member_id', weekStart: 'week_start', byId: 'by_id', work: 'work', trend: 'trend', note: 'note', createdAt: 'created_at' } },
  ratings: { table: 'wh_ratings', readOnly: true, fields: { kind: 'kind', about: 'about', trainerIds: 'trainer_ids', studentId: 'student_id', dueAt: 'due_at', sends: 'sends', lastSentAt: 'last_sent_at', problem: 'problem', enjoy: 'enjoy', teach: 'teach', ready: 'ready', next: 'next', comment: 'comment', answeredAt: 'answered_at', createdAt: 'created_at' } },
  todoLists: { table: 'wh_todo_lists', fields: { memberId: 'member_id', title: 'title', lines: 'lines', createdAt: 'created_at' } },
  requests: { table: 'wh_requests', fields: { memberId: 'member_id', kind: 'kind', area: 'area', level: 'level', title: 'title', detail: 'detail', status: 'status', answer: 'answer', decidedAt: 'decided_at', liveAt: 'live_at', createdAt: 'created_at' } },
  asks: { table: 'wh_asks', fields: { memberId: 'member_id', fromId: 'from_id', title: 'title', note: 'note', due: 'due', doneAt: 'done_at', createdAt: 'created_at' } },
  dailyReports: { table: 'wh_daily_reports', fields: { memberId: 'member_id', date: 'date', items: 'items', summary: 'summary', blockers: 'blockers', hours: 'hours', submittedAt: 'submitted_at', autoSent: 'auto_sent', managerNote: 'manager_note', reviewerId: 'reviewer_id', reviewedAt: 'reviewed_at', updatedAt: 'updated_at', createdAt: 'created_at' } },
  programs: { table: 'wh_programs', fields: { name: 'name', active: 'active', sort: 'sort' } },
  leads: { table: 'wh_leads', fields: { enquiryDate: 'enquiry_date', parentName: 'parent_name', studentName: 'student_name', grade: 'grade', phone: 'phone', programId: 'program_id', source: 'source', campaignId: 'campaign_id', ownerId: 'owner_id', status: 'status', trialDate: 'trial_date', nextFollowUp: 'next_follow_up', closedDate: 'closed_date', fee: 'fee', reasonLost: 'reason_lost', notes: 'notes', firstContactAt: 'first_contact_at', unpaidSince: 'unpaid_since', email: 'email', channel: 'channel', sheetId: 'sheet_id', adCampaign: 'ad_campaign', adsetName: 'adset_name', adName: 'ad_name', platform: 'platform', details: 'details', createdAt: 'created_at' } },
  leadSheets: { table: 'wh_lead_sheets', fields: { label: 'label', channel: 'channel', programId: 'program_id', campaignId: 'campaign_id', ownerId: 'owner_id', kind: 'kind', spreadsheetId: 'spreadsheet_id', spreadsheetName: 'spreadsheet_name', tab: 'tab', gid: 'gid', mapping: 'mapping', since: 'since', active: 'active', lastSyncedAt: 'last_synced_at', lastError: 'last_error', rowsRead: 'rows_read', createdAt: 'created_at' } },
  adSpend: { table: 'wh_ad_spend', fields: { weekStart: 'week_start', channel: 'channel', programId: 'program_id', campaignId: 'campaign_id', adCampaign: 'ad_campaign', adName: 'ad_name', amount: 'amount', results: 'results', fileName: 'file_name', createdAt: 'created_at' } },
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
const NULLABLE = /((?<!spreadsheet)_id|_date|_at|^due|^start|^date|^estimate|^hours|^fee|^next_follow_up|^unpaid_since|^done_by|^approved_by|^submitted_by|^register_by|^start_time|^end_time|^headcount|^course_hours|^class_minutes)$/
// Columns the database fills in itself.
const SERVER_SET = new Set(['number', 'updated_at', 'created_at', 'author_id', 'feedback_at', 'drive_folder_url', 'first_contact_at', 'unpaid_since', 'is_owner', 'preset', 'created_by', 'run_count', 'last_run_at', 'booking_alert', 'booking_alert_at', 'report_at', 'requested_by', 'started', 'finished', 'sheet_id', 'last_synced_at', 'last_error', 'rows_read', 'by_id', 'marked_by'])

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
    item.alsoTeams = row.also_teams ?? []
    item.contentLead = !!row.content_lead
    item.isOwner = !!row.is_owner
    item.areas = row.areas ?? {}
  }
  if (collection === 'availability') { item.start = String(row.start_time).slice(0, 5); item.end = String(row.end_time).slice(0, 5); item.day = Number(row.day) }
  if (collection === 'leave') { item.from = String(row.from_time).slice(0, 5); item.to = String(row.to_time).slice(0, 5) }
  if (collection === 'ratings') item.trainerIds = row.trainer_ids ?? []
  if (collection === 'students') item.notifyGuardian = row.notify_guardian !== false
  if (collection === 'sessions') { item.start = String(row.start_time).slice(0, 5); item.end = String(row.end_time).slice(0, 5); item.ratings = row.ratings ?? {}; item.coTrainerIds = row.co_trainer_ids ?? [] }
  if (collection === 'practices') { item.start = String(row.start_time).slice(0, 5); item.end = String(row.end_time).slice(0, 5); item.trainerIds = row.trainer_ids ?? []; item.attendance = row.attendance ?? {} }
  if (collection === 'batches') { item.start = String(row.start_time).slice(0, 5); item.end = String(row.end_time).slice(0, 5); item.days = row.days ?? []; item.coTrainerIds = row.co_trainer_ids ?? [] }
  if (collection === 'trials') { item.start = String(row.start_time ?? '').slice(0, 5); item.end = String(row.end_time ?? '').slice(0, 5); item.preferred = Array.isArray(row.preferred) ? row.preferred : [] }
  if (collection === 'schoolGroups') { item.start = String(row.start_time ?? '').slice(0, 5); item.end = String(row.end_time ?? '').slice(0, 5); item.trainerIds = row.trainer_ids ?? []; item.days = row.days ?? []; item.students = row.students ?? [] }
  if (collection === 'schoolLogs') { item.start = String(row.start_time ?? '').slice(0, 5); item.end = String(row.end_time ?? '').slice(0, 5); item.held = row.held !== false; item.attendance = row.attendance ?? {} }
  if (collection === 'media') item.size = Number(row.size ?? 0)
  if (collection === 'courses') { item.skills = row.skills ?? []; item.sessionsPlanned = Number(row.sessions_planned ?? 0); item.published = row.published !== false }
  if (collection === 'plans') item.courseIds = row.course_ids ?? []
  if (collection === 'planStudents') { item.courseIds = row.course_ids ?? []; item.started = row.started ?? []; item.finished = row.finished ?? [] }
  if (collection === 'entries') { item.feePaid = !!row.fee_paid; item.consent = !!row.consent }
  if (collection === 'meetings') { item.teams = row.teams ?? []; item.attendees = row.attendees ?? [] }
  if (collection === 'enrolments') { item.sessionsPlanned = Number(row.sessions_planned ?? 0); item.courseHours = row.course_hours == null ? '' : Number(row.course_hours); item.classMinutes = row.class_minutes == null ? '' : Number(row.class_minutes) }
  if (collection === 'dailyReports') { item.items = Array.isArray(row.items) ? row.items : []; item.hours = row.hours == null ? '' : Number(row.hours) }
  if (collection === 'todoLists') item.lines = cleanLines(row.lines)
  if (collection === 'leads') { item.fee = row.fee == null ? '' : Number(row.fee); item.channel = row.channel || 'Others'; item.details = row.details ?? {} }
  if (collection === 'leadSheets') { item.mapping = row.mapping ?? {}; item.active = row.active !== false; item.rowsRead = Number(row.rows_read ?? 0) }
  if (collection === 'adSpend') { item.amount = Number(row.amount ?? 0); item.results = Number(row.results ?? 0) }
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
