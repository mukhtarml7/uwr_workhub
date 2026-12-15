import { useState } from 'react'
import { Plus, Crown, Eye, Check, Minus } from 'lucide-react'
import { SECTIONS, PERSONAS, canSee } from '../data/nav'
import { useStore } from '../data/store'
import { Avatar, Modal, PageHeader, RecordForm } from '../components/ui'
import { TEAMS } from '../data/constants'
import { daysFromToday } from '../data/dates'

export const ACCESS_LABEL = { member: 'Member', trainer: 'Trainer', ops: 'Ops admin', admin: 'Admin' }
const ACCESS_OPTIONS = [
  { value: 'member', label: 'Member (works on issues)' },
  { value: 'trainer', label: 'Trainer (availability, sessions, student feedback)' },
  { value: 'ops', label: 'Ops admin (projects, scheduling, students)' },
  { value: 'admin', label: 'Admin (everything, manages the team)' },
]
const baseFields = [
  { name: 'name', label: 'Name', required: true },
  { name: 'role', label: 'Job title' },
  { name: 'team', label: 'Team', type: 'select', options: TEAMS },
  { name: 'email', label: 'Login email (same as UWR Leave)', type: 'email', required: true },
  { name: 'access', label: 'Access', type: 'select', options: ACCESS_OPTIONS },
  { name: 'isTrainer', label: 'Also takes training sessions?', type: 'select', options: [{ value: 'false', label: 'No' }, { value: 'true', label: 'Yes: also a trainer (availability, sessions, feedback)' }] },
  { name: 'phone', label: 'WhatsApp number (with country code)', placeholder: '+971 50 123 4567' },
  { name: 'notifyWhatsapp', label: 'WhatsApp session alerts', type: 'select', options: [{ value: 'true', label: 'On: new session + 15-minute reminder' }, { value: 'false', label: 'Off' }] },
]
const toForm = (m) => ({ ...m, isTrainer: String(!!m.isTrainer), notifyWhatsapp: String(m.notifyWhatsapp !== false) })
const fromForm = (d) => ({ ...d, phone: (d.phone || '').replace(/[^\d+]/g, ''), isTrainer: d.isTrainer === 'true' || d.access === 'trainer', notifyWhatsapp: d.notifyWhatsapp !== 'false' })

export default function Team() {
  const { members, tasks, trainings, content, add, update, remove, amOwner, canPreview, startPreview, me, previewing } = useStore()
  const [editing, setEditing] = useState(null)
  // Only the owner makes or changes admins (the database enforces this too). The owner always stays admin.
  const editingOwner = editing && editing !== 'new' && editing.isOwner
  const editingAdmin = editing && editing !== 'new' && editing.access === 'admin'
  const accessOpts = editingOwner ? ACCESS_OPTIONS.filter((o) => o.value === 'admin')
    : amOwner ? ACCESS_OPTIONS
      : editingAdmin ? ACCESS_OPTIONS.filter((o) => o.value === 'admin') : ACCESS_OPTIONS.filter((o) => o.value !== 'admin')
  const fields = baseFields.map((f) => (f.name === 'access' ? { ...f, options: accessOpts } : f))
  const teams = TEAMS.filter((t) => members.some((m) => m.team === t))

  return (
    <>
      <PageHeader
        title="Team"
        subtitle={`${members.length} people across ${teams.length} teams. People log in with their UWR Google or UWR Leave email.`}
        action={<button className="btn-primary" onClick={() => setEditing('new')}><Plus size={16} /> Add person</button>}
      />
      {teams.map((team) => (
        <section key={team} className="mb-8">
          <h2 className="mb-3 text-sm font-medium text-zinc-400">{team}</h2>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {members.filter((m) => m.team === team).map((m) => {
              const open = tasks.filter((t) => t.assigneeId === m.id && t.status !== 'Done')
              const overdue = open.filter((t) => daysFromToday(t.due) < 0).length
              const sessions = trainings.filter((t) => t.trainerId === m.id && daysFromToday(t.date) >= 0).length
              const items = content.filter((c) => c.ownerId === m.id && c.stage !== 'Published').length
              return (
                <div key={m.id} className="anim-item lift panel relative flex items-stretch">
                <button onClick={() => setEditing(m)} className="flex min-w-0 flex-1 items-center gap-4 p-4 text-left">
                  <Avatar name={m.name} size="h-11 w-11" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{m.name}{m.isOwner && <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-400"><Crown size={10} /> Owner</span>}{m.access && m.access !== 'member' && <span className="ml-2 rounded-full bg-brand-500/15 px-1.5 py-0.5 text-[10px] text-brand-400">{ACCESS_LABEL[m.access]}</span>}{m.isTrainer && m.access !== 'trainer' && <span className="ml-1.5 rounded-full bg-violet-500/15 px-1.5 py-0.5 text-[10px] text-violet-400">Trainer</span>}</p>
                    <p className="truncate text-xs text-zinc-500">{m.role}</p>
                    <p className="mt-2 text-xs text-zinc-400">
                      {open.length} tasks{overdue > 0 && <span className="text-rose-400"> ({overdue} overdue)</span>}, {sessions} sessions, {items} content
                    </p>
                  </div>
                </button>
                {canPreview && !previewing && m.id !== me && (
                  <button onClick={() => { startPreview(m.id); window.scrollTo(0, 0) }} title={`See WorkHub as ${m.name}`} className="m-2 flex shrink-0 items-center gap-1 self-start rounded-md px-2 py-1 text-xs text-zinc-500 transition-colors hover:bg-white/[0.06] hover:text-zinc-200">
                    <Eye size={14} aria-hidden="true" /> Preview
                  </button>
                )}
                </div>
              )
            })}
          </div>
        </section>
      ))}
      <WhoSeesWhat />
      <Modal open={!!editing} title={editing === 'new' ? 'Add person' : 'Edit person'} onClose={() => setEditing(null)}>
        <RecordForm
          fields={fields}
          initial={editing === 'new' ? { team: 'Technical', access: 'member', isTrainer: 'false', notifyWhatsapp: 'true' } : editing && toForm(editing)}
          onSubmit={(raw) => { const data = fromForm(raw); if (editing === 'new') add('members', data); else update('members', editing.id, data); setEditing(null) }}
          onDelete={editing && editing !== 'new' && !editing.isOwner && (amOwner || editing.access !== 'admin') ? () => { remove('members', editing.id); setEditing(null) } : undefined}
        />
      </Modal>
    </>
  )
}

/** Which pages each kind of person gets. Built from the same rule the sidebar uses, so it is always right. */
function WhoSeesWhat() {
  const items = SECTIONS.flatMap((s) => s.items)
  return (
    <section className="anim-item panel mt-2">
      <div className="px-5 pb-2 pt-4">
        <h2 className="text-sm font-semibold text-zinc-200">Who sees what</h2>
        <p className="text-xs text-zinc-500">Set by two choices when you add someone: their access level and their team. Trainers see only their own students. Admins can use Preview on anyone above to see WorkHub as they do.</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-y border-zinc-700/70 text-left text-xs text-zinc-500">
              <th scope="col" className="px-5 py-2 font-normal">Page</th>
              {PERSONAS.map((p) => <th key={p.key} scope="col" className="px-2 py-2 text-center font-normal">{p.label}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-700/50">
            {items.map((n) => (
              <tr key={n.to}>
                <th scope="row" className="px-5 py-2 text-left font-normal text-zinc-200">{n.label}</th>
                {PERSONAS.map((p) => (
                  <td key={p.key} className="px-2 py-2 text-center">
                    {canSee(n, p.view)
                      ? <Check size={15} className="inline text-emerald-500" aria-label="Yes" />
                      : <Minus size={15} className="inline text-zinc-600" aria-label="No" />}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
