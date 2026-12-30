import { BAR_COLORS, PROJECT_STATUSES, TEAMS } from '../data/constants'

/** With `leadId`, that person is the lead and nobody else can be chosen: only whoever works in Projects decides who leads. */
export const projectFields = (members, leadId) => [
  { name: 'name', label: 'Project name', required: true, full: true },
  { name: 'key', label: 'Key (e.g. GRN, used in task numbers)' },
  { name: 'client', label: 'Client or school' },
  { name: 'team', label: 'Team', type: 'select', options: TEAMS },
  { name: 'status', label: 'Status', type: 'select', options: PROJECT_STATUSES },
  { name: 'ownerId', label: 'Lead', type: 'select', allowEmpty: !leadId, options: members.filter((m) => !leadId || m.id === leadId).map((m) => ({ value: m.id, label: m.name })) },
  { name: 'start', label: 'Start date', type: 'date' },
  { name: 'due', label: 'Due date', type: 'date' },
  { name: 'color', label: 'Bar colour in the timeline', type: 'select', options: [{ value: '', label: 'Usual, by team' }, ...BAR_COLORS.map(([value, label]) => ({ value, label }))] },
  { name: 'contactName', label: 'Client contact (rates it at the end)' },
  { name: 'contactEmail', label: 'Email of the client contact', type: 'email' },
  { name: 'description', label: 'Description', type: 'textarea' },
]
