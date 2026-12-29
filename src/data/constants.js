export const TEAMS = ['Operations', 'Technical', 'Sales', 'Marketing']
// What a person can also work on, besides their main team. Competitions is a label; the others open that team's work.
export const DOMAINS = ['Competitions', ...TEAMS]

// Sales & Marketing (from the UWR Sales and Marketing weekly operating guides)
export const LEAD_STATUSES = ['New', 'Contacted', 'Trial booked', 'Trial done', 'Follow-up', 'Enrolled - unpaid', 'Paid', 'Active', 'Lost']
export const OPEN_LEAD = ['New', 'Contacted', 'Trial booked', 'Trial done', 'Follow-up', 'Enrolled - unpaid']
export const LEAD_SOURCES = ['Instagram', 'WhatsApp', 'Website', 'School partner', 'Event', 'Referral', 'Walk-in', 'Facebook', 'Other']
export const REASONS_LOST = ['Price', 'Timing', 'Location / distance', 'Not interested', 'No reply', 'Chose competitor', 'Other']
export const MKT_CHANNELS = ['Instagram', 'Facebook', 'WhatsApp', 'LinkedIn', 'Website', 'School email', 'Print / flyer', 'Event']
export const MKT_CONTENT_TYPES = ['Post', 'Reel / video', 'Story', 'Paid ad', 'Flyer', 'Email', 'Student win / result']
export const MKT_CONTENT_STATUSES = ['Idea', 'In progress', 'Ready', 'Published']
export const ACTION_STATUSES = ['Not started', 'In progress', 'Done', 'Missed']
export const WEB_CHANGES = ['New content', 'Update', 'Removal (outdated)', 'Fix (broken link / error)', 'Monthly health check']
export const WEB_STATUSES = ['Planned', 'Live', 'Checked']
export const ACTIVITY_TYPES = ['Competition', 'Camp', 'Event', 'Workshop', 'School partnership']
export const STAGE_STATUSES = ['Not started', 'In progress', 'Done', 'N/A']

export const TASK_STATUSES = ['To do', 'In progress', 'Review', 'Done']
export const PRIORITIES = ['Low', 'Medium', 'High', 'Urgent']
export const PROJECT_STATUSES = ['Planning', 'Active', 'On hold', 'Completed']
export const TRAINING_STATUSES = ['Scheduled', 'Confirmed', 'Delivered', 'Cancelled']
export const TRAINING_MODES = ['On-site', 'Online', 'Hybrid']
export const CONTENT_STAGES = ['Idea', 'Draft', 'Review', 'Approved', 'Published']
export const CONTENT_TYPES = ['Curriculum', 'Lesson plan', 'Video', 'Worksheet', 'Kit guide', 'Assessment']

// Badge colours map to Astryx Badge variants.
const VARIANT = { gray: 'neutral', blue: 'info', green: 'success', amber: 'warning', red: 'error', violet: 'purple' }
const T = (t) => ({ variant: VARIANT[t] })

export const PRIORITY_STYLE = { Low: T('gray'), Medium: T('gray'), High: T('amber'), Urgent: T('red') }

export const STATUS_STYLE = {
  Planning: T('gray'), Active: T('green'), 'On hold': T('amber'), Completed: T('blue'),
  Scheduled: T('gray'), Confirmed: T('green'), Delivered: T('blue'), Cancelled: T('red'),
  Idea: T('gray'), Draft: T('violet'), Review: T('amber'), Approved: T('green'), Published: T('blue'),
  'To do': T('gray'), 'In progress': T('blue'), Done: T('green'),
  Paused: T('amber'), Left: T('gray'), Missed: T('red'),
  New: T('gray'), Contacted: T('blue'), 'Trial booked': T('violet'), 'Trial done': T('violet'), 'Follow-up': T('amber'),
  'Enrolled - unpaid': T('amber'), Paid: T('green'), Lost: T('red'), Ready: T('green'),
  Requested: T('amber'), 'Trial requested': T('amber'), 'Trial not requested': T('red'), Booked: T('violet'), 'No-show': T('red'),
  Stopped: T('gray'), 'To register': T('amber'), Registered: T('green'), Withdrawn: T('gray'),
  'Registration open': T('blue'), Preparing: T('violet'), 'On now': T('green'), Finished: T('gray'), Planned: T('gray'),
  'Not started': T('gray'), Live: T('green'), Checked: T('blue'), 'N/A': T('gray'),
}

export const ISSUE_TYPES = ['Task', 'Bug', 'Story', 'Epic', 'Subtask']
export const TYPE_STYLE = {
  Task: { color: '#2f8cff', bg: 'bg-sky-500/15 text-sky-300' },
  Bug: { color: '#f43f5e', bg: 'bg-rose-500/15 text-rose-300' },
  Story: { color: '#10b981', bg: 'bg-emerald-500/15 text-emerald-300' },
  Epic: { color: '#a855f7', bg: 'bg-violet-500/15 text-violet-300' },
  Subtask: { color: '#64748b', bg: 'bg-zinc-800 text-zinc-300' },
}
