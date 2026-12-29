// Year-long students: which course each one is on, what comes next, and who needs the next course now.
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Pencil, Plus, UserPlus } from 'lucide-react'
import { useStore } from '../data/store'
import { Avatar, Badge, EmptyState, PageHeader, People, Pills } from '../components/ui'
import { CardButton } from '../components/ui/card'
import { PathLine } from '../components/Tracks'
import { EditStudentPlan, PlanEditor, PutOnPlan, StartCourse } from '../components/YearPlans'
import { useOpenParam } from '../components/useOpenParam'
import { NEED_ORDER, needText, planState } from '../data/plans'
import { fmtDay } from '../data/dates'

export default function YearLong() {
  const store = useStore()
  const { plans, planStudents, students, courses, can, sees } = store
  const runs = can('yearlong')
  const [params, setParams] = useSearchParams()
  const view = params.get('view') === 'plans' ? 'plans' : 'students'
  const [openId, setOpenId] = useOpenParam()
  const [plan, setPlan] = useState('')
  const [show, setShow] = useState('current')
  const [starting, setStarting] = useState(null)
  const [editing, setEditing] = useState(null)
  const [putting, setPutting] = useState(null)
  const all = planStudents.map((row) => ({ row, s: students.find((x) => x.id === row.studentId), st: planState(row, store) })).filter((x) => x.s)
  const waiting = all.filter((x) => x.st.need)
  const rows = all.filter(({ row, st }) => (!plan || row.planId === plan) && (show === 'need' ? st.need : show === 'past' ? ['Completed', 'Stopped'].includes(row.status) : ['Active', 'Paused'].includes(row.status)))
    .sort((a, b) => NEED_ORDER.indexOf(a.st.need) - NEED_ORDER.indexOf(b.st.need) || a.s.name.localeCompare(b.s.name))
  const opened = planStudents.find((x) => x.id === openId)
  return (
    <>
      <PageHeader title="Year-long" subtitle={sees('yearlong') ? 'Every year-long student, the course they are on and the one that comes next.' : 'The year-long students you teach, the course they are on and the one that comes next.'}
        action={runs && <div className="flex flex-wrap items-center gap-2">
          <button className="btn-ghost" onClick={() => setEditing('new')}><Plus size={16} /> New plan</button>
          <button className="btn-primary" onClick={() => setPutting({})}><UserPlus size={16} /> Add students</button>
        </div>} />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Pills label="Show" value={view} onChange={(v) => setParams(v === 'plans' ? { view: v } : {})} options={[['students', 'Students'], ['plans', 'Plans']]} />
        {view === 'students' && plans.length > 0 && <>
          <select aria-label="Which students" className="input h-9 w-52" value={show} onChange={(e) => setShow(e.target.value)}><option value="current">On a plan now</option><option value="need">Need the next course ({waiting.length})</option><option value="past">Completed or stopped</option></select>
          <select aria-label="Plan" className="input h-9 w-52" value={plan} onChange={(e) => setPlan(e.target.value)}><option value="">All plans</option>{plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        </>}
      </div>
      {!plans.length ? <EmptyState text={runs ? 'No plan yet. Press New plan, name it, and add its courses in the order students take them.' : 'No plan yet.'} /> : view === 'plans' ? (
        <ul className="space-y-5">
          {plans.map((p) => {
            const on = all.filter((x) => x.row.planId === p.id && ['Active', 'Paused'].includes(x.row.status))
            const at = (id) => on.filter((x) => (x.st.now || x.st.next)?.id === id).map((x) => x.s.name)
            return (
              <li key={p.id} className="panel p-5">
                <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0"><h2 className="text-base font-semibold leading-snug text-zinc-100">{p.name}</h2><p className="text-sm text-zinc-500">{[p.audience, `${p.courseIds.length} courses`, `${on.length} ${on.length === 1 ? 'student' : 'students'} now`].filter(Boolean).join(', ')}</p>{p.note && <p className="mt-1 text-sm text-zinc-400">{p.note}</p>}</div>
                  <div className="flex flex-wrap gap-2">
                    {on.length > 0 && <CardButton onClick={() => { setPlan(p.id); setShow('current'); setParams({}) }} aria-label={`See students on ${p.name}`}>See students</CardButton>}
                    {runs && <><CardButton onClick={() => setPutting({ planId: p.id })} aria-label={`Add students to ${p.name}`}><UserPlus size={14} /> Add students</CardButton><CardButton onClick={() => setEditing(p)} aria-label={`Edit ${p.name}`}><Pencil size={14} /> Edit</CardButton></>}
                  </div>
                </div>
                <PathLine label={`Courses in ${p.name}`} steps={p.courseIds.map((id) => courses.find((c) => c.id === id)).filter(Boolean).map((c) => { const here = at(c.id); return { key: c.id, state: here.length ? 'now' : 'later', title: c.name, note: here.length ? `${here.length} here now` : 'Nobody here now', extra: here.length > 0 && <span className="mt-1.5 block"><People names={here} max={5} /></span> } })} />
              </li>
            )
          })}
        </ul>
      ) : rows.length === 0 ? <EmptyState text={show === 'need' ? 'Nobody is waiting for the next course.' : runs ? 'No students here yet. Press Add students.' : 'No students here yet.'} /> : (
        <ul className="panel divide-y divide-zinc-700/70 overflow-hidden">
          {rows.map(({ row, s, st }) => (
            <li key={row.id} className="grid gap-x-6 gap-y-4 p-5 xl:grid-cols-[13rem_minmax(0,1fr)_auto]">
              <div className="flex min-w-0 items-start gap-3">
                <Avatar name={s.name} size="h-10 w-10" />
                <div className="min-w-0"><Link to={`/students/${s.id}`} className="block font-display text-base font-bold leading-snug tracking-tight text-zinc-100 hover:underline">{s.name}</Link>
                  <p className="text-xs text-zinc-500">{[s.grade, plans.find((p) => p.id === row.planId)?.name].filter(Boolean).join(', ')}</p>{row.endDate && <p className="text-xs text-zinc-500">until {fmtDay(row.endDate)}</p>}{row.status !== 'Active' && <span className="mt-1 inline-block"><Badge value={row.status} /></span>}</div>
              </div>
              <div className="min-w-0">
                <PathLine label={`Courses of ${s.name}, in order`} steps={st.steps.map((x) => ({ key: x.id, state: x.state, title: x.course.name, note: x.state === 'now' && x.p ? `Now, ${x.p.done} of ${x.p.planned} classes` : { done: 'Finished', now: 'Now', next: 'Next', later: 'Later' }[x.state] }))} />
                {st.need && <p className="mt-3 text-sm font-medium text-amber-400">{needText(st)}</p>}
              </div>
              {runs && <div className="flex flex-wrap items-start gap-2 xl:flex-col xl:items-end">
                {st.next && row.status === 'Active' && <CardButton strong={!!st.need} onClick={() => setStarting(row)} aria-label={`Start next course for ${s.name}`}>Start next course</CardButton>}
                <CardButton onClick={() => setOpenId(row.id)} aria-label={`Change plan for ${s.name}`}>Change plan</CardButton>
              </div>}
            </li>
          ))}
        </ul>
      )}
      {editing && <PlanEditor plan={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {putting && <PutOnPlan planId={putting.planId} onClose={() => setPutting(null)} />}
      {starting && <StartCourse row={starting} onClose={() => setStarting(null)} />}
      {runs && opened && <EditStudentPlan key={openId} row={opened} onClose={() => setOpenId('')} />}
    </>
  )
}
