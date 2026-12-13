// What a parent sees from a shared link: the student's report, read-only, no login.
import { useEffect, useState } from 'react'
import { Printer } from 'lucide-react'
import { SUPABASE_URL, fromRow } from '../data/supabase'
import { buildReport } from '../data/report'
import { ReportView } from './StudentReport'

export default function PublicReport({ token }) {
  const [state, setState] = useState({ loading: true })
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
        setState({ student, r: buildReport(student, data) })
      })
      .catch(() => setState({ error: true }))
  }, [token])
  return (
    <div className="min-h-full bg-zinc-950 px-4 py-8">
      <div className="mx-auto max-w-3xl">
        {state.loading && <p className="text-center text-sm text-zinc-500">Loading report…</p>}
        {state.error && <p className="text-center text-sm text-zinc-400">This report link isn’t valid any more. Please ask Unique World Robotics for a new one.</p>}
        {state.r && <>
          <div className="print-hide mb-4 flex justify-end"><button className="btn-primary" onClick={() => window.print()}><Printer size={16} /> Print or save as PDF</button></div>
          <ReportView student={state.student} r={state.r} />
        </>}
      </div>
    </div>
  )
}
