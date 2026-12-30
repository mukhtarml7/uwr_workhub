// WorkHub ⇄ Google Calendar and Drive, per person.
// Each member connects their own Google account once (Integrations page). Their refresh token is stored in
// wh_google_tokens (RLS on, no policies: only this function can read it).
//
// Called two ways:
//   1. By the database triggers with the private x-wh-cron secret:
//        session_upsert  {session_id, member_id} create / move / cancel the session's event and invite the trainer
//        session_delete  {owner_id, event_id}    remove an event (Google tells the trainer)
//        student_folder  {student_id, member_id} create the student's Drive folder
//        share_folder    {enrolment_id}          share the student's folder with the enrolment's trainer
//   2. By a logged-in member (JWT):
//        store {refresh_token}, status, disconnect, sync (ops/admin: backfill folders and upcoming sessions)
//
// Secrets: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET (the OAuth client behind Supabase Google login).
import { createClient } from 'npm:@supabase/supabase-js@2'

const env = (k: string) => Deno.env.get(k) ?? ''
const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } })
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
const TZ = 'Asia/Dubai'
const APP = 'https://uwrworkhub.netlify.app'
const ROOT_NAME = 'UWR WorkHub – Students'
const configured = () => !!(env('GOOGLE_CLIENT_ID') && env('GOOGLE_CLIENT_SECRET'))

// ---------- tokens ----------
const cache = new Map<string, string>()
async function accessToken(memberId: string | null | undefined): Promise<string | null> {
  if (!memberId || !configured()) return null
  if (cache.has(memberId)) return cache.get(memberId)!
  const { data: row } = await db.from('wh_google_tokens').select('refresh_token').eq('member_id', memberId).maybeSingle()
  if (!row) return null
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: env('GOOGLE_CLIENT_ID'), client_secret: env('GOOGLE_CLIENT_SECRET'), refresh_token: row.refresh_token, grant_type: 'refresh_token' }),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok || !j.access_token) {
    // Revoked or expired for good: forget it so the UI asks them to reconnect.
    if (j.error === 'invalid_grant') await db.from('wh_google_tokens').delete().eq('member_id', memberId)
    console.error('token refresh failed', memberId, r.status, j.error)
    return null
  }
  cache.set(memberId, j.access_token)
  return j.access_token
}

async function g(token: string, method: string, url: string, body?: unknown) {
  const r = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (r.status === 204) return {}
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw Object.assign(new Error(`Google ${method} ${url.split('?')[0]}: ${r.status} ${j?.error?.message ?? ''}`), { status: r.status })
  return j
}

// ---------- calendar ----------
const CAL = 'https://www.googleapis.com/calendar/v3/calendars/primary/events'

// Who holds a session's event: whoever already holds it, else the person who booked it, else the trainer,
// else the first connected ops/admin. The trainer is invited as a guest, so Google emails them the
// assignment, any change or cancellation, and their phone reminds them before it starts.
async function eventOwner(s: Record<string, string>, preferred?: string | null) {
  for (const id of [s.google_owner_id, preferred, s.trainer_id]) if (id && await accessToken(id)) return id
  const { data: rows } = await db.from('wh_google_tokens').select('member_id, wh_members!inner(access)').in('wh_members.access', ['admin', 'ops']).order('connected_at')
  for (const r of rows ?? []) if (await accessToken(r.member_id)) return r.member_id as string
  return null
}

async function emailOf(memberId: string | null) {
  if (!memberId) return ''
  const { data: t } = await db.from('wh_google_tokens').select('google_email').eq('member_id', memberId).maybeSingle()
  if (t?.google_email) return t.google_email as string
  const { data: m } = await db.from('wh_members').select('email').eq('id', memberId).maybeSingle()
  return (m?.email as string) ?? ''
}

async function sessionUpsert(sessionId: string, preferred?: string | null) {
  const { data: s } = await db.from('wh_sessions').select('*').eq('id', sessionId).maybeSingle()
  if (!s) return { skipped: 'no session' }
  // A batch has one row for each student but is one class: only one of them carries the event, so the trainer gets one invitation.
  let batch: { name: string } | null = null
  let others: { id: string; google_event_id: string }[] = []
  if (s.batch_id) {
    const [{ data: b }, { data: rows }] = await Promise.all([
      db.from('wh_batches').select('name').eq('id', s.batch_id).maybeSingle(),
      db.from('wh_sessions').select('id,google_event_id').eq('batch_id', s.batch_id).eq('date', s.date).eq('start_time', s.start_time).neq('status', 'Cancelled').neq('id', s.id).order('id'),
    ])
    batch = b
    others = rows ?? []
    if (s.status !== 'Cancelled' && !s.google_event_id && (others.some((o) => o.google_event_id) || others.some((o) => o.id < s.id))) return { skipped: 'the batch has one event' }
  }
  const owner = await eventOwner(s, preferred)
  if (!owner) return { skipped: 'nobody connected' }
  const token = (await accessToken(owner))!
  const sameOwner = s.google_owner_id === owner && !!s.google_event_id
  if (s.status === 'Cancelled') {
    if (sameOwner) {
      try { await g(token, 'DELETE', `${CAL}/${s.google_event_id}?sendUpdates=all`) } catch (e) { if (![404, 410].includes((e as { status?: number }).status ?? 0)) throw e }
    }
    await db.from('wh_sessions').update({ google_event_id: '', google_owner_id: null }).eq('id', s.id)
    // This student left, the class goes on: the next one carries the event.
    if (sameOwner && others.length && !others.some((o) => o.google_event_id)) await sessionUpsert(others[0].id, preferred)
    return { cancelled: true }
  }
  const [{ data: st }, { data: en }] = await Promise.all([
    db.from('wh_students').select('name,school,class_name,drive_folder_url').eq('id', s.student_id).maybeSingle(),
    db.from('wh_enrolments').select('course_id').eq('id', s.enrolment_id).maybeSingle(),
  ])
  const { data: course } = en ? await db.from('wh_courses').select('name').eq('id', en.course_id).maybeSingle() : { data: null }
  // Everybody who gives the class is a guest, except the one whose calendar holds it.
  const guests = (await Promise.all([...new Set([s.trainer_id, ...(s.co_trainer_ids ?? [])])].filter((id) => id && id !== owner).map((id) => emailOf(id as string)))).filter(Boolean)
  const hm = (t: string) => String(t).slice(0, 5)
  const event = {
    summary: `${batch?.name ?? st?.name ?? 'Student'} · ${course?.name ?? 'Session'}${s.status === 'Completed' ? ' ✓' : ''}`,
    location: s.location || undefined,
    description: [
      batch ? 'A batch. The list of students is in WorkHub.' : st?.school ? `School: ${st.school}${st.class_name ? ` (${st.class_name})` : ''}` : '',
      `Status: ${s.status}`,
      batch ? `Batch: ${APP}/sessions?batch=${s.batch_id}` : `Student page: ${APP}/students/${s.student_id}`,
      !batch && st?.drive_folder_url ? `Drive folder: ${st.drive_folder_url}` : '',
      'After the session, log attendance and feedback in WorkHub.',
      'Managed by UWR WorkHub. Change it in WorkHub, not here.',
    ].filter(Boolean).join('\n'),
    start: { dateTime: `${s.date}T${hm(s.start_time)}:00`, timeZone: TZ },
    end: { dateTime: `${s.date}T${hm(s.end_time)}:00`, timeZone: TZ },
    attendees: guests.map((email) => ({ email })),
    guestsCanModify: false, guestsCanInviteOthers: false,
    extendedProperties: { private: { wh_session: s.id } },
    reminders: { useDefault: false, overrides: [{ method: 'email', minutes: 24 * 60 }, { method: 'popup', minutes: 60 }] },
  }
  if (sameOwner) {
    try {
      // Only email the trainer when something they care about changed (time, place, who).
      const cur = await g(token, 'GET', `${CAL}/${s.google_event_id}`)
      const curGuest = (cur.attendees ?? []).map((x: { email: string }) => x.email.toLowerCase()).sort().join(',')
      const at = (x: { dateTime?: string } | undefined) => String(x?.dateTime ?? '').slice(0, 16)
      const changed = at(cur.start) !== event.start.dateTime.slice(0, 16) || at(cur.end) !== event.end.dateTime.slice(0, 16)
        || (cur.location ?? '') !== (s.location ?? '') || curGuest !== guests.map((x) => x.toLowerCase()).sort().join(',')
      await g(token, 'PATCH', `${CAL}/${s.google_event_id}?sendUpdates=${changed ? 'all' : 'none'}`, event)
      return { updated: s.google_event_id, notified: changed }
    } catch (e) {
      if (![404, 410].includes((e as { status?: number }).status ?? 0)) throw e
    }
  }
  const created = await g(token, 'POST', `${CAL}?sendUpdates=all`, event)
  await db.from('wh_sessions').update({ google_event_id: created.id, google_owner_id: owner }).eq('id', s.id)
  return { created: created.id, invited: guests.length }
}

async function sessionDelete(ownerId: string, eventId: string, sessionId?: string) {
  const token = await accessToken(ownerId)
  if (token && eventId) {
    try { await g(token, 'DELETE', `${CAL}/${eventId}?sendUpdates=all`) } catch (e) { if (![404, 410].includes((e as { status?: number }).status ?? 0)) throw e }
  }
  if (sessionId) await db.from('wh_sessions').update({ google_event_id: '', google_owner_id: null }).eq('id', sessionId).eq('google_event_id', eventId)
  return { deleted: eventId }
}

// ---------- drive ----------
const DRIVE = 'https://www.googleapis.com/drive/v3/files'

async function rootFolder(memberId: string, token: string) {
  const { data: row } = await db.from('wh_google_tokens').select('root_folder_id').eq('member_id', memberId).maybeSingle()
  if (row?.root_folder_id) {
    try {
      const f = await g(token, 'GET', `${DRIVE}/${row.root_folder_id}?fields=id,trashed`)
      if (!f.trashed) return row.root_folder_id
    } catch { /* gone, make a new one */ }
  }
  const f = await g(token, 'POST', `${DRIVE}?fields=id`, { name: ROOT_NAME, mimeType: 'application/vnd.google-apps.folder' })
  await db.from('wh_google_tokens').update({ root_folder_id: f.id }).eq('member_id', memberId)
  return f.id as string
}

// Whose Drive holds the folder: the person who added the student if connected, else the first connected ops/admin.
async function folderOwner(preferred?: string | null) {
  if (preferred && await accessToken(preferred)) return preferred
  const { data: rows } = await db.from('wh_google_tokens').select('member_id, wh_members!inner(access)').in('wh_members.access', ['admin', 'ops']).order('connected_at')
  for (const r of rows ?? []) if (await accessToken(r.member_id)) return r.member_id as string
  return null
}

async function studentFolder(studentId: string, memberId?: string | null) {
  const { data: st } = await db.from('wh_students').select('id,name,school,drive_folder_id').eq('id', studentId).maybeSingle()
  if (!st) return { skipped: 'no student' }
  if (st.drive_folder_id) return { exists: st.drive_folder_id }
  const owner = await folderOwner(memberId)
  if (!owner) return { skipped: 'nobody connected' }
  const token = (await accessToken(owner))!
  const parent = await rootFolder(owner, token)
  const f = await g(token, 'POST', `${DRIVE}?fields=id,webViewLink`, {
    name: `${st.name}${st.school ? ` – ${st.school}` : ''}`,
    mimeType: 'application/vnd.google-apps.folder',
    parents: [parent],
    description: `UWR WorkHub student folder. ${APP}/students/${st.id}`,
  })
  await db.from('wh_students').update({ drive_folder_id: f.id, drive_folder_url: f.webViewLink ?? `https://drive.google.com/drive/folders/${f.id}`, drive_owner_id: owner }).eq('id', st.id)
  // Share with trainers already on this student.
  const { data: ens } = await db.from('wh_enrolments').select('trainer_id').eq('student_id', st.id).not('trainer_id', 'is', null)
  for (const tId of new Set((ens ?? []).map((e) => e.trainer_id))) await shareWith(token, f.id, tId as string, owner)
  return { created: f.id }
}

async function shareWith(token: string, folderId: string, memberId: string, ownerId: string) {
  if (memberId === ownerId) return
  const { data: m } = await db.from('wh_members').select('email').eq('id', memberId).maybeSingle()
  const { data: t } = await db.from('wh_google_tokens').select('google_email').eq('member_id', memberId).maybeSingle()
  const email = t?.google_email || m?.email
  if (!email) return
  await g(token, 'POST', `${DRIVE}/${folderId}/permissions?sendNotificationEmail=false`, { role: 'writer', type: 'user', emailAddress: email })
}

async function shareFolder(enrolmentId: string) {
  const { data: en } = await db.from('wh_enrolments').select('student_id,trainer_id').eq('id', enrolmentId).maybeSingle()
  if (!en?.trainer_id) return { skipped: 'no trainer' }
  const { data: st } = await db.from('wh_students').select('drive_folder_id,drive_owner_id').eq('id', en.student_id).maybeSingle()
  if (!st?.drive_folder_id) return await studentFolder(en.student_id, null) // creating it also shares it
  const token = await accessToken(st.drive_owner_id)
  if (!token) return { skipped: 'folder owner not connected' }
  await shareWith(token, st.drive_folder_id, en.trainer_id, st.drive_owner_id!)
  return { shared: true }
}

// ---------- backfill ----------
async function sync(memberId: string, everyone: boolean) {
  const out = { folders: 0, events: 0, errors: 0 }
  const today = new Date().toISOString().slice(0, 10)
  let sq = db.from('wh_sessions').select('id,google_event_id').gte('date', today).neq('status', 'Cancelled').eq('google_event_id', '')
  if (!everyone) sq = sq.eq('trainer_id', memberId)
  const { data: sessions } = await sq.limit(300)
  for (const s of sessions ?? []) {
    try { const r = await sessionUpsert(s.id, memberId); if ('created' in r) out.events++ } catch (e) { out.errors++; console.error(e) }
  }
  if (everyone) {
    const { data: students } = await db.from('wh_students').select('id').eq('drive_folder_id', '').eq('status', 'Active').limit(200)
    for (const st of students ?? []) {
      try { const r = await studentFolder(st.id, memberId); if ('created' in r) out.folders++ } catch (e) { out.errors++; console.error(e) }
    }
  }
  return out
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return reply(405, { error: 'POST only' })
  let body: Record<string, string> = {}
  try { body = await req.json() } catch { /* empty */ }

  // 1. Database triggers.
  const secret = req.headers.get('x-wh-cron') ?? ''
  if (secret) {
    const { data } = await db.from('wh_settings').select('value').eq('key', 'cron_secret').maybeSingle()
    if (!data || data.value !== secret) return reply(401, { error: 'bad secret' })
    try {
      switch (body.job) {
        case 'session_upsert': return reply(200, await sessionUpsert(body.session_id, body.member_id))
        case 'session_delete': return reply(200, await sessionDelete(body.owner_id || body.trainer_id, body.event_id, body.session_id))
        case 'student_folder': return reply(200, await studentFolder(body.student_id, body.member_id))
        case 'share_folder': return reply(200, await shareFolder(body.enrolment_id))
        case 'check_client': {
          // Health check: a dummy refresh token gives invalid_grant when the client id/secret are right, invalid_client when not.
          const r = await fetch('https://oauth2.googleapis.com/token', {
            method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({ client_id: env('GOOGLE_CLIENT_ID'), client_secret: env('GOOGLE_CLIENT_SECRET'), refresh_token: 'x', grant_type: 'refresh_token' }),
          })
          const j = await r.json().catch(() => ({}))
          return reply(200, { configured: configured(), id_suffix: env('GOOGLE_CLIENT_ID').slice(-27), id_len: env('GOOGLE_CLIENT_ID').length, secret_len: env('GOOGLE_CLIENT_SECRET').length, google: j.error ?? 'ok' })
        }
      }
    } catch (e) { console.error(e); return reply(500, { error: String(e) }) }
    return reply(400, { error: 'unknown job' })
  }

  // 2. A logged-in member.
  const user = createClient(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY'), {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } }, auth: { persistSession: false },
  })
  const { data: me } = await user.rpc('wh_me')
  if (!me?.id) return reply(403, { error: 'Only WorkHub members.' })
  try {
    switch (body.job) {
      case 'status': {
        const { data: t } = await db.from('wh_google_tokens').select('google_email,connected_at').eq('member_id', me.id).maybeSingle()
        return reply(200, { configured: configured(), has_id: !!env('GOOGLE_CLIENT_ID'), has_secret: !!env('GOOGLE_CLIENT_SECRET'), connected: !!t, google_email: t?.google_email ?? '', connected_at: t?.connected_at ?? null })
      }
      case 'store': {
        if (!configured()) return reply(503, { error: 'Google is not set up on the server yet.' })
        const rt = String(body.refresh_token ?? '')
        if (rt.length < 20) { console.error('store: no refresh token'); return reply(400, { error: 'No refresh token. Connect again.' }) }
        // Check the token works and find which Google account it belongs to.
        const r = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ client_id: env('GOOGLE_CLIENT_ID'), client_secret: env('GOOGLE_CLIENT_SECRET'), refresh_token: rt, grant_type: 'refresh_token' }),
        })
        const j = await r.json().catch(() => ({}))
        if (!r.ok || !j.access_token) {
          console.error('store: Google refused refresh token', r.status, j.error, j.error_description)
          const hint = j.error === 'invalid_client' || j.error === 'unauthorized_client'
            ? ' The GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET secrets in Supabase do not match the Google login client.' : ''
          return reply(400, { error: `Google refused the token (${j.error ?? r.status}).${hint}` })
        }
        const scopes = String(j.scope ?? '')
        const info = await g(j.access_token, 'GET', 'https://openidconnect.googleapis.com/v1/userinfo').catch(() => ({}))
        await db.from('wh_google_tokens').upsert({ member_id: me.id, refresh_token: rt, google_email: info.email ?? me.email ?? '', connected_at: new Date().toISOString() })
        cache.delete(me.id)
        const result = await sync(me.id, false).catch(() => null)
        return reply(200, {
          connected: true, google_email: info.email ?? '',
          calendar: scopes.includes('calendar'), drive: scopes.includes('drive'), synced: result,
        })
      }
      case 'disconnect': {
        const { data: t } = await db.from('wh_google_tokens').select('refresh_token').eq('member_id', me.id).maybeSingle()
        if (t) await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(t.refresh_token)}`, { method: 'POST' }).catch(() => null)
        await db.from('wh_google_tokens').delete().eq('member_id', me.id)
        return reply(200, { connected: false })
      }
      case 'sync': {
        const everyone = ['admin', 'ops'].includes(me.access)
        return reply(200, await sync(me.id, everyone))
      }
    }
  } catch (e) { console.error(e); return reply(500, { error: String(e) }) }
  return reply(400, { error: 'unknown job' })
})
