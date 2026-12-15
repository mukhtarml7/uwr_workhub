// WorkHub alerts: a morning digest by email and WhatsApp, a WhatsApp message when someone is assigned an issue,
// booking alerts by email and WhatsApp to the trainer and the student's parent, and a WhatsApp reminder to trainers 15 minutes before.
// Called by the database (pg_cron for the digest, a trigger for assignments) with the private x-wh-cron secret,
// or by a WorkHub admin from the Integrations page to send themselves a test.
//
// Secrets (Supabase → Edge Functions → Secrets). Anything missing just switches that channel off:
//   RESEND_API_KEY, WH_EMAIL_FROM           email via Resend, e.g. "UWR WorkHub <workhub@uniqueroboticsedu.com>"
//   WA_TOKEN, WA_PHONE_ID, WA_TEMPLATE      WhatsApp Cloud API (Meta). WA_TEMPLATE: approved template with one {{1}} body variable
//   TWILIO_SID, TWILIO_TOKEN, TWILIO_FROM   WhatsApp via Twilio (TWILIO_FROM like whatsapp:+14155238886); optional TWILIO_CONTENT_SID
//   Trainer session templates (Meta, category Utility, language English), names overridable:
//     WA_TPL_SESSION_NEW (default wh_session_new):  Hi {{1}}, a new training session has been booked for you with {{2}} on {{3}} at {{4}} ({{5}}). Details: https://uwrworkhub.netlify.app/sessions
//     WA_TPL_SESSION_REMINDER (default wh_session_reminder):  Reminder {{1}}: your session with {{2}} starts at {{3}} today at {{4}}. Please be ready.
//   Parent booking template (Utility, English), name overridable with WA_TPL_PARENT_BOOKED:
//     wh_parent_session_booked:  Hello {{1}}, {{2}}'s robotics session is booked for {{3}} at {{4}}, {{5}}, with {{6}}. Reply here if you need to change it. Unique World Robotics
import { createClient } from 'npm:@supabase/supabase-js@2'

const APP = 'https://uwrworkhub.netlify.app'
const env = (k: string) => Deno.env.get(k) ?? ''
const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } })
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const channels = () => ({
  email: !!(env('RESEND_API_KEY') && env('WH_EMAIL_FROM')),
  whatsapp: !!((env('WA_TOKEN') && env('WA_PHONE_ID')) || (env('TWILIO_SID') && env('TWILIO_TOKEN') && env('TWILIO_FROM'))),
})

// ---------- senders ----------
async function sendEmail(to: string, subject: string, html: string) {
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env('RESEND_API_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env('WH_EMAIL_FROM'), to: [to], subject, html }),
  })
  if (!r.ok) throw new Error(`Resend: ${r.status} ${await r.text()}`)
}

async function sendWhatsApp(phone: string, text: string) {
  const to = phone.replace(/[^\d]/g, '')
  if (env('WA_TOKEN') && env('WA_PHONE_ID')) {
    const r = await fetch(`https://graph.facebook.com/v21.0/${env('WA_PHONE_ID')}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env('WA_TOKEN')}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp', to, type: 'template',
        template: { name: env('WA_TEMPLATE') || 'workhub_alert', language: { code: env('WA_TEMPLATE_LANG') || 'en' },
          components: [{ type: 'body', parameters: [{ type: 'text', text: text.replace(/\n+/g, ' · ').slice(0, 1000) }] }] },
      }),
    })
    if (!r.ok) throw new Error(`WhatsApp: ${r.status} ${await r.text()}`)
    return
  }
  const form = new URLSearchParams({ From: env('TWILIO_FROM'), To: `whatsapp:+${to}` })
  if (env('TWILIO_CONTENT_SID')) { form.set('ContentSid', env('TWILIO_CONTENT_SID')); form.set('ContentVariables', JSON.stringify({ 1: text.replace(/\n+/g, ' · ').slice(0, 1000) })) }
  else form.set('Body', text)
  const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${env('TWILIO_SID')}/Messages.json`, {
    method: 'POST', headers: { Authorization: `Basic ${btoa(`${env('TWILIO_SID')}:${env('TWILIO_TOKEN')}`)}` }, body: form,
  })
  if (!r.ok) throw new Error(`Twilio: ${r.status} ${await r.text()}`)
}

/** Send an approved Meta template with numbered body variables (Twilio: plain text fallback). */
async function sendTemplate(phone: string, name: string, params: string[], fallback: string) {
  const to = phone.replace(/[^\d]/g, '')
  if (env('WA_TOKEN') && env('WA_PHONE_ID')) {
    const r = await fetch(`https://graph.facebook.com/v21.0/${env('WA_PHONE_ID')}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env('WA_TOKEN')}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp', to, type: 'template',
        template: { name, language: { code: env('WA_TEMPLATE_LANG') || 'en' },
          components: [{ type: 'body', parameters: params.map((t) => ({ type: 'text', text: (t || '-').replace(/\s+/g, ' ').slice(0, 200) })) }] },
      }),
    })
    if (!r.ok) throw new Error(`WhatsApp: ${r.status} ${await r.text()}`)
    return
  }
  await sendWhatsApp(phone, fallback)
}

// ---------- trainer session alerts ----------
const hm = (t: string) => String(t ?? '').slice(0, 5)
type SessionInfo = { first: string; phone: string; student: string; day: string; time: string; place: string }
async function sessionInfo(id: string, needOptIn = true): Promise<SessionInfo | null> {
  const { data: s } = await db.from('wh_sessions').select('id,student_id,trainer_id,date,start_time,location,status').eq('id', id).maybeSingle()
  if (!s?.trainer_id || s.status !== 'Scheduled') return null
  const [{ data: m }, { data: st }] = await Promise.all([
    db.from('wh_members').select('name,phone,notify_whatsapp').eq('id', s.trainer_id).maybeSingle(),
    db.from('wh_students').select('name').eq('id', s.student_id).maybeSingle(),
  ])
  if (!m?.phone || (needOptIn && m.notify_whatsapp === false)) return null
  return { first: m.name.split(' ')[0], phone: m.phone, student: st?.name ?? 'a student', day: nice(s.date), time: hm(s.start_time), place: s.location || 'location to be confirmed' }
}

// ---------- booking alerts (trainer and parent) ----------
// New sessions are marked 'pending' by the database. The every-minute job calls this once they are
// 20 seconds old, so a weekly booking (several sessions saved one after another) becomes one message.
const fullDay = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
const digits = (p: string) => String(p ?? '').replace(/[^\d]/g, '')

function bookingEmail(o: { hello: string; intro: string; rows: [string, string][]; foot: string }) {
  return `<div style="font-family:Segoe UI,Arial,sans-serif;max-width:520px;margin:auto;color:#1c1614">
  <p style="font-size:13px;color:#7a6f69;margin:0 0 4px">Unique World Robotics</p>
  <h2 style="margin:0 0 12px;font-size:20px">${h(o.hello)}</h2>
  <p style="font-size:15px;line-height:1.5;margin:0 0 16px">${h(o.intro)}</p>
  <table style="width:100%;border-collapse:collapse;font-size:14px">${o.rows.map(([k, v]) => `
    <tr><td style="padding:8px 0;border-bottom:1px solid #eee6e1;color:#7a6f69;width:120px">${h(k)}</td><td style="padding:8px 0;border-bottom:1px solid #eee6e1">${h(v)}</td></tr>`).join('')}
  </table>
  <p style="font-size:13px;color:#7a6f69;margin:20px 0 0">${o.foot}</p></div>`
}

async function bookingAlerts() {
  const ch = channels()
  const { data: setting } = await db.from('wh_settings').select('value').eq('key', 'booking_alert_to').maybeSingle()
  const to = setting?.value || 'both'
  const cutoff = new Date(Date.now() - 20_000).toISOString()
  const { data: waiting } = await db.from('wh_sessions').select('id').eq('booking_alert', 'pending').lt('created_at', cutoff).limit(200)
  if (!waiting?.length) return { groups: 0 }
  // Claim them so two runs never send twice.
  const { data: claimed } = await db.from('wh_sessions').update({ booking_alert: 'sending', booking_alert_at: new Date().toISOString() })
    .in('id', waiting.map((w) => w.id)).eq('booking_alert', 'pending')
    .select('id,enrolment_id,student_id,trainer_id,date,start_time,end_time,location,status,booking_notify')
  const rows = claimed ?? []
  const groups = new Map<string, typeof rows>()
  for (const r of rows) {
    const k = `${r.enrolment_id}|${r.trainer_id}|${String(r.start_time).slice(0, 5)}|${r.booking_notify}`
    groups.set(k, [...(groups.get(k) ?? []), r])
  }
  const today = dubaiToday()
  const out = { groups: 0, email: 0, whatsapp: 0, errors: [] as string[] }
  for (const list of groups.values()) {
    list.sort((a, b) => (a.date + a.start_time).localeCompare(b.date + b.start_time))
    const s = list[0]
    const done: Record<string, string[]> = { Trainer: [], Parent: [] }
    const gaps: string[] = []
    const note = async (text: string) => { await db.from('wh_sessions').update({ booking_alert: text, booking_alert_at: new Date().toISOString() }).in('id', list.map((x) => x.id)) }
    if (s.status !== 'Scheduled' || s.date < today) { await note('Not sent: not an upcoming session'); continue }
    out.groups++
    const [{ data: m }, { data: st }, { data: en }] = await Promise.all([
      db.from('wh_members').select('name,email,phone,notify_email,notify_whatsapp').eq('id', s.trainer_id).maybeSingle(),
      db.from('wh_students').select('name,guardian_name,guardian_phone,guardian_email,notify_guardian').eq('id', s.student_id).maybeSingle(),
      db.from('wh_enrolments').select('course_id').eq('id', s.enrolment_id).maybeSingle(),
    ])
    const { data: course } = en?.course_id ? await db.from('wh_courses').select('name').eq('id', en.course_id).maybeSingle() : { data: null }
    const student = st?.name ?? 'the student'
    const trainer = m?.name ?? 'your trainer'
    const time = `${hm(s.start_time)} to ${hm(s.end_time)}`
    const place = s.location || 'to be confirmed'
    const when = list.length > 1 ? `${fullDay(s.date)}, then weekly (${list.length} sessions)` : fullDay(s.date)
    const short = list.length > 1 ? `${nice(s.date)} (weekly, ${list.length} sessions)` : nice(s.date)
    const rows: [string, string][] = [['Student', student], ['Course', course?.name ?? 'Training session'], ['Date', when], ['Time', time], ['Place', place], ['Trainer', trainer]]
    // Who to tell: the choice made when booking, within the workspace setting.
    const pick = s.booking_notify || 'both'
    const toTrainer = to !== 'parent' && (pick === 'both' || pick === 'trainer')
    const toParent = to !== 'trainer' && (pick === 'both' || pick === 'parent')
    const tell = async (who: string, how: string, fn: () => Promise<void>) => {
      try { await fn(); done[who].push(how); if (how === 'email') out.email++; else out.whatsapp++ } catch (e) { out.errors.push(String(e)); done[who].push(`${how} failed`) }
    }

    if (toTrainer && m) {
      const first = m.name.split(' ')[0]
      if (ch.email && m.email && m.notify_email !== false) await tell('Trainer', 'email', () => sendEmail(m.email, `New session: ${student}, ${nice(s.date)} at ${hm(s.start_time)}${list.length > 1 ? ` (weekly, ${list.length} sessions)` : ''}`,
        bookingEmail({ hello: `Hi ${first},`, intro: `A session has been booked for you.`, rows, foot: `See it in <a href="${APP}/sessions" style="color:#bb3d31">WorkHub</a>.` })))
      if (ch.whatsapp && m.phone && m.notify_whatsapp !== false) await tell('Trainer', 'WhatsApp', () => sendTemplate(m.phone, env('WA_TPL_SESSION_NEW') || 'wh_session_new', [first, student, short, hm(s.start_time), place],
        `Hi ${first}, a new training session has been booked for you with ${student} on ${short} at ${hm(s.start_time)} (${place}). Details: ${APP}/sessions`))
    }
    if (toParent && st?.notify_guardian === false) gaps.push('Parent: turned off for this student')
    else if (toParent && st && !st.guardian_email && digits(st.guardian_phone).length < 8) gaps.push('Parent: no email or phone on file')
    if (toParent && st && st.notify_guardian !== false) {
      const parent = (st.guardian_name || '').split(' ')[0] || 'there'
      const childFirst = student.split(' ')[0]
      if (ch.email && st.guardian_email) await tell('Parent', 'email', () => sendEmail(st.guardian_email, `${childFirst}'s session is booked: ${nice(s.date)} at ${hm(s.start_time)}${list.length > 1 ? ` (weekly, ${list.length} sessions)` : ''}`,
        bookingEmail({ hello: `Hello ${parent},`, intro: `${childFirst}'s session with Unique World Robotics is booked. Here are the details.`, rows, foot: 'Need to change it? Just reply to this email or message us on WhatsApp.' })))
      if (ch.whatsapp && digits(st.guardian_phone).length >= 8) await tell('Parent', 'WhatsApp', () => sendTemplate(st.guardian_phone, env('WA_TPL_PARENT_BOOKED') || 'wh_parent_session_booked',
        [parent, childFirst, short, hm(s.start_time), place, trainer.split(' ')[0]],
        `Hello ${parent}, ${childFirst}'s robotics session is booked for ${short} at ${hm(s.start_time)}, ${place}, with ${trainer.split(' ')[0]}. Reply here if you need to change it. Unique World Robotics`))
    }
    const missing = !ch.email && !ch.whatsapp ? 'Not sent: email and WhatsApp are not set up yet' : ''
    const told = Object.entries(done).filter(([, v]) => v.length).map(([k, v]) => `${k}: ${v.join(' and ')}`)
    await note(missing || [...told, ...gaps].join('. ') || 'Not sent: no email or phone on file')
  }
  return out
}

async function sessionReminders() {
  if (!channels().whatsapp) return { whatsapp: 0, reason: 'WhatsApp not set up' }
  const now = Date.now()
  const today = dubaiToday()
  const { data } = await db.from('wh_sessions').select('id,date,start_time').eq('status', 'Scheduled').is('reminder_sent_at', null)
    .not('trainer_id', 'is', null).in('date', [today, addDays(today, 1)])
  const due = (data ?? []).filter((s) => {
    const start = Date.parse(`${s.date}T${hm(s.start_time)}:00+04:00`)
    return start >= now - 60_000 && start <= now + 15.5 * 60_000
  })
  const out = { whatsapp: 0, errors: [] as string[] }
  for (const s of due) {
    // Claim it first so two runs never send the same reminder twice.
    const { data: claimed } = await db.from('wh_sessions').update({ reminder_sent_at: new Date().toISOString() }).eq('id', s.id).is('reminder_sent_at', null).select('id')
    if (!claimed?.length) continue
    try {
      const i = await sessionInfo(s.id)
      if (!i) continue
      await sendTemplate(i.phone, env('WA_TPL_SESSION_REMINDER') || 'wh_session_reminder', [i.first, i.student, i.time, i.place],
        `Reminder ${i.first}: your session with ${i.student} starts at ${i.time} today at ${i.place}. Please be ready.`)
      out.whatsapp++
    } catch (e) { out.errors.push(String(e)); console.error('reminder', s.id, e) }
  }
  return out
}

// ---------- digest ----------
const iso = (d: Date) => d.toISOString().slice(0, 10)
const dubaiToday = () => iso(new Date(Date.now() + 4 * 3600_000))
const addDays = (d: string, n: number) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return iso(x) }
const nice = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
const h = (s: string) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))

type Line = { key: string; title: string; when: string; url: string }

async function loadAll() {
  const [members, projects, tasks, trainings, content, sessions, students] = await Promise.all([
    db.from('wh_members').select('id,name,email,phone,notify_email,notify_whatsapp'),
    db.from('wh_projects').select('id,key,name'),
    db.from('wh_tasks').select('id,project_id,number,title,status,assignee_id,due').neq('status', 'Done').not('due', 'is', null),
    db.from('wh_trainings').select('id,title,trainer_id,date,time,location,status').neq('status', 'Cancelled'),
    db.from('wh_content').select('id,title,owner_id,due,stage').neq('stage', 'Published').not('due', 'is', null),
    db.from('wh_sessions').select('id,student_id,trainer_id,date,start_time,location,status').eq('status', 'Scheduled'),
    db.from('wh_students').select('id,name'),
  ])
  return { members: members.data ?? [], projects: projects.data ?? [], tasks: tasks.data ?? [], trainings: trainings.data ?? [], content: content.data ?? [], sessions: sessions.data ?? [], students: students.data ?? [] }
}

function digestFor(m: { id: string; name: string }, d: Awaited<ReturnType<typeof loadAll>>) {
  const today = dubaiToday(), week = addDays(today, 7)
  const key = (t: { project_id: string; number: number }) => `${d.projects.find((p) => p.id === t.project_id)?.key ?? ''}-${t.number}`
  const mine = d.tasks.filter((t) => t.assignee_id === m.id)
  const line = (t: typeof mine[number]): Line => ({ key: key(t), title: t.title, when: nice(t.due), url: `${APP}/issues?issue=${t.id}` })
  const overdue = mine.filter((t) => t.due < today).map(line)
  const dueToday = mine.filter((t) => t.due === today).map(line)
  const soon = mine.filter((t) => t.due > today && t.due <= week).sort((a, b) => a.due.localeCompare(b.due)).map(line)
  const sessions = d.trainings.filter((t) => t.trainer_id === m.id && t.date >= today && t.date <= week).sort((a, b) => a.date.localeCompare(b.date))
    .map((t) => ({ key: 'Training', title: t.title + (t.location ? ` · ${t.location}` : ''), when: `${nice(t.date)}${t.time ? ' ' + t.time : ''}`, url: `${APP}/training` }))
  const content = d.content.filter((c) => c.owner_id === m.id && c.due <= week).sort((a, b) => a.due.localeCompare(b.due))
    .map((c) => ({ key: 'Content', title: `${c.title} (${c.stage})`, when: nice(c.due), url: `${APP}/content` }))
  const student = (id: string) => d.students.find((s) => s.id === id)?.name ?? 'Student'
  const mySessions = d.sessions.filter((x) => x.trainer_id === m.id).sort((a, b) => (a.date + a.start_time).localeCompare(b.date + b.start_time))
  const feedbackDue = mySessions.filter((x) => x.date < today)
    .map((x) => ({ key: 'Feedback', title: `${student(x.student_id)} (session ${nice(x.date)})`, when: 'Log it now', url: `${APP}/students/${x.student_id}` }))
  const lessons = mySessions.filter((x) => x.date >= today && x.date <= addDays(today, 2))
    .map((x) => ({ key: 'Session', title: student(x.student_id) + (x.location ? ` · ${x.location}` : ''), when: `${nice(x.date)} ${String(x.start_time).slice(0, 5)}`, url: `${APP}/sessions` }))
  const sections: [string, Line[], string][] = [['Feedback to log', feedbackDue, '#d97706'], ['Student sessions, next 3 days', lessons, '#4f63e6'], ['Overdue', overdue, '#e11d48'], ['Due today', dueToday, '#d97706'], ['Next 7 days', soon, '#2563eb'], ['Training sessions', sessions, '#7c3aed'], ['Content due', content, '#0d9488']]
  const total = sections.reduce((n, s) => n + s[1].length, 0)
  if (!total) return null

  const first = m.name.split(' ')[0]
  const html = `<div style="font-family:Inter,Segoe UI,Arial,sans-serif;max-width:560px;margin:auto;color:#0f172a">
  <p style="font-size:13px;color:#64748b;margin:0 0 4px">UWR WorkHub · ${nice(today)}</p>
  <h2 style="margin:0 0 16px;font-size:20px">Good morning, ${h(first)}</h2>
  ${sections.filter((s) => s[1].length).map(([title, items, color]) => `
  <h3 style="font-size:13px;text-transform:uppercase;letter-spacing:.04em;color:${color};margin:20px 0 6px">${title} (${items.length})</h3>
  <table style="width:100%;border-collapse:collapse;font-size:14px">${items.slice(0, 15).map((i) => `
    <tr><td style="padding:7px 0;border-bottom:1px solid #eef0f3"><a href="${i.url}" style="color:#0f172a;text-decoration:none"><span style="color:#64748b;font-family:monospace;font-size:12px">${h(i.key)}</span>&nbsp; ${h(i.title)}</a></td>
    <td style="padding:7px 0;border-bottom:1px solid #eef0f3;text-align:right;color:#64748b;white-space:nowrap;font-size:13px">${h(i.when)}</td></tr>`).join('')}
  </table>`).join('')}
  <p style="margin:24px 0"><a href="${APP}" style="background:#4f63e6;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;font-size:14px">Open WorkHub</a></p>
  <p style="font-size:12px;color:#94a3b8">You get this because email digests are on for you in WorkHub → Team.</p></div>`
  const text = `WorkHub · ${first}: ${[overdue.length && `${overdue.length} overdue`, dueToday.length && `${dueToday.length} due today`, soon.length && `${soon.length} due this week`, sessions.length && `${sessions.length} training sessions`, lessons.length && `${lessons.length} student sessions soon`, feedbackDue.length && `${feedbackDue.length} session feedback to log`].filter(Boolean).join(', ')}. ${APP}`
  const subject = feedbackDue.length ? `${feedbackDue.length} session feedback to log · WorkHub` : overdue.length ? `${overdue.length} overdue, ${dueToday.length} due today · WorkHub` : `Your week in WorkHub: ${total} item${total === 1 ? '' : 's'}`
  return { html, text, subject }
}

async function digest(onlyMember?: string) {
  const d = await loadAll()
  const ch = channels()
  const sent = { email: 0, whatsapp: 0, skipped: 0, errors: [] as string[] }
  for (const m of d.members) {
    if (onlyMember && m.id !== onlyMember) continue
    const msg = digestFor(m, d)
    if (!msg) { sent.skipped++; continue }
    try { if (ch.email && m.email && (m.notify_email || onlyMember)) { await sendEmail(m.email, msg.subject, msg.html); sent.email++ } } catch (e) { sent.errors.push(String(e)) }
    try { if (ch.whatsapp && m.phone && (m.notify_whatsapp || onlyMember)) { await sendWhatsApp(m.phone, msg.text); sent.whatsapp++ } } catch (e) { sent.errors.push(String(e)) }
  }
  return sent
}

async function assigned(taskId: string) {
  if (!channels().whatsapp) return { whatsapp: 0 }
  const { data: t } = await db.from('wh_tasks').select('id,title,number,due,priority,assignee_id,project_id').eq('id', taskId).maybeSingle()
  if (!t?.assignee_id) return { whatsapp: 0 }
  const [{ data: m }, { data: p }] = await Promise.all([
    db.from('wh_members').select('name,phone,notify_whatsapp').eq('id', t.assignee_id).maybeSingle(),
    db.from('wh_projects').select('key,name').eq('id', t.project_id).maybeSingle(),
  ])
  if (!m?.phone || !m.notify_whatsapp) return { whatsapp: 0 }
  await sendWhatsApp(m.phone, `New in WorkHub for ${m.name.split(' ')[0]}: ${p?.key}-${t.number} ${t.title} (${t.priority}${t.due ? `, due ${nice(t.due)}` : ''}). ${APP}/issues?issue=${t.id}`)
  return { whatsapp: 1 }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return reply(405, { error: 'POST only' })
  let body: { job?: string; task_id?: string; session_id?: string } = {}
  try { body = await req.json() } catch { /* empty */ }

  // 1. The database itself (cron digest, assignment trigger) proves itself with the stored secret.
  const secret = req.headers.get('x-wh-cron') ?? ''
  if (secret) {
    const { data } = await db.from('wh_settings').select('value').eq('key', 'cron_secret').maybeSingle()
    if (!data || data.value !== secret) return reply(401, { error: 'bad secret' })
    try {
      if (body.job === 'digest') {
        // The morning digest stays off until wh_settings.digest_enabled = 'true' (Mukhtar: not needed for now).
        const { data: on } = await db.from('wh_settings').select('value').eq('key', 'digest_enabled').maybeSingle()
        if (on?.value !== 'true') return reply(200, { skipped: 'digest switched off' })
        return reply(200, await digest())
      }
      if (body.job === 'assigned' && body.task_id) return reply(200, await assigned(body.task_id))
      if (body.job === 'booking_alerts' || body.job === 'session_new') return reply(200, await bookingAlerts())
      if (body.job === 'session_reminders') return reply(200, await sessionReminders())
    } catch (e) { return reply(500, { error: String(e) }) }
    return reply(400, { error: 'unknown job' })
  }

  // 2. A logged-in WorkHub admin: see which channels are set up, or send themselves a test digest.
  const user = createClient(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY'), {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } }, auth: { persistSession: false },
  })
  const { data: me } = await user.rpc('wh_me')
  if (!me?.id) return reply(403, { error: 'Only WorkHub members.' })
  if (body.job === 'status') return reply(200, channels())
  if (body.job === 'test_whatsapp') {
    if (me.access !== 'admin') return reply(403, { error: 'Only admins can send a test.' })
    if (!channels().whatsapp) return reply(400, { error: 'WhatsApp keys are not set yet.' })
    const { data: m } = await db.from('wh_members').select('name,phone').eq('id', me.id).maybeSingle()
    if (!m?.phone) return reply(400, { error: 'Add your phone number under Team first.' })
    const first = m.name.split(' ')[0]
    try {
      await sendTemplate(m.phone, env('WA_TPL_SESSION_REMINDER') || 'wh_session_reminder', [first, 'Test Student', '10:00', 'UWR Centre'],
        `Reminder ${first}: your session with Test Student starts at 10:00 today at UWR Centre. Please be ready.`)
      return reply(200, { ok: true })
    } catch (e) { return reply(500, { error: String(e) }) }
  }
  if (body.job === 'test') {
    if (me.access !== 'admin') return reply(403, { error: 'Only admins can send a test.' })
    try { return reply(200, { ...(await digest(me.id)), channels: channels() }) } catch (e) { return reply(500, { error: String(e) }) }
  }
  return reply(400, { error: 'unknown job' })
})
