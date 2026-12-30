import { supabase } from './supabase'
import { Say } from '../../supabase/functions/wh-leads/read.js'

// Per-person Google Calendar and Drive. Google only hands out a refresh token on an OAuth sign-in that asks
// for offline access, so "Connect" signs in with Google again (same account) and the token is handed to the
// wh-google function, which keeps it server-side.
const FLAG = 'wh-google-connect'
const RESULT = 'wh-google-result'
export const GOOGLE_SCOPES = 'https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/drive.file'

// Listing the shared content folder and reading the course overviews; only the Content page asks for it.
// Sending the rating emails to parents; only the owner's account asks for it.
const MAIL_SCOPE = 'https://www.googleapis.com/auth/gmail.send'
const CONTENT_SCOPE = 'https://www.googleapis.com/auth/drive.readonly'
const BACK = 'wh-google-back'

export async function connectGoogle({ content = false, mail = false, email = '', back = content ? '/content' : '/integrations' } = {}) {
  localStorage.setItem(FLAG, String(Date.now()))
  localStorage.setItem(BACK, back)
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: window.location.origin, // same return address as normal Google login (already allowed in Supabase)
      scopes: [GOOGLE_SCOPES, content && CONTENT_SCOPE, mail && MAIL_SCOPE].filter(Boolean).join(' '),
      // Keep what was allowed before, and suggest the account they are signed in with.
      queryParams: { access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', ...(email && { login_hint: email }) },
    },
  })
  if (error) { localStorage.removeItem(FLAG); throw error }
}

/** Called on every auth change. If we just came back from "Connect", hand the refresh token to the server. */
export async function captureGoogleToken(session) {
  const started = Number(localStorage.getItem(FLAG) || 0)
  if (!session || !started) return
  if (Date.now() - started > 15 * 60 * 1000) { localStorage.removeItem(FLAG); return }
  const token = session.provider_refresh_token
  if (!token) return // the session from before the redirect; wait for the new one
  localStorage.removeItem(FLAG)
  const { data, error } = await supabase.functions.invoke('wh-google', { body: { job: 'store', refresh_token: token } })
  const result = error ? { error: (await error.context?.json?.().catch(() => null))?.error || error.message } : data
  localStorage.setItem(RESULT, JSON.stringify(result))
  const back = localStorage.getItem(BACK) || '/integrations'
  localStorage.removeItem(BACK)
  if (window.location.pathname !== back) window.location.assign(back)
  else window.dispatchEvent(new Event('wh-google'))
}

export function takeGoogleResult() {
  const raw = localStorage.getItem(RESULT)
  if (!raw) return null
  localStorage.removeItem(RESULT)
  try { return JSON.parse(raw) } catch { return null }
}

const call = (fn) => async (job, more = {}) => {
  const { data, error } = await supabase.functions.invoke(fn, { body: { job, ...more } })
  if (error) throw new Error((await error.context?.json?.().catch(() => null))?.error || error.message)
  return data
}

export const googleCall = call('wh-google')
/** The rating emails: can they be sent, and a sample to the owner. */
export const ratingCall = call('wh-rating')
export const contentCall = call('wh-content')
export const leadsCall = call('wh-leads')
/** The same look at a sheet on a site with sample data: netlify/functions/sheet.mjs, only for sheets that anyone with the link can open. */
export async function openSheet(url) {
  const r = await fetch('/api/sheet', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url }) }).catch(() => null)
  const j = await r?.json().catch(() => null)
  if (!j) throw new Say('Sheet links can’t be read here. Upload a downloaded copy instead.')
  if (!r.ok) throw new Say(j.error?.startsWith('This sheet is private') ? 'This sheet is private, and this test site has no Google login. Open the sheet to anyone with the link, or upload a downloaded copy.' : j.error || 'The sheet could not be read.')
  return j
}
