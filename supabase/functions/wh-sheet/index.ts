// Fetches a Google Sheet as CSV for the WorkHub importer (browsers can't, because of CORS).
// Only docs.google.com spreadsheets are fetched, and only for logged-in WorkHub members.
// The sheet must be shared as "Anyone with the link can view".
import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return reply(405, { error: 'POST only' })

  const user = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } }, auth: { persistSession: false },
  })
  const { data: member } = await user.rpc('wh_is_member')
  if (member !== true) return reply(403, { error: 'Only WorkHub members can import sheets.' })

  let link = ''
  try { link = String((await req.json()).url ?? '') } catch { /* empty */ }
  const m = link.match(/^https:\/\/docs\.google\.com\/spreadsheets\/d\/([A-Za-z0-9_-]{20,})/)
  if (!m) return reply(400, { error: 'Paste a Google Sheets link (https://docs.google.com/spreadsheets/d/…).' })
  const gid = link.match(/[#&?]gid=(\d+)/)?.[1]
  const exportUrl = `https://docs.google.com/spreadsheets/d/${m[1]}/export?format=csv${gid ? `&gid=${gid}` : ''}`

  const res = await fetch(exportUrl, { redirect: 'follow' })
  const type = res.headers.get('content-type') ?? ''
  if (!res.ok || type.includes('text/html')) {
    return reply(400, { error: 'Google did not share that sheet. In Sheets, click Share and set "Anyone with the link" to Viewer, then try again.' })
  }
  const csv = await res.text()
  if (csv.length > 2_000_000) return reply(400, { error: 'That sheet is too large (over 2 MB).' })
  return reply(200, { csv })
})
