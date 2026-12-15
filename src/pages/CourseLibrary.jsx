import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Search, Pencil, Copy, Printer, FileText, ExternalLink, Plus, ChevronRight, Check } from 'lucide-react'
import { Button } from '@astryxdesign/core/Button'
import { useStore } from '../data/store'
import { supabase } from '../data/supabase'
import { PageHeader, Modal, RecordForm, EmptyState } from '../components/ui'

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

export default function CourseLibrary() {
  const { courses, programs, isOps } = useStore()
  const stats = useCourseStats()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [program, setProgram] = useState('')
  const [edit, modal] = useCourseEditor()
  const programName = (id) => programs.find((p) => p.id === id)?.name || 'Other courses'
  const list = courses
    .filter((c) => isOps || c.published !== false)
    .filter((c) => !program || c.programId === program)
    .filter((c) => !q || `${c.name} ${c.level} ${c.audience} ${c.description}`.toLowerCase().includes(q.toLowerCase()))
  const groups = [...new Set(list.map((c) => c.programId || ''))].sort((a, b) => (programs.find((p) => p.id === a)?.sort ?? 99) - (programs.find((p) => p.id === b)?.sort ?? 99))

  return (
    <>
      <PageHeader title="Course library" subtitle="Everything you need on a call with a parent or a school: who each course is for, what children learn, the price and the files to send."
        action={isOps ? <Button variant="primary" label="New course" icon={<Plus size={16} />} onClick={() => edit('new')} /> : null} />
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <label className="relative min-w-56 flex-1 sm:max-w-sm">
          <span className="sr-only">Search courses</span>
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" aria-hidden="true" />
          <input className="input pl-9" placeholder="Search courses" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <label className="sr-only" htmlFor="cl-program">Program</label>
        <select id="cl-program" className="input w-auto" value={program} onChange={(e) => setProgram(e.target.value)}>
          <option value="">All programs</option>
          {programs.filter((p) => p.active).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </div>

      {!list.length && <EmptyState text={courses.length ? 'No course matches that search.' : isOps ? 'No courses yet. Add your first course sheet so sales can use it on calls.' : 'No course sheets yet. Ask an admin to add them.'} />}

      {groups.map((g) => (
        <section key={g || 'none'} className="anim-item panel mb-5">
          <h2 className="px-5 pb-1 pt-4 text-sm font-semibold text-zinc-200">{programName(g)}</h2>
          <ul className="divide-y divide-zinc-700/70">
            {list.filter((c) => (c.programId || '') === g).map((c) => {
              const s = stats[c.id]
              return (
                <li key={c.id}>
                  <button onClick={() => navigate(`/courses/${c.id}`)} className="flex w-full items-center gap-4 px-5 py-3.5 text-left transition-colors hover:bg-white/[0.03]">
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2 font-medium text-zinc-100">{c.name}
                        {c.level && <span className="rounded bg-white/5 px-1.5 py-0.5 text-[11px] font-normal text-zinc-400">{c.level}</span>}
                        {c.published === false && <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[11px] font-normal text-amber-400">Draft</span>}
                      </span>
                      <span className="mt-0.5 block truncate text-sm text-zinc-400">{[c.audience, c.duration || `${c.sessionsPlanned} sessions`].filter(Boolean).join(', ')}</span>
                    </span>
                    <span className="hidden text-right text-sm sm:block">
                      <span className="block text-zinc-200">{c.price || 'Price not set'}</span>
                      <span className="block text-xs text-zinc-500">{s?.students ? `${s.students} ${s.students === 1 ? "student" : "students"} taught` : 'New course'}</span>
                    </span>
                    <ChevronRight size={16} className="text-zinc-500" aria-hidden="true" />
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
      {modal}
    </>
  )
}

const Block = ({ title, children }) => (
  <section className="anim-item panel p-5">
    <h2 className="mb-2 text-sm font-semibold text-zinc-200">{title}</h2>
    {children}
  </section>
)

const List = ({ text }) => (
  <ul className="space-y-1.5 text-sm text-zinc-300">
    {lines(text).map((l) => <li key={l} className="flex gap-2"><Check size={15} className="mt-0.5 shrink-0 text-emerald-500" aria-hidden="true" />{l}</li>)}
  </ul>
)

export function CourseSheet() {
  const { id } = useParams()
  const { courses, programs, isOps } = useStore()
  const stats = useCourseStats()
  const [edit, modal] = useCourseEditor()
  const [copied, setCopied] = useState(false)
  const c = courses.find((x) => x.id === id)
  if (!c || (!isOps && c.published === false)) return <EmptyState text="This course sheet is not available." />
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

  return (
    <>
      <p className="mb-3 text-sm"><Link to="/courses" className="text-zinc-500 hover:text-zinc-300">Course library</Link></p>
      <PageHeader title={c.name} subtitle={[program, c.level, c.published === false ? 'Draft, only managers see it' : ''].filter(Boolean).join(', ')}
        action={(
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <Button label={copied ? 'Copied' : 'Copy for WhatsApp'} icon={copied ? <Check size={15} /> : <Copy size={15} />} onClick={copy} />
            <Button label="Print or save PDF" icon={<Printer size={15} />} onClick={() => window.print()} />
            {isOps && <Button variant="primary" label="Edit" icon={<Pencil size={15} />} onClick={() => edit(c)} />}
          </div>
        )} />

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Block title="Overview">
            <p className="text-sm text-zinc-300">{c.description || 'No overview yet.'}</p>
            <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
              <div><dt className="text-xs text-zinc-500">Who it is for</dt><dd className="text-zinc-200">{c.audience || 'Not set'}</dd></div>
              <div><dt className="text-xs text-zinc-500">Length</dt><dd className="text-zinc-200">{c.duration || `${c.sessionsPlanned} sessions`}</dd></div>
              <div><dt className="text-xs text-zinc-500">Where and how</dt><dd className="text-zinc-200">{c.format || 'Not set'}</dd></div>
            </dl>
          </Block>
          {lines(c.outcomes).length > 0 && <Block title="What students learn"><List text={c.outcomes} /></Block>}
          {lines(c.builds).length > 0 && <Block title="What they build"><List text={c.builds} /></Block>}
          {faqs.length > 0 && (
            <Block title="Questions parents ask">
              <dl className="divide-y divide-zinc-700/70">
                {faqs.map((f) => <div key={f.q} className="py-2.5 first:pt-0 last:pb-0"><dt className="text-sm font-medium text-zinc-200">{f.q}</dt><dd className="mt-0.5 text-sm text-zinc-400">{f.a}</dd></div>)}
              </dl>
            </Block>
          )}
          {(c.skills || []).length > 0 && (
            <Block title="Skills we track every session">
              <div className="flex flex-wrap gap-1.5">{c.skills.map((k) => <span key={k} className="rounded bg-brand-500/10 px-2 py-0.5 text-xs text-brand-400">{k}</span>)}</div>
            </Block>
          )}
        </div>

        <div className="space-y-5">
          <section className="board theme-dark anim-item rounded-lg p-5">
            <p className="text-xs text-board-muted">Fee</p>
            <p className="board-figure mt-1 text-2xl font-medium">{c.price || 'Ask the office'}</p>
            <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
              {[['Students taught', s?.students ?? 0], ['Learning now', s?.active ?? 0], ['Classes run', s?.done ?? 0]].map(([l, n]) => (
                <div key={l} className="rounded-md bg-white/5 px-2 py-2"><dd className="board-figure text-lg">{n}</dd><dt className="text-[11px] text-board-muted">{l}</dt></div>
              ))}
            </dl>
          </section>
          {lines(c.pitch).length > 0 && <Block title="Talking points"><List text={c.pitch} /></Block>}
          <Block title="Files to send">
            {c.brochureUrl || c.sampleUrl ? (
              <ul className="space-y-1">
                {[[c.brochureUrl, 'Brochure'], [c.sampleUrl, 'Sample progress report']].filter(([u]) => u).map(([u, l]) => (
                  <li key={l}><a href={u} target="_blank" rel="noreferrer" className="-mx-2 flex items-center gap-2 rounded-md px-2 py-1.5 text-sm text-zinc-200 hover:bg-white/[0.04]"><FileText size={15} className="text-zinc-500" aria-hidden="true" /><span className="flex-1">{l}</span><ExternalLink size={13} className="text-zinc-500" aria-hidden="true" /></a></li>
                ))}
              </ul>
            ) : <p className="text-sm text-zinc-500">{isOps ? 'Add a brochure and a sample report with Edit.' : 'No files yet.'}</p>}
          </Block>
        </div>
      </div>
      {modal}
    </>
  )
}
