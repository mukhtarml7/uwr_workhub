export const TEAMS = ['Operations', 'Technical', 'Sales', 'Marketing']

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

// Badge colours: [text + background + ring, dot colour]
const tone = {
  gray: 'bg-white/[0.04] text-zinc-300 ring-white/10',
  blue: 'bg-sky-400/10 text-sky-300 ring-sky-400/20',
  green: 'bg-emerald-400/10 text-emerald-300 ring-emerald-400/20',
  amber: 'bg-amber-400/10 text-amber-300 ring-amber-400/20',
  red: 'bg-rose-400/10 text-rose-300 ring-rose-400/20',
  violet: 'bg-violet-400/10 text-violet-300 ring-violet-400/20',
}
const dot = { gray: '#6c7280', blue: '#38bdf8', green: '#34d399', amber: '#fbbf24', red: '#fb7185', violet: '#a78bfa' }
const T = (t) => ({ cls: tone[t], dot: dot[t] })

export const PRIORITY_STYLE = { Low: T('gray'), Medium: T('blue'), High: T('amber'), Urgent: T('red') }

export const STATUS_STYLE = {
  Planning: T('gray'), Active: T('green'), 'On hold': T('amber'), Completed: T('blue'),
  Scheduled: T('gray'), Confirmed: T('green'), Delivered: T('blue'), Cancelled: T('red'),
  Idea: T('gray'), Draft: T('violet'), Review: T('amber'), Approved: T('green'), Published: T('blue'),
  'To do': T('gray'), 'In progress': T('blue'), Done: T('green'),
  Paused: T('amber'), Left: T('gray'), Missed: T('red'),
  New: T('gray'), Contacted: T('blue'), 'Trial booked': T('violet'), 'Trial done': T('violet'), 'Follow-up': T('amber'),
  'Enrolled - unpaid': T('amber'), Paid: T('green'), Lost: T('red'), Ready: T('green'),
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
