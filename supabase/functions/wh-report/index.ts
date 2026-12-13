// Read-only student report for parents: GET ?token=<private link token>.
// Returns only what the report shows (no guardian contacts or internal notes).
import { createClient } from 'npm:@supabase/supabase-js@2'

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
const headers = { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: { ...headers, 'Access-Control-Allow-Headers': 'content-type' } })
  const token = new URL(req.url).searchParams.get('token') ?? ''
  if (!/^[a-f0-9]{36}$/.test(token)) return new Response(JSON.stringify({ error: 'not found' }), { status: 404, headers })
  const { data: link } = await db.from('wh_report_links').select('student_id').eq('token', token).maybeSingle()
  if (!link) return new Response(JSON.stringify({ error: 'not found' }), { status: 404, headers })
  const id = link.student_id
  const [{ data: student }, { data: enrolments }, { data: sessions }] = await Promise.all([
    db.from('wh_students').select('id,name,school,grade,class_name').eq('id', id).single(),
    db.from('wh_enrolments').select('id,student_id,course_id,trainer_id,sessions_planned,start_date,status').eq('student_id', id),
    db.from('wh_sessions').select('id,enrolment_id,student_id,trainer_id,date,start_time,end_time,status,attendance,topics,ratings,feedback,homework').eq('student_id', id).neq('status', 'Cancelled'),
  ])
  const courseIds = [...new Set((enrolments ?? []).map((e) => e.course_id))]
  const trainerIds = [...new Set([...(enrolments ?? []), ...(sessions ?? [])].map((x) => x.trainer_id).filter(Boolean))]
  const [{ data: courses }, { data: trainers }] = await Promise.all([
    db.from('wh_courses').select('id,name,level,skills,sessions_planned').in('id', courseIds.length ? courseIds : ['00000000-0000-0000-0000-000000000000']),
    db.from('wh_members').select('id,name').in('id', trainerIds.length ? trainerIds : ['00000000-0000-0000-0000-000000000000']),
  ])
  return new Response(JSON.stringify({ student, enrolments, sessions, courses, trainers }), { headers })
})
