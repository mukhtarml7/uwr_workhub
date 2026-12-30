// WorkHub calendar feed. Google Calendar (or Outlook / Apple) subscribes to
//   https://<project>.supabase.co/functions/v1/wh-ical?token=<private token>
// and refreshes it on its own. ?scope=all gives the whole team's calendar instead of one person's.
// Deployed with verify_jwt off: calendar apps can't log in, so the private token is the key.
import { createClient } from 'npm:@supabase/supabase-js@2'

const APP = 'https://uwrworkhub.netlify.app'
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })

const esc = (s: string) => String(s ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
const fold = (line: string) => {
  const out: string[] = []
  while (line.length > 73) { out.push(line.slice(0, 73)); line = ' ' + line.slice(73) }
  out.push(line)
  return out.join('\r\n')
}
const ymd = (d: string) => d.replaceAll('-', '')
const nextDay = (d: string) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + 1); return x.toISOString().slice(0, 10) }
const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')

type Ev = { uid: string; title: string; date: string; time?: string; hours?: number; desc?: string; url?: string; location?: string }

function vevent(e: Ev) {
  const lines = ['BEGIN:VEVENT', `UID:${e.uid}@uwr-workhub`, `DTSTAMP:${stamp}`]
  const m = e.time?.match(/^(\d{1,2})[:.](\d{2})\s*(am|pm)?/i)
  if (m) {
    let h = Number(m[1]) % 24
    if (m[3]?.toLowerCase() === 'pm' && h < 12) h += 12
    if (m[3]?.toLowerCase() === 'am' && h === 12) h = 0
    const start = new Date(`${e.date}T00:00:00Z`)
    start.setUTCHours(h, Number(m[2]))
    const end = new Date(start.getTime() + Math.max(0.5, e.hours || 1) * 3600_000)
    const local = (d: Date) => d.toISOString().slice(0, 16).replace(/[-:]/g, '') + '00'
    lines.push(`DTSTART:${local(start)}`, `DTEND:${local(end)}`) // floating time = the calendar's own time zone
  } else {
    lines.push(`DTSTART;VALUE=DATE:${ymd(e.date)}`, `DTEND;VALUE=DATE:${ymd(nextDay(e.date))}`)
  }
  lines.push(`SUMMARY:${esc(e.title)}`)
  if (e.desc) lines.push(`DESCRIPTION:${esc(e.desc)}`)
  if (e.location) lines.push(`LOCATION:${esc(e.location)}`)
  if (e.url) lines.push(`URL:${e.url}`)
  lines.push('END:VEVENT')
  return lines.map(fold).join('\r\n')
}

Deno.serve(async (req) => {
  const url = new URL(req.url)
  const token = url.searchParams.get('token') ?? ''
  if (!/^[a-f0-9]{36}$/.test(token)) return new Response('Not found', { status: 404 })
  const { data: tok } = await db.from('wh_calendar_tokens').select('member_id').eq('token', token).maybeSingle()
  if (!tok) return new Response('Not found', { status: 404 })
  const me = tok.member_id as string
  const all = url.searchParams.get('scope') === 'all'

  const since = new Date(Date.now() - 90 * 86400_000).toISOString().slice(0, 10)
  const [projects, tasks, trainings, content, members, sessions, students, given, practices, comps] = await Promise.all([
    db.from('wh_projects').select('id,key,name,owner_id,due,status'),
    db.from('wh_tasks').select('id,project_id,number,title,type,status,priority,assignee_id,due,description').gte('due', since),
    db.from('wh_trainings').select('id,title,location,mode,trainer_id,date,time,duration_hrs,participants,status,notes').gte('date', since),
    db.from('wh_content').select('id,title,type,stage,owner_id,reviewer_id,due,link').gte('due', since),
    db.from('wh_members').select('id,name'),
    db.from('wh_sessions').select('id,student_id,trainer_id,co_trainer_ids,date,start_time,end_time,location,status').gte('date', since).neq('status', 'Cancelled'),
    db.from('wh_students').select('id,name'),
    db.from('wh_tasks').select('project_id').or(`assignee_id.eq.${me},reporter_id.eq.${me}`),
    db.from('wh_practices').select('id,competition_id,date,start_time,end_time,trainer_ids,location,status').gte('date', since).neq('status', 'Cancelled'),
    db.from('wh_competitions').select('id,name'),
  ])
  const name = (id: string) => members.data?.find((m) => m.id === id)?.name ?? 'Unassigned'
  const proj = new Map((projects.data ?? []).map((p) => [p.id, p]))
  const mine = (...ids: (string | null)[]) => all || ids.includes(me)

  // What this person may see, as set on the Access page.
  const areas = ['classes', 'workshops', 'content', 'projects', 'competitions']
  const answers = await Promise.all(areas.map((a) => db.rpc('wh_area_for', { p_member: me, p_area: a })))
  const level: Record<string, string> = Object.fromEntries(areas.map((a, i) => [a, answers[i].data ?? 'none']))
  const sees = (area: string) => ['view', 'work', 'manage'].includes(level[area]) // everything, not only their own
  const member = (p?: { id: string; owner_id: string | null }) => !!p && (p.owner_id === me || myProjects.has(p.id))
  const myProjects = new Set((given.data ?? []).map((t) => t.project_id))

  const events: Ev[] = []
  for (const t of tasks.data ?? []) {
    if (!t.due || t.status === 'Done' || !mine(t.assignee_id)) continue
    const p = proj.get(t.project_id)
    if (t.assignee_id !== me && !sees('projects') && !member(p)) continue
    const key = `${p?.key ?? ''}-${t.number}`
    events.push({ uid: `task-${t.id}`, date: t.due, title: `${key} ${t.title}`, url: `${APP}/issues?issue=${t.id}`,
      desc: `${t.type} · ${t.priority} · ${t.status}\nProject: ${p?.name ?? ''}\nAssignee: ${name(t.assignee_id)}\n${APP}/issues?issue=${t.id}` })
  }
  for (const t of trainings.data ?? []) {
    if (t.status === 'Cancelled' || !mine(t.trainer_id) || (!sees('workshops') && t.trainer_id !== me)) continue
    events.push({ uid: `training-${t.id}`, date: t.date, time: t.time, hours: Number(t.duration_hrs), title: `Workshop: ${t.title}`,
      location: t.location, url: `${APP}/workshops?open=${t.id}`,
      desc: `${t.mode} · ${t.participants} participants\nTrainer: ${name(t.trainer_id)}${t.notes ? '\n' + t.notes : ''}` })
  }
  for (const c of content.data ?? []) {
    if (!c.due || c.stage === 'Published' || !mine(c.owner_id, c.reviewer_id) || (!sees('content') && ![c.owner_id, c.reviewer_id].includes(me))) continue
    events.push({ uid: `content-${c.id}`, date: c.due, title: `Content due: ${c.title}`, url: c.link || `${APP}/content`,
      desc: `${c.type} · ${c.stage}\nOwner: ${name(c.owner_id)} · Reviewer: ${name(c.reviewer_id)}` })
  }
  // Student sessions: your own always; everyone's only on the team feed of someone who may see all classes (student data stays private).
  for (const x of sessions.data ?? []) {
    if (!(x.trainer_id === me || x.co_trainer_ids?.includes(me) || (all && sees('classes')))) continue
    const st = students.data?.find((s) => s.id === x.student_id)?.name ?? 'Student'
    const t = String(x.start_time).slice(0, 5)
    const hrs = (Date.parse(`1970-01-01T${x.end_time}Z`) - Date.parse(`1970-01-01T${x.start_time}Z`)) / 3600_000
    events.push({ uid: `session-${x.id}`, date: x.date, time: t, hours: hrs, title: `Session: ${st}${all ? ` (${name(x.trainer_id)})` : ''}`,
      location: x.location, url: `${APP}/students/${x.student_id}`, desc: `${x.status} · Trainer ${name(x.trainer_id)}` })
  }
  // Competition training: one event for each, for every trainer in it.
  for (const x of practices.data ?? []) {
    if (!(x.trainer_ids.includes(me) || (all && (sees('classes') || level.competitions === 'manage')))) continue
    const hrs = (Date.parse(`1970-01-01T${x.end_time}Z`) - Date.parse(`1970-01-01T${x.start_time}Z`)) / 3600_000
    events.push({ uid: `practice-${x.id}`, date: x.date, time: String(x.start_time).slice(0, 5), hours: hrs, title: `Competition training: ${comps.data?.find((c) => c.id === x.competition_id)?.name ?? ''}`,
      location: x.location, url: `${APP}/sessions?practice=${x.id}`, desc: `Trainers: ${x.trainer_ids.map(name).join(', ')}` })
  }
  for (const p of projects.data ?? []) {
    if (!p.due || p.status === 'Completed' || !mine(p.owner_id) || (!sees('projects') && !member(p))) continue
    events.push({ uid: `project-${p.id}`, date: p.due, title: `Project due: ${p.name}`, url: `${APP}/projects/${p.id}`, desc: `Owner: ${name(p.owner_id)}` })
  }

  const body = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Unique World Robotics//WorkHub//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    fold(`X-WR-CALNAME:${all ? 'WorkHub · Team' : 'WorkHub · ' + esc(name(me))}`), 'X-PUBLISHED-TTL:PT1H', 'REFRESH-INTERVAL;VALUE=DURATION:PT1H',
    ...events.map(vevent), 'END:VCALENDAR', '',
  ].join('\r\n')
  return new Response(body, { headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'no-store' } })
})
