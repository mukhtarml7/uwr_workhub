// Ratings from parents and clients. Three ways in:
//   1. The page behind the link (no login, the private token is the key): GET ?token=…  and  POST {token, enjoy, teach, ready, next, comment}
//   2. The database every 15 minutes, with the private x-wh-cron secret: {job: 'send'} sends the links that are due from the owner's Gmail.
//   3. The owner, signed in: {job: 'status'} can it send, {job: 'sample'} sends the email to the owner only.
// It never sends anything else: booking messages to parents live in wh-notify and stay off.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { letter, mime } from './letter.js'

const env = (k: string) => Deno.env.get(k) ?? ''
const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } })
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' }
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
const APP = 'https://uwrworkhub.netlify.app'
const SEND = 'https://www.googleapis.com/auth/gmail.send'
const TOKEN = /^[a-f0-9]{36}$/

/** The owner's Google connection, when it may send mail. */
async function sender(): Promise<{ email: string; token: string } | { email: string; why: string }> {
  const { data: rows } = await db.from('wh_google_tokens').select('refresh_token, google_email, wh_members!inner(is_owner)').eq('wh_members.is_owner', true).order('connected_at')
  let email = ''
  for (const row of rows ?? []) {
    const r = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: env('GOOGLE_CLIENT_ID'), client_secret: env('GOOGLE_CLIENT_SECRET'), refresh_token: row.refresh_token, grant_type: 'refresh_token' }),
    })
    const j = await r.json().catch(() => ({}))
    email = row.google_email
    if (r.ok && j.access_token && String(j.scope ?? '').split(' ').includes(SEND)) return { email, token: j.access_token }
  }
  return { email, why: email ? 'Google is connected, but not allowed to send email yet.' : 'Google is not connected.' }
}

/** '' when Gmail took it, else what Gmail said. `stop`: nothing else will go through either. */
async function send(from: { email: string; token: string }, to: string, mail: { subject: string; html: string; text: string }) {
  const r = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST', headers: { Authorization: `Bearer ${from.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ raw: mime({ from: from.email, to, ...mail }) }),
  })
  if (r.ok) return { why: '', stop: false }
  const j = await r.json().catch(() => ({}))
  const why = /has not been used|is disabled/i.test(j?.error?.message ?? '') ? 'The Gmail API is not switched on in Google Cloud.' : `Gmail: ${j?.error?.message ?? r.status}`
  console.error('rating email not sent', r.status, why)
  return { why, stop: [401, 403, 429].includes(r.status) || r.status >= 500 }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method === 'GET') {
    const token = new URL(req.url).searchParams.get('token') ?? ''
    if (!TOKEN.test(token)) return reply(404, { error: 'not found' })
    const { data } = await db.rpc('wh_rating_open', { p_token: token })
    return data ? reply(200, data) : reply(404, { error: 'not found' })
  }
  // deno-lint-ignore no-explicit-any
  let body: any = {}
  try { body = await req.json() } catch { /* empty */ }

  if (body.token !== undefined) {
    if (!TOKEN.test(String(body.token))) return reply(404, { error: 'not found' })
    const stars = [body.enjoy, body.teach, body.ready].map(Number)
    if (stars.some((n) => !Number.isInteger(n) || n < 1 || n > 5)) return reply(400, { error: 'Choose 1 to 5 stars for each question.' })
    const { data, error } = await db.rpc('wh_rating_answer', { p_token: body.token, p_enjoy: stars[0], p_teach: stars[1], p_ready: stars[2], p_next: String(body.next ?? ''), p_comment: String(body.comment ?? '') })
    if (error) { console.error(error.message); return reply(500, { error: 'It could not be saved. Please try again.' }) }
    return data ? reply(200, data) : reply(404, { error: 'not found' })
  }

  const secret = req.headers.get('x-wh-cron') ?? ''
  if (secret) {
    const { data } = await db.from('wh_settings').select('value').eq('key', 'cron_secret').maybeSingle()
    if (!data || data.value !== secret) return reply(401, { error: 'bad secret' })
    if (body.job !== 'send') return reply(400, { error: 'unknown job' })
    // Check that it can be sent before taking the rows.
    const from = await sender()
    if ('why' in from) { await db.rpc('wh_rating_trouble'); return reply(200, { sent: 0, waiting: from.why }) }
    let sent = 0
    for (let n = 0; n < 20; n++) {
      const { data: rows, error } = await db.rpc('wh_ratings_due', { p_max: 1 })
      if (error) return reply(500, { error: error.message })
      const r = rows?.[0]
      if (!r) break
      const { why, stop } = await send(from, r.email, letter({ ...r, link: `${APP}/rate/${r.token}`, app: APP }))
      await db.rpc('wh_rating_sent', { p_id: r.id, p_problem: why })
      if (!why) sent++
      if (stop) { await db.rpc('wh_rating_trouble'); break }
    }
    return reply(200, { sent })
  }

  const user = createClient(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY'), { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } }, auth: { persistSession: false } })
  const { data: me } = await user.rpc('wh_me')
  if (!me?.id || !me.is_owner) return reply(403, { error: 'Only the owner.' })
  const from = await sender()
  if (body.job === 'status') return reply(200, { ready: !('why' in from), email: from.email, why: 'why' in from ? from.why : '' })
  if (body.job === 'sample') {
    if ('why' in from) return reply(400, { error: from.why })
    const { why } = await send(from, from.email, letter({ kind: 'Class 6', about: 'Robotics Level 1', child: 'Sample Student', trainers: 'the trainer', name: 'Sample Parent', sends: 0, link: `${APP}/rate/sample`, app: APP }))
    return why ? reply(400, { error: why }) : reply(200, { sent: from.email })
  }
  return reply(400, { error: 'unknown job' })
})
