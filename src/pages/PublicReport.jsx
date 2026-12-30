// What a parent sees from a shared link: the student's report, read-only, no login.
import { useEffect, useState } from 'react'
import { Printer } from 'lucide-react'
import { SUPABASE_URL, fromRow } from '../data/supabase'
import { buildReport, reportCourses } from '../data/report'
import { CoursePicker, ReportView } from './StudentReport'

export default function PublicReport({ token }) {
  const [state, setState] = useState({ loading: true })
  // A link can be about one course (?course=). Without it, the parent sees all courses and can choose one.
  const [asked] = useState(() => new URLSearchParams(window.location.search).get('course') || '')
  const [chosen, setChosen] = useState(asked)
  useEffect(() => {
    fetch(`${SUPABASE_URL}/functions/v1/wh-report?token=${encodeURIComponent(token)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('not found'))))
      .then((d) => {
        const student = fromRow('students', d.student)
        const data = {
          enrolments: d.enrolments.map((x) => fromRow('enrolments', x)),
          sessions: d.sessions.map((x) => fromRow('sessions', x)),
          courses: d.courses.map((x) => fromRow('courses', x)),
          memberName: (id) => d.trainers.find((m) => m.id === id)?.name ?? '',
        }
        const photos = (d.photos ?? []).map((p) => ({ ...p, ...(({ date, topics }) => ({ date, topics }))(data.sessions.find((s) => s.id === p.sessionId) ?? {}) })).sort((a, b) => (a.date || '').localeCompare(b.date || ''))
        setState({ student, data, photos })
      })
      .catch(() => setState({ error: true }))
  }, [token])
  const options = state.data ? reportCourses(state.student.id, state.data) : [], course = options.some(([id]) => id === chosen) ? chosen : ''
  const r = state.data && buildReport(state.student, state.data, course)
  return (
    <main className="min-h-full bg-zinc-950 px-4 py-8">
      <div className="mx-auto max-w-3xl">
        {state.loading && <p className="text-center text-sm text-zinc-500">Loading report…</p>}
        {state.error && <p role="alert" className="text-center text-sm text-zinc-400">This report link isn’t valid any more. Please ask Unique World Robotics for a new one.</p>}
        {r && <>
          <div className="print-hide mb-4 flex flex-wrap justify-end gap-2">{!asked && <CoursePicker options={options} value={course} onChange={setChosen} />}<button className="btn-primary" onClick={() => window.print()}><Printer size={16} /> Print or save as PDF</button></div>
          <ReportView student={state.student} r={r} photos={state.photos.filter((p) => r.all.some((s) => s.id === p.sessionId))} />
        </>}
      </div>
    </main>
  )
}
