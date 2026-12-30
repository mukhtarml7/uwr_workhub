// Printable student report, generated from session feedback. Print → Save as PDF to send it.
import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Printer, ArrowLeft, Share2, Copy, Check, MessageCircle, Mail } from 'lucide-react'
import Letterhead from '../components/Letterhead'
import { Modal } from '../components/ui'
import { supabase } from '../data/supabase'
import { useStore } from '../data/store'
import { useMediaUrls } from '../data/media'
import { buildReport, reportCourses } from '../data/report'
import { takes } from '../data/training'
import { lengthText } from '../data/classLength'
import { fmtDate, today } from '../data/dates'

const longDate = (iso) => new Date(iso + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

// WorkHub's own look, kept calm: the green of the menu at the top, the signal yellow for one label, light green behind the numbers.
const Title = ({ children, className = '' }) => <h2 className={`font-display text-lg font-bold tracking-tight break-after-avoid text-brand-400 ${className}`}>{children}</h2>

function Stat({ label, value, hint }) {
  return (
    <div className="rounded-lg bg-brand-500/[0.07] p-3.5">
      <p className="text-xs font-medium text-zinc-400">{label}</p>
      <p className="mt-1 break-words font-display text-2xl font-bold tabular-nums tracking-tight text-zinc-100">{value}</p>
      {hint && <p className="text-xs text-zinc-500">{hint}</p>}
    </div>
  )
}

// Average rating per session (one series, single hue). Hover a point for the session.
function TrendChart({ points }) {
  const [hover, setHover] = useState(null)
  if (points.length < 2) return <p className="text-sm text-zinc-500">The progress line appears after two rated sessions.</p>
  const W = 640, H = 180, L = 28, R = 12, T = 12, B = 26
  const x = (i) => L + (i * (W - L - R)) / (points.length - 1)
  const y = (v) => T + ((5 - v) * (H - T - B)) / 4
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.avg)}`).join(' ')
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Average skill rating per session">
        {[1, 2, 3, 4, 5].map((v) => (
          <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="currentColor" className="text-zinc-700" strokeWidth="1" strokeDasharray={v === 1 ? '' : '2 4'} />
            <text x={L - 8} y={y(v) + 4} textAnchor="end" className="fill-zinc-500 text-[10px]">{v}</text></g>
        ))}
        <path d={path} fill="none" stroke="var(--color-brand-500)" strokeWidth="2" strokeLinejoin="round" />
        {points.map((p, i) => (
          <g key={i} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
            <circle cx={x(i)} cy={y(p.avg)} r="14" fill="transparent" />
            <circle cx={x(i)} cy={y(p.avg)} r={hover === i ? 5 : 4} fill="var(--color-brand-500)" stroke="var(--color-snow)" strokeWidth="2" />
            {(i === 0 || i === points.length - 1 || points.length <= 8) && <text x={x(i)} y={H - 8} textAnchor={i === points.length - 1 ? 'end' : 'middle'} className="fill-zinc-500 text-[10px]">{fmtDate(p.date)}</text>}
          </g>
        ))}
        <text x={x(points.length - 1)} y={y(points.at(-1).avg) - 10} textAnchor="end" className="fill-zinc-300 text-[11px] font-medium">{points.at(-1).avg}/5</text>
      </svg>
      {hover !== null && (
        <div className="pointer-events-none absolute rounded-md border border-white/10 bg-zinc-900 px-2.5 py-1.5 text-xs shadow-lg" style={{ left: `${(x(hover) / W) * 100}%`, top: 0, transform: 'translateX(-50%)' }}>
          <p className="font-medium text-zinc-100">{fmtDate(points[hover].date)}, {points[hover].avg}/5</p>
          {points[hover].topics && <p className="max-w-56 text-zinc-400">{points[hover].topics}</p>}
        </div>
      )}
    </div>
  )
}

/** All courses, or one of them. Nothing to choose for a student with one course. */
export function CoursePicker({ options, value, onChange }) {
  if (options.length < 2) return null
  return <select aria-label="Report for" className="input h-9 w-auto max-w-64" value={value} onChange={(e) => onChange(e.target.value)}><option value="">All courses</option>{options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select>
}

function ShareLink({ student, course, courseName }) {
  const [open, setOpen] = useState(false)
  const [base, setBase] = useState('')
  const [err, setErr] = useState('')
  const [copied, setCopied] = useState(false)
  const load = async (reset = false) => {
    setErr('')
    if (!supabase) { setErr('Share links work on the live site.'); return }
    const { data, error } = await supabase.rpc('wh_report_link', { p_student: student.id, p_reset: reset })
    if (error) setErr(error.message); else setBase(`${window.location.origin}/r/${data}`)
  }
  const link = base && course ? `${base}?course=${course}` : base
  const first = student.name.split(' ')[0]
  const msg = `Hello${student.guardianName ? ` ${student.guardianName.split(' ')[0]}` : ''}, here is ${first}'s progress report${courseName ? ` for ${courseName}` : ''} from Unique World Robotics: ${link}`
  const phone = (student.guardianPhone || '').replace(/[^\d]/g, '')
  return (
    <>
      <button className="btn-ghost h-9 border border-white/10 px-3 text-sm" onClick={() => { setOpen(true); if (!link) load() }}><Share2 size={15} /> Share with parent</button>
      <Modal open={open} title="Share the report" onClose={() => setOpen(false)}>
        <div className="space-y-3">
          <p className="text-sm text-zinc-400">Anyone with this link sees this report{courseName && `, only ${courseName}`} (always up to date). It doesn’t show contact details or internal notes.</p>
          {err && <p className="text-sm text-rose-400">{err}</p>}
          {link && <>
            <div className="flex gap-2"><input readOnly value={link} onFocus={(e) => e.target.select()} className="input h-9 flex-1 text-xs" />
              <button className="btn-ghost h-9 px-3 text-xs" onClick={async () => { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1500) }}>{copied ? <Check size={13} /> : <Copy size={13} />} {copied ? 'Copied' : 'Copy'}</button></div>
            <div className="flex flex-wrap gap-2">
              <a className="btn-primary h-9 px-3 text-sm" target="_blank" rel="noreferrer" href={`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`}><MessageCircle size={15} /> WhatsApp{phone ? ` ${student.guardianName || 'guardian'}` : ''}</a>
              {student.guardianEmail && <a className="btn-ghost h-9 border border-white/10 px-3 text-sm" href={`mailto:${student.guardianEmail}?subject=${encodeURIComponent(`${first}'s progress report`)}&body=${encodeURIComponent(msg)}`}><Mail size={15} /> Email</a>}
            </div>
            <button className="text-xs text-zinc-500 hover:text-zinc-300" onClick={() => { if (window.confirm('Make a new link? The old one stops working.')) load(true) }}>Stop the old link and make a new one</button>
          </>}
        </div>
      </Modal>
    </>
  )
}

export default function StudentReport() {
  const { id } = useParams()
  const store = useStore()
  const [params, setParams] = useSearchParams()
  const student = store.students.find((s) => s.id === id)
  const urls = useMediaUrls(store.media.filter((m) => m.kind === 'photo' && store.sessions.some((s) => s.id === m.sessionId && s.studentId === id)))
  if (!student) return <p className="text-zinc-400">Student not found. <Link className="text-brand-400" to="/students">Back to students</Link></p>
  const options = reportCourses(id, store), course = options.some(([e]) => e === params.get('course')) ? params.get('course') : ''
  const r = buildReport(student, store, course)
  // Mirrors wh_works_with_student: someone who may only look can't make a link for parents.
  const works = ['classes', 'yearlong', 'competitions'].some(store.can) || store.enrolments.some((e) => e.studentId === id && (e.trainerId === store.me || store.batches.some((b) => b.id === e.batchId && takes(b, store.me)))) || store.entries.some((e) => e.studentId === id && e.status !== 'Withdrawn' && ([store.competitions.find((c) => c.id === e.competitionId), store.compTeams.find((t) => t.id === e.teamId)].some((x) => x?.coachId === store.me) || store.batches.some((b) => b.id === e.batchId && takes(b, store.me))))
  const photos = r.all.flatMap((s) => store.media.filter((m) => m.sessionId === s.id && m.kind === 'photo').map((m) => ({ ...m, src: urls[m.id], date: s.date, topics: s.topics }))).filter((p) => p.src)

  return (
    <div className="mx-auto max-w-3xl">
      <div className="print-hide mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link to={`/students/${id}`} className="btn-ghost h-9 px-2 text-sm max-md:hidden"><ArrowLeft size={15} /> {student.name}</Link>
        <div className="flex flex-wrap items-center gap-2"><CoursePicker options={options} value={course} onChange={(v) => setParams(v ? { course: v } : {}, { replace: true })} />{works && <ShareLink key={course} student={student} course={course} courseName={course && options.find(([e]) => e === course)[1]} />}<button className="btn-primary" onClick={() => window.print()}><Printer size={16} /> Print or save as PDF</button></div>
      </div>
      <ReportView student={student} r={r} photos={photos} />
    </div>
  )
}

/** One class: when it was, what was covered, what the trainer wrote, and its photos. */
function SessionEntry({ x, planned, student, photos }) {
  const { s, n, minutes, trainer, avg } = x
  const facts = [['Topics covered', s.topics], ['Trainer comments', s.feedback], ['Next step at home', s.homework]].filter(([, text]) => n && text)
  return (
    <li className="grid gap-x-6 gap-y-3 py-5 sm:grid-cols-[10rem_minmax(0,1fr)]">
      <div>
        <h3 className="font-display text-base font-bold tracking-tight text-zinc-100">{n ? `Session ${n}${planned >= n ? ` of ${planned}` : ''}` : 'Missed session'}</h3>
        <p className="mt-0.5 text-sm font-medium text-zinc-200">{longDate(s.date)}</p>
        <p className="text-xs text-zinc-500">{s.start}–{s.end}, {lengthText(minutes)}</p>
        <p className="mt-1 text-xs text-zinc-500">{[trainer && `With ${trainer}`, n && s.attendance].filter(Boolean).join(', ')}</p>
        {avg > 0 && <p className="text-xs text-zinc-500">Rating {avg}/5</p>}
      </div>
      <div className="min-w-0">
        {facts.length > 0 ? <dl className="space-y-3 text-sm">{facts.map(([label, text]) => <div key={label}><dt className="text-xs font-medium text-zinc-500">{label}</dt><dd className="mt-0.5 whitespace-pre-line break-words leading-relaxed text-zinc-200">{text}</dd></div>)}</dl>
          : <p className="text-sm text-zinc-500">{n ? 'No notes for this session.' : 'The class was missed.'}</p>}
        {photos.length > 0 && <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">{photos.map((p, i) => <li key={p.id}><img src={p.src} alt={`${student.name}’s class on ${fmtDate(s.date)}, photo ${i + 1}`} className="aspect-[4/3] w-full rounded-lg object-cover" /></li>)}</ul>}
      </div>
    </li>
  )
}

export function ReportView({ student, r, photos = [] }) {
  return (
      <article className="report panel space-y-7 p-8">
        <Letterhead />
        <div className="report-head rounded-xl bg-board px-6 py-5 text-board-type">
          <p className="text-sm font-semibold text-sun">Progress report</p>
          <h1 className="mt-1 break-words font-display text-3xl font-bold leading-tight tracking-tight text-board-type">{student.name}</h1>
          <p className="mt-1 text-sm text-board-muted">{[student.school, student.grade, student.className].filter(Boolean).join(', ')}</p>
          <dl className="mt-4 grid gap-x-6 gap-y-3 border-t border-board-line pt-4 text-sm sm:grid-cols-3">
            {[[r.courseNames.length > 1 ? 'Courses' : 'Course', r.courseNames.join(', ') || 'No course yet'], [r.trainers.length > 1 ? 'Trainers' : 'Trainer', r.trainers.join(', ')], ['Period', r.period && `${fmtDate(r.period[0])} to ${fmtDate(r.period[1])}`]].filter(([, v]) => v)
              .map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-xs text-board-muted">{k}</dt><dd className="mt-0.5 break-words font-medium">{v}</dd></div>)}
          </dl>
        </div>

        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Stat label="Sessions completed" value={`${r.done.length}${r.planned ? `/${r.planned}` : ''}`} hint={r.planned ? `${Math.round((r.done.length / r.planned) * 100)}% of the course${r.courseNames.length > 1 ? 's' : ''}` : ''} />
          <Stat label="Total course hours" value={r.hours.total || '—'} hint={r.courseNames.length > 1 ? `Across ${r.courseNames.length} courses` : ''} />
          <Stat label="Hours completed" value={r.hours.done} hint={r.hours.total ? `${Math.round((r.hours.total - r.hours.done) * 100) / 100} hours to go` : ''} />
          <Stat label="Attendance" value={r.attendance === null ? '—' : `${r.attendance}%`} />
          <Stat label="Average rating" value={r.overall ? `${r.overall}/5` : '—'} />
          <Stat label="Strongest skill" value={r.skills[0]?.skill ?? '—'} hint={r.skills[0] ? `${r.skills[0].now}/5` : ''} />
        </section>

        <section>
          <Title className="mb-2">Summary</Title>
          <p className="leading-relaxed text-zinc-200">{r.summary}</p>
        </section>

        {r.skills.length > 0 && (
          <section className="break-inside-avoid">
            <Title className="mb-3">Skills</Title>
            <div className="space-y-2.5">
              {r.skills.map((s) => (
                <div key={s.skill} className="grid grid-cols-[6.5rem_1fr_4.5rem] items-center gap-3 sm:grid-cols-[140px_1fr_90px] text-sm" title={`Started at ${s.start}/5, now ${s.now}/5`}>
                  <span className="text-zinc-300">{s.skill}</span>
                  <div className="relative h-2.5 rounded-full bg-white/[0.06]">
                    <div className="absolute inset-y-0 left-0 rounded-full bg-brand-500" style={{ width: `${(s.now / 5) * 100}%` }} />
                    <div className="absolute -top-1 h-[18px] w-0.5 rounded bg-zinc-400" style={{ left: `calc(${(s.start / 5) * 100}% - 1px)` }} title={`Start ${s.start}`} />
                  </div>
                  <span className="text-right tabular-nums text-zinc-300">{s.now}/5 {s.change !== 0 && <span className={s.change > 0 ? 'text-emerald-400' : 'text-rose-400'}>{s.change > 0 ? '+' : ''}{s.change}</span>}</span>
                </div>
              ))}
              <p className="text-xs text-zinc-500">Bar: level in recent sessions. Grey tick: level in the first sessions. Ratings 1 (needs support) to 5 (excellent).</p>
            </div>
          </section>
        )}

        <section className="break-inside-avoid">
          <Title className="mb-3">Progress over time</Title>
          <TrendChart points={r.trend} />
        </section>

        {r.byCourse.map((g) => (
          <section key={g.id}>
            <Title className="mb-1">Session by session{r.byCourse.length > 1 && `, ${g.name}`}</Title>
            <ol className="divide-y divide-white/[0.08]">{g.rows.map((x) => <SessionEntry key={x.s.id} x={x} planned={g.planned} student={student} photos={photos.filter((p) => p.sessionId === x.s.id)} />)}</ol>
          </section>
        ))}
        {!r.done.length && <p className="text-sm text-zinc-500">No completed sessions yet. The report fills in as trainers log feedback.</p>}
        <p className="border-t border-white/[0.08] pt-4 text-xs text-zinc-500">Unique World Robotics, issued {fmtDate(today())} {today().slice(0, 4)}</p>
      </article>
  )
}
