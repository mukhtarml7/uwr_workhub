import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { Search, Pencil, Copy, Printer, FileText, ExternalLink, Plus, ArrowLeft, Check, Trash2, EyeOff, MoreVertical, Users, MapPin, Clock, CalendarPlus } from 'lucide-react'
import { Button } from '@astryxdesign/core/Button'
import { useStore } from '../data/store'
import { supabase } from '../data/supabase'
import { Avatar, PageHeader, Modal, Pills, RecordForm, EmptyState } from '../components/ui'
import CourseCover, { coverGround, coverInk } from '../components/CourseCover'
import { LEVELS, courseKind } from '../data/courseArt'
import { enrolmentProgress } from '../data/training'
import { contentCall } from '../data/google'

const courseFields = (programs) => [
  { name: 'name', label: 'Course name', required: true },
  { name: 'programId', label: 'Program', type: 'select', allowEmpty: true, options: programs.map((p) => ({ value: p.id, label: p.name })) },
  { name: 'level', label: 'Level', placeholder: 'e.g. Beginner, Level 2' },
  { name: 'audience', label: 'Who it is for', placeholder: 'e.g. Ages 8 to 11, no experience needed' },
  { name: 'duration', label: 'Length', placeholder: 'e.g. 12 weeks, one 90 minute class a week' },
  { name: 'format', label: 'Where and how', placeholder: 'e.g. Weekend class at our centre, groups of 8' },
  { name: 'sessionsPlanned', label: 'Sessions in the course', type: 'number' },
  { name: 'price', label: 'Price', placeholder: 'e.g. AED 1,450, kit included' },
  { name: 'description', label: 'Short overview (one or two sentences)', type: 'textarea' },
  { name: 'outcomes', label: 'What students learn (one per line)', type: 'textarea' },
  { name: 'builds', label: 'What they build or take home (one per line)', type: 'textarea' },
  { name: 'pitch', label: 'Talking points for sales (one per line)', type: 'textarea' },
  { name: 'faq', label: 'Questions parents ask (Q: on one line, the answer on the next)', type: 'textarea' },
  { name: 'skills', label: 'Skills rated each session (comma separated)', full: true },
  { name: 'brochureUrl', label: 'Brochure link (Drive or website)', type: 'url', full: true },
  { name: 'sampleUrl', label: 'Sample progress report link (no real student names)', type: 'url', full: true },
  { name: 'published', label: 'Show to sales and marketing', type: 'select', options: [{ value: 'true', label: 'Yes, ready to share' }, { value: 'false', label: 'Not yet, draft' }] },
]

const lines = (t) => String(t || '').split('\n').map((x) => x.replace(/^[-•*]\s*/, '').trim()).filter(Boolean)

/** "Q: ...\nanswer" pairs. Lines before the first Q: are ignored. */
const faqPairs = (t) => {
  const out = []
  lines(t).forEach((l) => {
    if (/^q[:.)]/i.test(l)) out.push({ q: l.replace(/^q[:.)]\s*/i, ''), a: '' })
    else if (out.length) out[out.length - 1].a += (out[out.length - 1].a ? ' ' : '') + l.replace(/^a[:.)]\s*/i, '')
  })
  return out
}

/** Students taught and classes delivered per course, without opening any student record. */
function useCourseStats() {
  const { live, enrolments, sessions } = useStore()
  const [rows, setRows] = useState(null)
  useEffect(() => {
    if (!live) return
    supabase.rpc('wh_course_stats').then(({ data }) => setRows(data || []))
  }, [live])
  return useMemo(() => {
    if (live) return Object.fromEntries((rows || []).map((r) => [r.course_id, { students: r.students, active: r.active, done: r.sessions_done }]))
    const out = {}
    enrolments.forEach((e) => {
      const s = (out[e.courseId] ||= { students: new Set(), active: 0, done: 0 })
      s.students.add(e.studentId)
      if (e.status === 'Active') s.active += 1
      s.done += sessions.filter((x) => x.enrolmentId === e.id && x.status === 'Completed').length
    })
    return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, { ...v, students: v.students.size }]))
  }, [live, rows, enrolments, sessions])
}

function useCourseEditor() {
  const { add, update, programs } = useStore()
  const [editing, setEditing] = useState(null)
  const save = (d) => {
    const data = { ...d, sessionsPlanned: Number(d.sessionsPlanned) || 12, published: d.published !== 'false', skills: String(d.skills || '').split(',').map((s) => s.trim()).filter(Boolean) }
    if (editing === 'new') add('courses', data); else update('courses', editing.id, data)
    setEditing(null)
  }
  const modal = (
    <Modal open={!!editing} title={editing === 'new' ? 'New course' : 'Edit course sheet'} onClose={() => setEditing(null)} width={640}>
      <RecordForm fields={courseFields(programs.filter((p) => p.active))} onSubmit={save}
        initial={editing === 'new'
          ? { sessionsPlanned: 12, published: 'true', skills: 'Building, Coding, Problem solving, Teamwork, Creativity' }
          : editing && { ...editing, skills: (editing.skills || []).join(', '), published: String(editing.published !== false) }} />
    </Modal>
  )
  return [setEditing, modal]
}

/** What sales still needs before this course can be shared. */
const missing = (c) => [!c.audience && 'ages', !c.price && 'price', !c.outcomes && 'what they learn', !c.builds && 'what they build'].filter(Boolean)

/**
 * Delete a course. A course nobody is enrolled in goes after one confirmation. One with students also holds their
 * sessions and feedback, so only an admin can delete it, and only after typing its name. Hiding it is always offered.
 */
function DeleteCourse({ course, onClose, onDeleted }) {
  const { enrolments, sessions, update, remove, myAccess } = useStore()
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const ens = enrolments.filter((e) => e.courseId === course.id)
  const kids = new Set(ens.map((e) => e.studentId)).size
  const booked = sessions.filter((x) => ens.some((e) => e.id === x.enrolmentId)).length
  const blocked = ens.length > 0 && myAccess !== 'admin'
  const ready = !blocked && (!ens.length || typed.trim().toLowerCase() === course.name.trim().toLowerCase())
  const go = async () => {
    setBusy(true)
    // Stop at the first failure, so a course is never removed while some of its records are still there.
    for (const e of ens) if (!await remove('enrolments', e.id)) return onClose()
    if (await remove('courses', course.id)) onDeleted()
    else onClose()
  }
  const hide = () => { update('courses', course.id, { published: false }); onClose() }
  const some = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`
  return (
    <Modal open title={`Delete ${course.name}?`} onClose={onClose} width={ens.length ? 560 : 460}>
      <div className="space-y-4 text-sm text-zinc-300">
        {!ens.length && <p>Nobody is enrolled in this course. Deleting it removes the course page for everyone and can’t be undone.</p>}
        {ens.length > 0 && (
          <p className="rounded-md bg-rose-500/10 px-4 py-3 text-rose-300">
            {blocked
              ? `${some(kids, 'student')} took or are taking this course, so only an admin can delete it.`
              : `This also deletes the course records of ${some(kids, 'student')}, with ${some(booked, 'session')} and their feedback. It can’t be undone.`}
          </p>
        )}
        {ens.length > 0 && !blocked && (
          <label className="block"><span className="label">Type the course name to confirm: {course.name}</span>
            <input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" /></label>
        )}
        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          {course.published !== false && <button className="btn-ghost mr-auto" onClick={hide}><EyeOff size={15} /> Hide from sales instead</button>}
          <button className="btn-ghost" onClick={onClose}>{blocked ? 'Close' : 'Cancel'}</button>
          {!blocked && <button className="btn-danger" disabled={!ready || busy} onClick={go}><Trash2 size={15} /> {busy ? 'Deleting…' : 'Delete course'}</button>}
        </div>
      </div>
    </Modal>
  )
}

function CardMenu({ course, onEdit, onDelete }) {
  const [open, setOpen] = useState(false)
  const box = useRef(null)
  useEffect(() => {
    if (!open) return
    const esc = (e) => { if (e.key === 'Escape') setOpen(false) }
    const outside = (e) => { if (!box.current?.contains(e.target)) setOpen(false) }
    window.addEventListener('keydown', esc)
    document.addEventListener('pointerdown', outside)
    return () => { window.removeEventListener('keydown', esc); document.removeEventListener('pointerdown', outside) }
  }, [open])
  const item = 'flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm'
  return (
    <div ref={box} className="absolute right-3 top-3 z-20">
      <button aria-label={`Options for ${course.name}`} aria-expanded={open} onClick={() => setOpen((o) => !o)} className="flex h-9 w-9 items-center justify-center rounded-full bg-zinc-900 text-zinc-200 shadow-[var(--shadow-stock)] transition-transform hover:scale-105"><MoreVertical size={16} /></button>
      {open && (
        <div className="anim-pop panel absolute right-0 top-11 w-44 p-1.5 shadow-xl">
          <button className={`${item} text-zinc-200 hover:bg-white/[0.06]`} onClick={() => { setOpen(false); onEdit() }}><Pencil size={14} /> Edit</button>
          {onDelete && <button className={`${item} text-rose-300 hover:bg-rose-500/10`} onClick={() => { setOpen(false); onDelete() }}><Trash2 size={14} /> Delete</button>}
        </div>
      )}
    </div>
  )
}

function CourseCard({ course: c, students = 0, runs, onEdit, onDelete }) {
  const gaps = missing(c)
  return (
    <div className="cover-host panel group relative flex h-full flex-col transition-[transform,box-shadow] duration-300 ease-out hover:-translate-y-1 hover:shadow-[var(--shadow-stock-lift)]">
      {runs && <CardMenu course={c} onEdit={onEdit} onDelete={onDelete} />}
      <Link to={`/courses/${c.id}`} className="flex flex-1 flex-col rounded-lg">
        <span className="relative block">
          <CourseCover course={c} className="h-24 rounded-t-lg" />
          {c.published === false && <span className="absolute bottom-3 left-3 rounded-full bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-zinc-300">Draft</span>}
        </span>
        <span className="flex flex-1 flex-col gap-3 p-4">
          <span>
            <h2 className="font-display text-lg font-bold leading-snug tracking-tight text-zinc-100">{c.name}</h2>
            <span className="mt-1 block text-sm text-zinc-500">{[courseKind(c).label, c.level].filter(Boolean).join(', ')}</span>
          </span>
          <span className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-400">
            {c.format && <span className="flex min-w-0 items-center gap-1.5"><MapPin size={13} className="shrink-0" aria-hidden="true" /><span className="line-clamp-1">{c.format}</span></span>}
            {students > 0 && <span className="flex items-center gap-1.5"><Users size={13} aria-hidden="true" />{students} {students === 1 ? 'student' : 'students'}</span>}
          </span>
          <span className="mt-auto border-t border-zinc-700/70 pt-3 text-sm">
            {c.price ? <strong className="font-semibold text-zinc-100">{c.price}</strong> : <span className="text-zinc-500">{runs ? `Still needs ${gaps.join(', ')}` : 'Ask the office for the price'}</span>}
          </span>
        </span>
      </Link>
    </div>
  )
}

const isOnline = (c) => /online/i.test(c.format || '')

export default function CourseLibrary() {
  const { courses, programs, can, sees, heads, enrolments, trials, me } = useStore()
  const runs = can('courses'), all = sees('courses')
  const taught = new Set([...enrolments, ...trials].filter((x) => x.trainerId === me).flatMap((x) => [x.courseId, x.fitCourseId]))
  const stats = useCourseStats()
  const [q, setQ] = useState('')
  const [level, setLevel] = useState('')
  const [mode, setMode] = useState('')
  const [program, setProgram] = useState('')
  const [deleting, setDeleting] = useState(null)
  const [edit, modal] = useCourseEditor()
  const visible = courses.filter((c) => (all || taught.has(c.id)) && (runs || c.published !== false))
  const levelOf = (c) => (LEVELS.includes(c.level) ? c.level : 'Other')
  const levels = [...LEVELS, 'Other'].filter((l) => visible.some((c) => levelOf(c) === l))
  const usedPrograms = programs.filter((p) => visible.some((c) => c.programId === p.id))
  const list = visible
    .filter((c) => !level || levelOf(c) === level)
    .filter((c) => !mode || (mode === 'online') === isOnline(c))
    .filter((c) => !program || c.programId === program)
    .filter((c) => !q || `${c.name} ${c.level} ${c.audience} ${c.description} ${courseKind(c).label}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => levels.indexOf(levelOf(a)) - levels.indexOf(levelOf(b)) || a.name.localeCompare(b.name))
  const drafts = visible.filter((c) => c.published === false).length

  return (
    <>
      <PageHeader title="Courses" subtitle={runs && drafts ? `${visible.length} courses. ${drafts} ${drafts === 1 ? 'is a draft' : 'are drafts'} that Sales can’t see yet.` : 'Who each course is for, what children learn, the price and the files to send.'}
        action={runs ? <Button variant="primary" label="New course" icon={<Plus size={16} />} onClick={() => edit('new')} /> : null} />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <label className="relative min-w-52 flex-1 sm:max-w-xs">
          <span className="sr-only">Search courses</span>
          <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" aria-hidden="true" />
          <input aria-label="Search courses" className="input h-10 rounded-full pl-10" placeholder="Search courses" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        {levels.length > 1 && <Pills label="Level" value={level} onChange={setLevel} options={[['', 'All', visible.length], ...levels.map((l) => [l, l, visible.filter((c) => levelOf(c) === l).length])]} />}
        {visible.some(isOnline) && <Pills label="Where" value={mode} onChange={setMode} options={[['', 'Anywhere'], ['online', 'Online'], ['person', 'In person']]} />}
        {usedPrograms.length > 1 && <>
          <label className="sr-only" htmlFor="cl-program">Program</label>
          <select id="cl-program" className="input h-10 w-auto rounded-full" value={program} onChange={(e) => setProgram(e.target.value)}>
            <option value="">All programs</option>
            {usedPrograms.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </>}
      </div>

      {!list.length && <EmptyState text={visible.length ? 'No course matches that. Try another level or word.' : runs ? 'No courses yet. Add your first course so sales can use it on calls.' : 'No courses to show yet. Ask an admin to add them.'} />}

      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
        <AnimatePresence mode="popLayout" initial={false}>
          {list.map((c) => (
            <motion.li key={c.id} layout initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.94 }} transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}>
              <CourseCard course={c} students={stats[c.id]?.students} runs={runs} onEdit={() => edit(c)} onDelete={heads('courses') ? () => setDeleting(c) : null} />
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      {modal}
      {deleting && <DeleteCourse course={deleting} onClose={() => setDeleting(null)} onDeleted={() => setDeleting(null)} />}
    </>
  )
}

/** `inside` blocks are for the team only, so they stay off the printed sheet a parent gets. */
const Block = ({ title, inside, children }) => (
  <section className={`anim-item panel p-6 ${inside ? 'print:hidden' : ''}`}>
    <h2 className="mb-3 font-display text-base font-bold tracking-tight text-zinc-100">{title}</h2>
    {children}
  </section>
)

const List = ({ text }) => (
  <ul className="space-y-1.5 text-sm text-zinc-300">
    {lines(text).map((l) => <li key={l} className="flex gap-2"><Check size={15} className="mt-0.5 shrink-0 text-brand-400" aria-hidden="true" />{l}</li>)}
  </ul>
)

/** What WorkHub took from the overview file, and a way to read it again after the file changes. */
function OverviewCheck({ course: c }) {
  const { live, previewing } = useStore()
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState('')
  const canRead = live && !previewing && c.brochureUrl && !(c.audience && c.duration && c.outcomes && c.builds)
  if (!c.overviewNote && !canRead) return null
  const read = async () => {
    setBusy(true); setSaid('')
    try { await contentCall('courses', { course_id: c.id }) } catch (e) { setSaid(e.message) }
    setBusy(false)
  }
  return (
    <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-zinc-300 print:hidden">
      <p role="status" className="min-w-0 flex-1 basis-72">{busy ? 'Reading the overview file' : said || c.overviewNote || 'WorkHub can fill the empty boxes from the overview file.'}</p>
      {canRead && <button className="btn-ghost" disabled={busy} onClick={read}><FileText size={15} aria-hidden="true" /> Read the overview file</button>}
    </div>
  )
}

export function CourseSheet() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { courses, programs, students, enrolments, sessions, memberName, can, sees, heads, amTrainer } = useStore()
  const runs = can('courses')
  const canTeach = sees('classes') || amTrainer
  const stats = useCourseStats()
  const [edit, modal] = useCourseEditor()
  const [deleting, setDeleting] = useState(false)
  const [copied, setCopied] = useState(false)
  const c = courses.find((x) => x.id === id)
  if (!c || (!runs && c.published === false)) return <EmptyState text="This course sheet is not available." />
  const s = stats[c.id]
  const program = programs.find((p) => p.id === c.programId)?.name
  const faqs = faqPairs(c.faq)

  // Plain text a salesperson can paste into WhatsApp or an email.
  const summary = [
    `*${c.name}*${c.level ? ` (${c.level})` : ''}`,
    c.description,
    c.audience && `For: ${c.audience}`,
    `Length: ${c.duration || `${c.sessionsPlanned} sessions`}`,
    c.format && `Format: ${c.format}`,
    lines(c.outcomes).length ? `What they learn:\n${lines(c.outcomes).map((l) => `- ${l}`).join('\n')}` : '',
    lines(c.builds).length ? `What they build:\n${lines(c.builds).map((l) => `- ${l}`).join('\n')}` : '',
    c.price && `Fee: ${c.price}`,
    c.brochureUrl && `Brochure: ${c.brochureUrl}`,
    'Unique World Robotics',
  ].filter(Boolean).join('\n\n')
  const copy = async () => { try { await navigator.clipboard.writeText(summary); setCopied(true); setTimeout(() => setCopied(false), 2000) } catch { setCopied(false) } }

  const ink = coverInk(c)
  const gaps = missing(c)
  const learners = enrolments.filter((e) => e.courseId === c.id && e.status !== 'Cancelled')
  const more = courses.filter((x) => x.id !== c.id && x.level === c.level && (runs || x.published !== false)).slice(0, 3)
  const facts = [
    [Users, 'Who it is for', c.audience || 'Not set yet'],
    [Clock, 'Length', c.duration || `${c.sessionsPlanned} sessions`],
    [MapPin, 'Where', c.format || 'Not set yet'],
  ]

  return (
    <>
      <Link to="/courses" className="btn-ghost -ml-3 mb-2 max-md:hidden print:hidden"><ArrowLeft size={15} /> All courses</Link>
      <header className="cover-host anim-item relative mb-5 overflow-hidden rounded-xl" style={{ background: coverGround(c), color: ink }}>
        <CourseCover course={c} align="xMaxYMid" className="h-36 md:absolute md:inset-y-0 md:right-0 md:h-auto md:w-[46%]" />
        <div className="relative flex flex-col justify-end md:min-h-56 px-6 py-7 sm:px-9 md:w-[58%]">
          <p className="text-sm font-medium text-inherit">{[program, courseKind(c).label, c.level].filter(Boolean).join(', ')}</p>
          <h1 className="mt-1 font-display text-4xl font-bold leading-[1.05] text-inherit tracking-tight text-balance sm:text-5xl">{c.name}</h1>
          {c.published === false && <p className="mt-3 text-sm text-inherit">Draft. Sales and Marketing don’t see it yet.</p>}
        </div>
      </header>

      <div className="mb-5 flex flex-wrap items-center gap-2 print:hidden">
        <Button variant="primary" label={copied ? 'Copied' : 'Copy for WhatsApp'} icon={copied ? <Check size={15} /> : <Copy size={15} />} onClick={copy} />
        <Button label="Print or save PDF" icon={<Printer size={15} />} onClick={() => window.print()} />
        {runs && <span className="flex items-center gap-2 sm:ml-auto">
          <Button label="Edit" icon={<Pencil size={15} />} onClick={() => edit(c)} />
          {heads('courses') && <button className="btn text-rose-300 hover:bg-rose-500/10" onClick={() => setDeleting(true)}><Trash2 size={15} /> Delete</button>}
        </span>}
      </div>

      {runs && gaps.length > 0 && (
        <button onClick={() => edit(c)} className="mb-5 flex w-full items-center gap-3 rounded-lg bg-sun px-5 py-3.5 text-left text-sm text-on-sun transition-colors hover:bg-sun-strong print:hidden">
          <Pencil size={16} aria-hidden="true" /><span className="flex-1"><strong className="font-semibold">Finish this course.</strong> Still needed: {gaps.join(', ')}.</span>
        </button>
      )}

      {runs && (c.published === false || gaps.length > 0) && <OverviewCheck course={c} />}

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Block title="Overview">
            <p className="max-w-prose text-[15px] leading-relaxed text-zinc-300">{c.description || 'No overview yet.'}</p>
            <dl className="mt-5 grid gap-4 border-t border-zinc-700/70 pt-5 text-sm sm:grid-cols-3">
              {facts.map(([Icon, l, v]) => <div key={l} className="relative pl-8"><dt className="text-xs text-zinc-500"><Icon size={18} className="absolute left-0 top-0.5 text-brand-400" aria-hidden="true" />{l}</dt><dd className="mt-0.5 font-medium text-zinc-100">{v}</dd></div>)}
            </dl>
          </Block>
          {lines(c.outcomes).length > 0 && <Block title="What students learn"><List text={c.outcomes} /></Block>}
          {lines(c.builds).length > 0 && <Block title="What they build"><List text={c.builds} /></Block>}
          {canTeach && (
            <Block inside title="Students on this course">
              {learners.length ? (
                <ul className="divide-y divide-zinc-700/70">
                  {learners.map((e) => {
                    const st = students.find((x) => x.id === e.studentId)
                    const p = enrolmentProgress(e, sessions)
                    return st && (
                      <li key={e.id}><Link to={`/students/${st.id}`} className="-mx-2 flex items-center gap-3 rounded-md px-2 py-2.5 transition-colors hover:bg-white/[0.04]">
                        <Avatar name={st.name} size="h-9 w-9" />
                        <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-zinc-100">{st.name}</span><span className="block truncate text-xs text-zinc-500">with {memberName(e.trainerId)}</span></span>
                        <span className="w-32"><span className="block h-2 overflow-hidden rounded-full bg-zinc-800"><span className="block h-full rounded-full bg-brand-500" style={{ width: `${p.pct}%` }} /></span><span className="mt-1 block text-right text-xs tabular-nums text-zinc-500">{p.done} of {p.planned}</span></span>
                      </Link></li>
                    )
                  })}
                </ul>
              ) : <p className="flex flex-wrap items-center justify-between gap-3 text-sm text-zinc-500">Nobody is enrolled yet. {can('classes') && <Link to="/students" className="btn-ghost"><CalendarPlus size={15} /> Enrol a student</Link>}</p>}
            </Block>
          )}
          {faqs.length > 0 && (
            <Block title="Questions parents ask">
              <div className="divide-y divide-zinc-700/70">
                {faqs.map((f, i) => <details key={f.q} open={i === 0} className="group py-3 first:pt-0 last:pb-0"><summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-medium text-zinc-100">{f.q}<Plus size={16} className="shrink-0 text-zinc-500 transition-transform group-open:rotate-45" aria-hidden="true" /></summary><p className="mt-1.5 max-w-prose text-sm text-zinc-400">{f.a}</p></details>)}
              </div>
            </Block>
          )}
        </div>

        <div className="space-y-5">
          <section className="board theme-dark anim-item rounded-lg p-6">
            <p className="text-sm text-board-muted">Fee</p>
            <p className={`board-figure mt-1 text-balance ${c.price ? 'text-3xl text-sun' : 'text-xl'}`}>{c.price || 'Not set yet'}</p>
            <dl className="mt-5 grid grid-cols-3 gap-3 border-t border-board-line pt-4">
              {[['taught', s?.students ?? 0], ['learning now', s?.active ?? 0], ['classes run', s?.done ?? 0]].map(([l, n]) => (
                <div key={l} className="flex flex-col-reverse"><dt className="text-xs text-board-muted">{l}</dt><dd className="board-figure text-2xl">{n}</dd></div>
              ))}
            </dl>
          </section>
          {lines(c.pitch).length > 0 && <Block inside title="Talking points"><List text={c.pitch} /></Block>}
          <Block inside title="Files to send">
            {c.brochureUrl || c.sampleUrl ? (
              <ul className="space-y-2">
                {[[c.brochureUrl, 'Course overview'], [c.sampleUrl, 'Sample progress report']].filter(([u]) => u).map(([u, l]) => (
                  <li key={l}><a href={u} target="_blank" rel="noreferrer" className="group flex items-center gap-3 rounded-md bg-zinc-800 px-3.5 py-3 text-sm font-medium text-zinc-100 transition-colors hover:bg-sun hover:text-on-sun"><FileText size={17} aria-hidden="true" /><span className="flex-1">{l}</span><ExternalLink size={14} aria-hidden="true" /></a></li>
                ))}
              </ul>
            ) : <p className="text-sm text-zinc-500">{runs ? 'Add a brochure and a sample report with Edit.' : 'No files yet.'}</p>}
          </Block>
          {(c.skills || []).length > 0 && (
            <Block title="Skills we track every session">
              <div className="flex flex-wrap gap-2">{c.skills.map((k) => <span key={k} className="rounded-full bg-zinc-800 px-3 py-1 text-xs font-medium text-zinc-200">{k}</span>)}</div>
            </Block>
          )}
        </div>
      </div>

      {more.length > 0 && (
        <section className="mt-10 print:hidden">
          <h2 className="mb-4 font-display text-xl font-bold tracking-tight">More {LEVELS.includes(c.level) ? c.level.toLowerCase() : ''} courses</h2>
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{more.map((x) => <CourseCard key={x.id} course={x} students={stats[x.id]?.students} />)}</div>
        </section>
      )}
      {modal}
      {deleting && <DeleteCourse course={c} onClose={() => setDeleting(false)} onDeleted={() => navigate('/courses')} />}
    </>
  )
}
