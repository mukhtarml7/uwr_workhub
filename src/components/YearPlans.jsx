// Year-long plans: make one, put students on it, see the path, and start the next course.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowUp, Check, Play, Plus, Route, X } from 'lucide-react'
import { useStore } from '../data/store'
import { Badge, Modal } from './ui'
import { PLAN_STATUSES, currentPlan, needText, planState } from '../data/plans'
import { isTrainer } from '../data/training'
import { addDaysIso, fmtDay, today } from '../data/dates'

const NOTE = { done: 'finished', now: 'now', next: 'next', later: 'later' }
const CHIP = {
  done: 'bg-zinc-800 text-zinc-300', now: 'bg-zinc-100 text-zinc-900', next: 'bg-zinc-800 text-zinc-100 ring-1 ring-inset ring-zinc-500', later: 'bg-zinc-900 text-zinc-400 ring-1 ring-inset ring-zinc-600',
}
/** The courses in order: finished, now, next, later. */
export function PlanPath({ steps }) {
  return (
    <ol className="flex flex-wrap gap-1.5" aria-label="Courses in order">
      {steps.map((s, i) => (
        <li key={s.id} className={`flex min-h-6 items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium ${CHIP[s.state]}`}>
          {s.state === 'done' ? <Check size={13} aria-hidden="true" /> : <span className="tabular-nums" aria-hidden="true">{i + 1}</span>}
          {s.course.name}{s.state === 'now' && s.p ? <span className="tabular-nums">{s.p.done}/{s.p.planned}</span> : null}<span className={['now', 'next'].includes(s.state) ? '' : 'sr-only'}>({NOTE[s.state]})</span>
        </li>
      ))}
    </ol>
  )
}

/** Put courses in order with buttons, no dragging needed. `fixed` courses have started and stay where they are. */
export function CourseOrder({ value, onChange, fixed = [], id = 'co-add' }) {
  const { courses } = useStore()
  const name = (c) => courses.find((x) => x.id === c)?.name ?? 'Deleted course'
  const swap = (i, j) => { const next = [...value]; [next[i], next[j]] = [next[j], next[i]]; onChange(next) }
  const left = courses.filter((c) => !value.includes(c.id))
  return (
    <div>
      {value.length > 0 && <ol className="mb-3 divide-y divide-zinc-700 rounded-lg bg-zinc-800/60 px-3">
        {value.map((c, i) => (
          <li key={c} className="flex items-center gap-2 py-1.5 text-sm">
            <span className="w-5 font-display font-bold tabular-nums text-zinc-400">{i + 1}</span><span className="min-w-0 flex-1 text-zinc-200">{name(c)}</span>
            {fixed.includes(c) ? <span className="text-xs text-zinc-500">already started</span> : <>
              <button type="button" className="btn-ghost h-7 w-7 justify-center p-0" disabled={i === 0 || fixed.includes(value[i - 1])} onClick={() => swap(i, i - 1)} aria-label={`Move ${name(c)} up`}><ArrowUp size={14} /></button>
              <button type="button" className="btn-ghost h-7 w-7 justify-center p-0" disabled={i === value.length - 1} onClick={() => swap(i, i + 1)} aria-label={`Move ${name(c)} down`}><ArrowDown size={14} /></button>
              <button type="button" className="btn-ghost h-7 w-7 justify-center p-0" onClick={() => onChange(value.filter((x) => x !== c))} aria-label={`Take out ${name(c)}`}><X size={14} /></button>
            </>}
          </li>
        ))}
      </ol>}
      <label className="label" htmlFor={id}>{value.length ? 'Add the course after that' : 'First course'}</label>
      <select id={id} className="input" value="" onChange={(e) => e.target.value && onChange([...value, e.target.value])}>
        <option value="">Choose a course</option>
        {left.map((c) => <option key={c.id} value={c.id}>{c.name}{c.level && `, ${c.level}`}</option>)}
      </select>
    </div>
  )
}

const Problem = ({ children }) => (children ? <p role="alert" className="text-sm font-medium text-rose-400">{children}</p> : null)

export function PlanEditor({ plan, onClose }) {
  const { add, update, remove, planStudents, heads } = useStore()
  const [f, setF] = useState({ name: plan?.name || '', audience: plan?.audience || '', courseIds: plan?.courseIds || [], note: plan?.note || '' })
  const [problem, setProblem] = useState('')
  const used = plan ? planStudents.filter((x) => x.planId === plan.id).length : 0
  const save = async (e) => {
    e.preventDefault()
    if (f.courseIds.length < 2) { setProblem('Add at least two courses, in the order the students take them.'); return }
    const data = { ...f, name: f.name.trim() }
    if (plan ? await update('plans', plan.id, data) : await add('plans', data)) onClose(); else setProblem('That did not save. Try again.')
  }
  const del = async () => { if (await remove('plans', plan.id)) onClose() }
  return (
    <Modal open title={plan ? 'Edit the plan' : 'New year-long plan'} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="label" htmlFor="pl-name">Plan name</label><input id="pl-name" required className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Junior year-long 2027" /></div>
          <div><label className="label" htmlFor="pl-aud">Who it is for</label><input id="pl-aud" className="input" value={f.audience} onChange={(e) => setF({ ...f, audience: e.target.value })} placeholder="Grades 3 to 5" /></div>
        </div>
        <fieldset><legend className="mb-2 text-sm font-semibold text-zinc-200">Courses, in the order students take them</legend><CourseOrder value={f.courseIds} onChange={(courseIds) => { setProblem(''); setF({ ...f, courseIds }) }} /></fieldset>
        <div><label className="label" htmlFor="pl-note">Note (optional)</label><textarea id="pl-note" rows={2} className="input" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></div>
        {used > 0 && <p className="text-xs text-zinc-500">{used} {used === 1 ? 'student is' : 'students are'} on this plan and keep their own order. A change here is for students you add from now on.</p>}
        <Problem>{problem}</Problem>
        <div className="flex items-center justify-between">{plan && !used && heads('yearlong') ? <button type="button" className="btn text-rose-400 hover:bg-rose-500/10" onClick={del}>Delete plan</button> : <span />}<button type="submit" className="btn-primary">{plan ? 'Save' : 'Create the plan'}</button></div>
      </form>
    </Modal>
  )
}

/** Choose several students, with a search box. */
export function StudentPicker({ students, value, onChange, label = 'Students' }) {
  const [q, setQ] = useState('')
  const seen = students.filter((s) => `${s.name} ${s.school} ${s.grade} ${s.className}`.toLowerCase().includes(q.toLowerCase()))
  return (
    <fieldset>
      <legend className="label">{label}{value.length > 0 && `, ${value.length} chosen`}</legend>
      <input className="input mb-2" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, school or grade" aria-label="Search students" />
      <div className="max-h-56 overflow-y-auto rounded-lg bg-zinc-800/60 p-2" tabIndex={0} role="group" aria-label="List of students">
        {seen.map((s) => (
          <label key={s.id} className="flex min-h-9 items-center gap-2.5 rounded-md px-2 text-sm text-zinc-200 hover:bg-white/[0.04]">
            <input type="checkbox" className="h-4 w-4 accent-brand-500" checked={value.includes(s.id)} onChange={(e) => onChange(e.target.checked ? [...value, s.id] : value.filter((x) => x !== s.id))} />
            {s.name}<span className="text-xs text-zinc-500">{[s.grade, s.school].filter(Boolean).join(', ')}</span>
          </label>
        ))}
        {!seen.length && <p className="p-2 text-sm text-zinc-500">{students.length ? 'Nobody matches.' : 'Everyone is already in.'}</p>}
      </div>
    </fieldset>
  )
}

/** Put one student (given) or several (chosen here) on a plan. */
export function PutOnPlan({ studentId, planId: given, onClose }) {
  const { plans, students, planStudents, bulk } = useStore()
  const [planId, setPlanId] = useState(given || plans[0]?.id || '')
  const [who, setWho] = useState(studentId ? [studentId] : [])
  const [start, setStart] = useState(today())
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const plan = plans.find((p) => p.id === planId)
  const free = students.filter((s) => s.status === 'Active' && !currentPlan(planStudents, s.id))
  const save = async (e) => {
    e.preventDefault()
    if (!who.length) { setProblem('Choose at least one student.'); return }
    setBusy(true)
    const ok = await bulk('planStudents', [], who.map((s) => ({ planId, studentId: s, courseIds: plan.courseIds, startDate: start, endDate: addDaysIso(start, 364), status: 'Active', note: '' })))
    setBusy(false)
    if (ok) onClose(); else setProblem('That did not save. Try again.')
  }
  return (
    <Modal open title={studentId ? 'Choose a year-long plan' : 'Put students on a plan'} onClose={onClose}>
      {!plans.length ? <p className="text-sm text-zinc-300">There is no plan yet. <Link to="/year-long?view=plans" className="font-medium text-brand-400 underline underline-offset-4">Make the first one</Link></p> : (
        <form onSubmit={save} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="label" htmlFor="pp-plan">Plan</label><select id="pp-plan" className="input" value={planId} onChange={(e) => setPlanId(e.target.value)}>{plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
            <div><label className="label" htmlFor="pp-start">Year starts</label><input id="pp-start" type="date" required className="input" value={start} onChange={(e) => setStart(e.target.value)} /></div>
          </div>
          {plan && <PlanNames ids={plan.courseIds} />}
          {!studentId && <StudentPicker students={free} value={who} onChange={(v) => { setProblem(''); setWho(v) }} />}
          <p className="text-xs text-zinc-500">Courses they already take are matched by themselves. You can change the order for one student later.</p>
          <Problem>{problem}</Problem>
          <div className="flex justify-end"><button type="submit" className="btn-primary" disabled={busy || !plan}>{who.length > 1 ? `Add ${who.length} students` : 'Add to the plan'}</button></div>
        </form>
      )}
    </Modal>
  )
}
export function PlanNames({ ids }) {
  const { courses } = useStore()
  return <PlanPath steps={ids.map((id) => courses.find((c) => c.id === id)).filter(Boolean).map((course) => ({ id: course.id, course, state: 'later' }))} />
}

/** Start the next course: closes the finished one and enrols the student, in one step. */
export function StartCourse({ row, onClose }) {
  const store = useStore()
  const { students, members, enrolments, courses, add, update, error } = store
  const st = planState(row, store)
  const last = st.now?.enrolment || st.steps.filter((s) => s.enrolment).at(-1)?.enrolment
  const [courseId, setCourseId] = useState(st.next?.id || '')
  const course = courses.find((c) => c.id === courseId)
  const [f, setF] = useState({ trainerId: last?.trainerId || '', startDate: today(), planned: '' })
  const [close, setClose] = useState(!!st.now?.enrolment && st.left <= 2)
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const name = students.find((s) => s.id === row.studentId)?.name
  const teachers = members.filter((m) => isTrainer(m) || m.id === f.trainerId)
  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    const already = enrolments.some((x) => x.studentId === row.studentId && x.courseId === courseId && ['Active', 'Paused'].includes(x.status))
    const ok = already || await add('enrolments', { studentId: row.studentId, courseId, trainerId: f.trainerId, sessionsPlanned: Number(f.planned) || course.sessionsPlanned || 12, startDate: f.startDate, status: 'Active' })
    if (ok && close && st.now?.enrolment) await update('enrolments', st.now.enrolment.id, { status: 'Completed' })
    setBusy(false)
    if (ok) onClose(); else setProblem(error || 'That did not save. Try again.')
  }
  return (
    <Modal open title={`Next course for ${name}`} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <div><label className="label" htmlFor="nc-course">Course</label><select id="nc-course" className="input" value={courseId} onChange={(e) => setCourseId(e.target.value)}>{st.steps.filter((s) => ['next', 'later'].includes(s.state)).map((s) => <option key={s.id} value={s.id}>{s.course.name}{s.state === 'next' ? ' (next in the plan)' : ''}</option>)}</select></div>
        <div className="grid gap-3 sm:grid-cols-3">
          <div><label className="label" htmlFor="nc-tr">Trainer</label><select id="nc-tr" required className="input" value={f.trainerId} onChange={(e) => setF({ ...f, trainerId: e.target.value })}><option value="">Choose</option>{teachers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></div>
          <div><label className="label" htmlFor="nc-start">Starts</label><input id="nc-start" type="date" required className="input" value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} /></div>
          <div><label className="label" htmlFor="nc-n">Classes</label><input id="nc-n" type="number" min="1" max="500" className="input" value={f.planned} onChange={(e) => setF({ ...f, planned: e.target.value })} placeholder={String(course?.sessionsPlanned || 12)} /></div>
        </div>
        {st.now?.enrolment && <label className="flex min-h-7 items-center gap-2 text-sm text-zinc-200"><input type="checkbox" className="h-4 w-4 accent-brand-500" checked={close} onChange={(e) => setClose(e.target.checked)} />Mark {st.now.course.name} as completed ({st.now.p.done} of {st.now.p.planned} classes done)</label>}
        <Problem>{problem}</Problem>
        <div className="flex justify-end"><button type="submit" className="btn-primary" disabled={busy || !course}><Play size={15} aria-hidden="true" /> Start the course</button></div>
      </form>
    </Modal>
  )
}

/** One student's plan: change the order of what is still to come, pause or stop it. */
export function EditStudentPlan({ row, onClose }) {
  const store = useStore()
  const { update, remove, students, plans } = store
  const st = planState(row, store)
  const started = st.steps.filter((s) => ['done', 'now'].includes(s.state)).map((s) => s.id)
  const [f, setF] = useState({ courseIds: [...started, ...row.courseIds.filter((c) => !started.includes(c))], status: row.status, endDate: row.endDate || '', note: row.note || '' })
  const [sure, setSure] = useState(false)
  const save = async (e) => { e.preventDefault(); if (f.courseIds.length && await update('planStudents', row.id, f)) onClose() }
  return (
    <Modal open title={`Year-long plan, ${students.find((s) => s.id === row.studentId)?.name}`} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <p className="text-sm text-zinc-500">{plans.find((p) => p.id === row.planId)?.name}{row.startDate && `, from ${fmtDay(row.startDate)}`}. Changes here are only for this student.</p>
        <CourseOrder value={f.courseIds} onChange={(courseIds) => setF({ ...f, courseIds })} fixed={started} />
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="label" htmlFor="ep-st">Plan status</label><select id="ep-st" className="input" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>{PLAN_STATUSES.map((s) => <option key={s}>{s}</option>)}</select></div>
          <div><label className="label" htmlFor="ep-end">Year ends</label><input id="ep-end" type="date" className="input" value={f.endDate} onChange={(e) => setF({ ...f, endDate: e.target.value })} /></div>
        </div>
        <div><label className="label" htmlFor="ep-note">Note</label><textarea id="ep-note" rows={2} className="input" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></div>
        {sure ? <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/[0.04] p-3 text-sm"><span>Take the student off this plan? Their courses and classes stay.</span><span className="flex gap-2"><button type="button" className="btn-ghost" onClick={() => setSure(false)}>Keep it</button><button type="button" className="btn-primary" onClick={async () => { if (await remove('planStudents', row.id)) onClose() }}>Yes, take off</button></span></div>
          : <div className="flex items-center justify-between"><button type="button" className="btn text-rose-400 hover:bg-rose-500/10" onClick={() => setSure(true)}>Take off the plan</button><button type="submit" className="btn-primary">Save</button></div>}
      </form>
    </Modal>
  )
}

/** The plan on a student's own page. */
export function StudentPlan({ studentId }) {
  const store = useStore()
  const { planStudents, plans, can } = store
  const runs = can('yearlong')
  const [mode, setMode] = useState('')
  const row = currentPlan(planStudents, studentId) || planStudents.filter((x) => x.studentId === studentId).at(-1)
  if (!row && !runs) return null
  const st = row && planState(row, store)
  return (
    <section className="panel p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">Year-long plan</h2>
        {runs && (row ? <span className="flex gap-1"><button className="btn-ghost h-8 px-2 text-xs" onClick={() => setMode('edit')}>Change plan</button>{st.next && row.status === 'Active' && <button className={`${st.need ? 'btn-primary' : 'btn-ghost'} h-8 px-3 text-xs`} onClick={() => setMode('start')}>Start next course</button>}</span>
          : <button className="btn-ghost h-8 px-2 text-xs" onClick={() => setMode('put')}><Plus size={14} /> Put on a plan</button>)}
      </div>
      {!row ? <p className="text-sm text-zinc-500">Not on a year-long plan.</p> : (<>
        <p className="mb-3 flex flex-wrap items-center gap-2 text-sm text-zinc-400"><Route size={15} aria-hidden="true" />{plans.find((p) => p.id === row.planId)?.name}{row.endDate && `, until ${fmtDay(row.endDate)}`} <Badge value={row.status} /></p>
        <PlanPath steps={st.steps} />
        {st.need && <p className="mt-3 text-sm font-medium text-amber-400">{needText(st)}</p>}
      </>)}
      {mode === 'put' && <PutOnPlan studentId={studentId} onClose={() => setMode('')} />}
      {mode === 'edit' && <EditStudentPlan row={row} onClose={() => setMode('')} />}
      {mode === 'start' && <StartCourse row={row} onClose={() => setMode('')} />}
    </section>
  )
}
