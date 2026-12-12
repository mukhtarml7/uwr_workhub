import { PROJECT_STATUSES, TEAMS } from '../data/constants'

export const projectFields = (members) => [
  { name: 'name', label: 'Project name', required: true, full: true },
  { name: 'key', label: 'Key (e.g. GRN, used in issue numbers)' },
  { name: 'client', label: 'Client or school' },
  { name: 'team', label: 'Team', type: 'select', options: TEAMS },
  { name: 'status', label: 'Status', type: 'select', options: PROJECT_STATUSES },
  { name: 'ownerId', label: 'Lead', type: 'select', allowEmpty: true, options: members.map((m) => ({ value: m.id, label: m.name })) },
  { name: 'start', label: 'Start date', type: 'date' },
  { name: 'due', label: 'Due date', type: 'date' },
  { name: 'description', label: 'Description', type: 'textarea' },
]
