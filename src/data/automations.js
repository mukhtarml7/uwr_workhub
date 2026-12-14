// The "when this happens, do that" catalogue. The database runs the rules
// (supabase/v14_automations.sql); this file describes them for the Automations page.
import { TASK_STATUSES, LEAD_STATUSES, ISSUE_TYPES } from './constants'

/** What starts a rule. kind = the record it is about. fields = its options. */
export const TRIGGERS = {
  issue_created: { label: 'An issue is created', kind: 'task', fields: ['project_id', 'type'] },
  issue_status: { label: 'An issue changes status', kind: 'task', fields: ['to', 'project_id', 'type'] },
  issue_overdue: { label: 'An issue becomes overdue', kind: 'task', fields: ['project_id'], timed: true },
  issue_due_soon: { label: 'An issue is due soon', kind: 'task', fields: ['days', 'project_id'], timed: true },
  lead_status: { label: 'A lead moves to a stage', kind: 'lead', fields: ['lead_to'] },
  lead_stale: { label: 'A lead has no update for some days', kind: 'lead', fields: ['lead_status', 'days'], timed: true },
  session_booked: { label: 'A session is booked', kind: 'session', fields: [] },
  daily_missing: { label: 'A daily report is not sent by a time', kind: 'person', fields: ['time', 'who_group'], timed: true },
}

/** What a rule does, and which records it works on. */
export const ACTIONS = {
  notify: { label: 'Send an Inbox alert', kinds: ['task', 'lead', 'session', 'person'] },
  close_subtasks: { label: 'Close its subtasks', kinds: ['task'] },
  set_status: { label: 'Change its status', kinds: ['task', 'lead'] },
  assign: { label: 'Assign it to someone', kinds: ['task'] },
  comment: { label: 'Add a comment', kinds: ['task'] },
  create_task: { label: 'Create a follow-up issue', kinds: ['task', 'lead', 'session'] },
}

/** People an alert can go to, by the record it is about. */
export const PEOPLE = {
  task: [['assignee', 'The assignee'], ['reporter', 'The reporter'], ['project_lead', 'The project lead']],
  lead: [['lead_owner', "The lead's owner"]],
  session: [['trainer', 'The trainer']],
  person: [['person', 'The person']],
}
export const ANYONE = [['managers', 'Managers (admins and ops)'], ['owner', 'The owner']]

/** Placeholders a message can use, by record. */
export const PLACEHOLDERS = {
  task: ['{title}', '{key}', '{status}', '{assignee}', '{due}', '{project}'],
  lead: ['{parent}', '{student}', '{status}', '{program}', '{days}'],
  session: ['{student}', '{trainer}', '{date}', '{time}'],
  person: ['{name}'],
}

export const STATUS_OPTIONS = { task: TASK_STATUSES, lead: LEAD_STATUSES }
export { ISSUE_TYPES }

const list = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`)

/** A plain sentence for a rule: "When ..., then ...". */
export function describe(rule, { memberName, projectName }) {
  const c = rule.config || {}, p = rule.params || {}
  const kind = TRIGGERS[rule.trigger]?.kind
  const inProject = c.project_id ? ` in ${projectName(c.project_id)}` : ''
  const ofType = c.type ? `${c.type.toLowerCase()} ` : ''
  const art = (w) => (/^[aeiou]/.test(w) ? 'an ' : 'a ')
  const when = {
    issue_created: `${art(ofType || 'new ')}${ofType || 'new '}issue is created${inProject}`,
    issue_status: `${art(ofType || 'issue')}${ofType}issue${inProject} moves to ${c.to || 'any status'}`,
    issue_overdue: `an issue${inProject} becomes overdue`,
    issue_due_soon: `an issue${inProject} is due in ${c.days || 1} day${Number(c.days || 1) === 1 ? '' : 's'}`,
    lead_status: `a lead moves to ${c.to || 'any stage'}`,
    lead_stale: `a lead stays in ${c.status || 'Contacted'} for ${c.days || 3} days`,
    session_booked: 'a session is booked',
    daily_missing: `${c.who === 'everyone' ? 'someone' : 'a trainer'} has not sent their daily report by ${c.time || '20:00'} (Monday to Friday)`,
  }[rule.trigger] ?? 'something happens'
  const whoLabel = (w) => [...(PEOPLE[kind] || []), ...ANYONE].find(([k]) => k === w)?.[1].replace(/^The /, 'the ') ?? memberName(w)
  const then = {
    notify: `send an Inbox alert to ${list((p.who || []).map(whoLabel)) || 'nobody yet'}`,
    close_subtasks: 'close its subtasks',
    set_status: `change its status to ${p.status || '…'}`,
    assign: `assign it to ${p.member ? whoLabel(p.member) : '…'}`,
    comment: 'add a comment',
    create_task: `create a follow-up issue in ${p.project_id ? projectName(p.project_id) : 'the same project'}${p.assignee ? ` for ${whoLabel(p.assignee)}` : ''}, due in ${p.due_days || 1} day${Number(p.due_days || 1) === 1 ? '' : 's'}`,
  }[rule.action] ?? 'do something'
  return { when: `When ${when}`, then: `then ${then.replace(/\.$/, '')}.` }
}

/** Blank rule for the builder. */
export const blankRule = () => ({ name: '', trigger: 'issue_status', config: { to: 'Done' }, action: 'notify', params: { who: ['reporter'] }, enabled: true })

/** The ready-made rules, also used as demo data. Same as the database presets. */
export const PRESETS = [
  { preset: 'overdue_notify', name: 'Overdue issue: tell the assignee and the project lead', trigger: 'issue_overdue', config: {}, action: 'notify', params: { who: ['assignee', 'project_lead'] } },
  { preset: 'due_tomorrow', name: 'Due tomorrow: remind the assignee', trigger: 'issue_due_soon', config: { days: 1 }, action: 'notify', params: { who: ['assignee'] } },
  { preset: 'done_close_subtasks', name: 'Issue done: close its subtasks', trigger: 'issue_status', config: { to: 'Done' }, action: 'close_subtasks', params: {} },
  { preset: 'done_tell_reporter', name: 'Issue done: tell the person who reported it', trigger: 'issue_status', config: { to: 'Done' }, action: 'notify', params: { who: ['reporter'], message: 'Done: {title}' } },
  { preset: 'lead_quiet', name: 'Lead in Contacted for 3 days: nudge its owner', trigger: 'lead_stale', config: { status: 'Contacted', days: 3 }, action: 'notify', params: { who: ['lead_owner'], message: 'Follow up with {parent}: no update for {days} days' } },
  { preset: 'session_booked', name: 'Session booked: tell the trainer', trigger: 'session_booked', config: {}, action: 'notify', params: { who: ['trainer'] } },
  { preset: 'daily_missing', name: 'Daily report not sent by 8 PM: nudge the trainer', trigger: 'daily_missing', config: { time: '20:00', who: 'trainers' }, action: 'notify', params: { who: ['person'], message: "Please send today's daily report" } },
]
