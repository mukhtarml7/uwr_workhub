import { useState } from 'react'
import { Plus, Play, Pencil, Trash2, Clock, Zap } from 'lucide-react'
import { Switch } from '@astryxdesign/core/Switch'
import { Button } from '@astryxdesign/core/Button'
import { useStore } from '../data/store'
import { supabase } from '../data/supabase'
import { PageHeader, Modal, EmptyState } from '../components/ui'
import { TRIGGERS, ACTIONS, PEOPLE, ANYONE, PLACEHOLDERS, STATUS_OPTIONS, ISSUE_TYPES, describe, blankRule } from '../data/automations'
import { LEAD_STATUSES } from '../data/constants'

const ago = (iso) => {
  if (!iso) return ''
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (m < 60) return `${Math.max(m, 1)}m ago`
  if (m < 1440) return `${Math.round(m / 60)}h ago`
  return `${Math.round(m / 1440)}d ago`
}

function RuleRow({ rule, onEdit }) {
  const { update, remove, memberName, projects } = useStore()
  const projectName = (id) => projects.find((p) => p.id === id)?.name ?? 'a project'
  const { when, then } = describe(rule, { memberName, projectName })
  const timed = TRIGGERS[rule.trigger]?.timed
  return (
    <li className="flex flex-wrap items-start gap-4 px-5 py-4">
      <div className="pt-0.5">
        <Switch label={rule.name || 'Automation'} isLabelHidden value={!!rule.enabled} onChange={(v) => update('automations', rule.id, { enabled: v })} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-zinc-100">{rule.name || `${when}, ${then}`}</p>
        <p className="mt-0.5 text-[13px] text-zinc-500">{when}, {then}</p>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500">
          {timed && <span className="inline-flex items-center gap-1"><Clock size={12} /> Checked every 15 minutes</span>}
          <span className="tabular-nums">{rule.runCount ? `Ran ${rule.runCount} time${rule.runCount === 1 ? '' : 's'}, last ${ago(rule.lastRunAt)}` : 'Not run yet'}</span>
        </p>
      </div>
      <div className="flex items-center gap-1">
        <button className="btn-ghost h-8 px-2" onClick={() => onEdit(rule)} aria-label={`Edit ${rule.name}`}><Pencil size={15} /> Edit</button>
        {!rule.preset && <button className="btn-ghost h-8 px-2 hover:text-rose-400" onClick={() => remove('automations', rule.id)} aria-label={`Delete ${rule.name}`}><Trash2 size={15} /></button>}
      </div>
    </li>
  )
}

/** One select with a label. opts: [[value, label]]. */
const Pick = ({ label, value, onChange, opts, id }) => (
  <div>
    <label className="label" htmlFor={id}>{label}</label>
    <select id={id} className="input" value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
      {opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  </div>
)

function Builder({ rule, onClose }) {
  const { add, update, members, projects, memberName } = useStore()
  const [r, setR] = useState(() => ({ ...rule, config: { ...rule.config }, params: { ...rule.params, who: [...(rule.params?.who || [])] } }))
  const t = TRIGGERS[r.trigger], kind = t.kind
  const actions = Object.entries(ACTIONS).filter(([, a]) => a.kinds.includes(kind))
  const setC = (k, v) => setR((x) => ({ ...x, config: { ...x.config, [k]: v } }))
  const setP = (k, v) => setR((x) => ({ ...x, params: { ...x.params, [k]: v } }))
  const changeTrigger = (trigger) => {
    const k = TRIGGERS[trigger].kind
    setR((x) => {
      const action = ACTIONS[x.action].kinds.includes(k) ? x.action : 'notify'
      return { ...x, trigger, config: trigger === 'issue_status' ? { to: 'Done' } : trigger === 'lead_stale' ? { status: 'Contacted', days: 3 } : trigger === 'daily_missing' ? { time: '20:00', who: 'trainers' } : {}, action, params: { who: [PEOPLE[k][0][0]] } }
    })
  }
  const projectOpts = projects.map((p) => [p.id, p.name])
  const memberOpts = members.map((m) => [m.id, m.name])
  const roleOpts = [...PEOPLE[kind], ...ANYONE]
  const who = r.params.who || []
  const toggleWho = (w) => setP('who', who.includes(w) ? who.filter((x) => x !== w) : [...who, w])
  const preview = describe(r, { memberName, projectName: (id) => projects.find((p) => p.id === id)?.name ?? 'a project' })
  const valid = (r.action !== 'notify' || who.length) && (r.action !== 'create_task' || r.params.project_id || kind === 'task') && (r.action !== 'set_status' || r.params.status) && (r.action !== 'assign' || r.params.member) && (r.action !== 'comment' || r.params.text?.trim())

  const save = (e) => {
    e.preventDefault()
    if (!valid) return
    const data = { name: r.name.trim() || `${preview.when}, ${preview.then}`.slice(0, 120), trigger: r.trigger, config: r.config, action: r.action, params: r.params, enabled: r.enabled !== false }
    if (r.id) update('automations', r.id, data); else add('automations', data)
    onClose()
  }

  return (
    <Modal open title={r.id ? 'Edit automation' : 'New automation'} onClose={onClose} width={600}>
      <form onSubmit={save} className="space-y-5">
        <div><label className="label" htmlFor="au-name">Name (optional)</label><input id="au-name" className="input" value={r.name} onChange={(e) => setR({ ...r, name: e.target.value })} placeholder="e.g. Bugs go to Ayesha" /></div>

        <fieldset className="space-y-3 rounded-lg bg-zinc-800/60 p-4">
          <legend className="sr-only">When</legend>
          <Pick id="au-trigger" label="When" value={r.trigger} onChange={changeTrigger} opts={Object.entries(TRIGGERS).map(([k, x]) => [k, x.label])} />
          <div className="grid grid-cols-2 gap-3">
            {t.fields.includes('to') && <Pick id="au-to" label="To status" value={r.config.to} onChange={(v) => setC('to', v)} opts={[['', 'Any status'], ...STATUS_OPTIONS.task.map((s) => [s, s])]} />}
            {t.fields.includes('lead_to') && <Pick id="au-lto" label="To stage" value={r.config.to} onChange={(v) => setC('to', v)} opts={[['', 'Any stage'], ...LEAD_STATUSES.map((s) => [s, s])]} />}
            {t.fields.includes('lead_status') && <Pick id="au-ls" label="Stage" value={r.config.status || 'Contacted'} onChange={(v) => setC('status', v)} opts={LEAD_STATUSES.map((s) => [s, s])} />}
            {t.fields.includes('days') && <div><label className="label" htmlFor="au-days">{r.trigger === 'lead_stale' ? 'Days with no update' : 'Days before the due date'}</label><input id="au-days" type="number" min="1" max="60" className="input" value={r.config.days ?? (r.trigger === 'lead_stale' ? 3 : 1)} onChange={(e) => setC('days', Number(e.target.value) || 1)} /></div>}
            {t.fields.includes('time') && <div><label className="label" htmlFor="au-time">By (Dubai time)</label><input id="au-time" type="time" className="input" value={r.config.time || '20:00'} onChange={(e) => setC('time', e.target.value)} /></div>}
            {t.fields.includes('who_group') && <Pick id="au-grp" label="Who" value={r.config.who || 'trainers'} onChange={(v) => setC('who', v)} opts={[['trainers', 'Trainers'], ['everyone', 'Everyone']]} />}
            {t.fields.includes('project_id') && <Pick id="au-proj" label="Project" value={r.config.project_id} onChange={(v) => setC('project_id', v)} opts={[['', 'Any project'], ...projectOpts]} />}
            {t.fields.includes('type') && <Pick id="au-type" label="Issue type" value={r.config.type} onChange={(v) => setC('type', v)} opts={[['', 'Any type'], ...ISSUE_TYPES.map((x) => [x, x])]} />}
          </div>
        </fieldset>

        <fieldset className="space-y-3 rounded-lg bg-zinc-800/60 p-4">
          <legend className="sr-only">Then</legend>
          <Pick id="au-action" label="Then" value={r.action} onChange={(v) => setR({ ...r, action: v, params: v === 'notify' ? { who: [PEOPLE[kind][0][0]] } : {} })} opts={actions.map(([k, a]) => [k, a.label])} />
          {r.action === 'notify' && (<>
            <div>
              <p className="label">Send it to</p>
              <div className="flex flex-wrap gap-x-4 gap-y-2">
                {roleOpts.map(([k, l]) => (
                  <label key={k} className="flex items-center gap-2 text-sm text-zinc-300"><input type="checkbox" checked={who.includes(k)} onChange={() => toggleWho(k)} /> {l}</label>
                ))}
              </div>
              <div className="mt-3"><Pick id="au-person" label="Also a specific person" value="" onChange={(v) => v && !who.includes(v) && setP('who', [...who, v])} opts={[['', 'Choose someone'], ...memberOpts.filter(([id]) => !who.includes(id))]} /></div>
              {who.filter((w) => members.some((m) => m.id === w)).length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {who.filter((w) => members.some((m) => m.id === w)).map((w) => (
                    <button type="button" key={w} onClick={() => toggleWho(w)} className="rounded-full bg-white/[0.06] px-2.5 py-1 text-xs text-zinc-300 hover:bg-white/10" aria-label={`Remove ${memberName(w)}`}>{memberName(w)} ×</button>
                  ))}
                </div>
              )}
            </div>
            <div>
              <label className="label" htmlFor="au-msg">Message (optional)</label>
              <input id="au-msg" className="input" value={r.params.message || ''} onChange={(e) => setP('message', e.target.value)} placeholder="Leave empty for a standard message" />
              <p className="mt-1 text-xs text-zinc-500">You can use {PLACEHOLDERS[kind].join(' ')}</p>
            </div>
          </>)}
          {r.action === 'set_status' && <Pick id="au-status" label="New status" value={r.params.status} onChange={(v) => setP('status', v)} opts={[['', 'Choose'], ...STATUS_OPTIONS[kind].map((s) => [s, s])]} />}
          {r.action === 'assign' && <Pick id="au-assign" label="Assign to" value={r.params.member} onChange={(v) => setP('member', v)} opts={[['', 'Choose'], ['project_lead', 'The project lead'], ['reporter', 'The reporter'], ...memberOpts]} />}
          {r.action === 'comment' && <div><label className="label" htmlFor="au-text">Comment</label><textarea id="au-text" rows={2} className="input" value={r.params.text || ''} onChange={(e) => setP('text', e.target.value)} /><p className="mt-1 text-xs text-zinc-500">You can use {PLACEHOLDERS.task.join(' ')}</p></div>}
          {r.action === 'create_task' && (
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2"><label className="label" htmlFor="au-title">Issue title</label><input id="au-title" className="input" value={r.params.title || ''} onChange={(e) => setP('title', e.target.value)} placeholder={kind === 'lead' ? 'Call {parent} about {student}' : 'Follow up: {title}'} /></div>
              <Pick id="au-tproj" label="In project" value={r.params.project_id} onChange={(v) => setP('project_id', v)} opts={[['', kind === 'task' ? 'The same project' : 'Choose a project'], ...projectOpts]} />
              <Pick id="au-tass" label="Assign to" value={r.params.assignee} onChange={(v) => setP('assignee', v)} opts={[['', 'Nobody'], ...roleOpts.filter(([k]) => !['managers', 'owner'].includes(k)), ['owner', 'The owner'], ...memberOpts]} />
              <div><label className="label" htmlFor="au-due">Due in (days)</label><input id="au-due" type="number" min="0" max="60" className="input" value={r.params.due_days ?? 1} onChange={(e) => setP('due_days', Number(e.target.value))} /></div>
            </div>
          )}
        </fieldset>

        <p className="rounded-lg border border-dashed border-zinc-700 px-4 py-3 text-sm text-zinc-300"><Zap size={14} className="mr-1.5 inline text-brand-400" />{preview.when}, {preview.then}</p>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={!valid}>{r.id ? 'Save' : 'Create automation'}</button>
        </div>
      </form>
    </Modal>
  )
}

export default function Automations() {
  const { automations = [], live } = useStore()
  const [editing, setEditing] = useState(null)
  const [running, setRunning] = useState(false)
  const [note, setNote] = useState('')
  const ready = automations.filter((a) => a.preset)
  const own = automations.filter((a) => !a.preset).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))
  const on = automations.filter((a) => a.enabled).length

  const runNow = async () => {
    if (!live) { setNote('In the demo the checks do not run. On the live workspace they run every 15 minutes.'); return }
    setRunning(true); setNote('')
    const { data, error } = await supabase.rpc('wh_auto_run_now')
    setRunning(false)
    setNote(error ? error.message : data ? `Done: ${data} new alert${data === 1 ? '' : 's'} or action${data === 1 ? '' : 's'}.` : 'Done: nothing new to act on.')
  }

  return (
    <>
      <PageHeader title="Automations" subtitle={`Simple rules: when something happens, WorkHub does the next step for you. ${on} of ${automations.length} switched on. Alerts appear in the Inbox.`}
        action={(
          <div className="flex items-center gap-2">
            <Button label="Run checks now" icon={<Play size={15} />} isLoading={running} onClick={runNow} />
            <Button variant="primary" label="New automation" icon={<Plus size={16} />} onClick={() => setEditing(blankRule())} />
          </div>
        )} />
      {note && <p className="mb-4 text-sm text-zinc-400" role="status">{note}</p>}

      <section className="anim-item panel mb-6">
        <div className="px-5 pb-1 pt-5">
          <h2 className="text-sm font-semibold text-zinc-200">Ready-made</h2>
          <p className="text-xs text-zinc-500">Switch on the ones you want. You can change who they tell.</p>
        </div>
        {ready.length ? <ul className="divide-y divide-zinc-700/70">{ready.map((r) => <RuleRow key={r.id} rule={r} onEdit={setEditing} />)}</ul>
          : <div className="p-5"><EmptyState text="The ready-made rules appear here once the automations update is set up on the database." /></div>}
      </section>

      <section className="anim-item panel">
        <div className="flex items-end justify-between gap-3 px-5 pb-1 pt-5">
          <div>
            <h2 className="text-sm font-semibold text-zinc-200">Your own</h2>
            <p className="text-xs text-zinc-500">One trigger, one action. Changes made by a rule do not start other rules.</p>
          </div>
        </div>
        {own.length ? <ul className="divide-y divide-zinc-700/70">{own.map((r) => <RuleRow key={r.id} rule={r} onEdit={setEditing} />)}</ul>
          : <div className="p-5"><EmptyState text="No rules of your own yet. Try: when a Bug is created, assign it to someone." /></div>}
      </section>

      {editing && <Builder rule={editing} onClose={() => setEditing(null)} />}
    </>
  )
}
