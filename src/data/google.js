import { supabase } from './supabase'

// Per-person Google Calendar and Drive. Google only hands out a refresh token on an OAuth sign-in that asks
// for offline access, so "Connect" signs in with Google again (same account) and the token is handed to the
// wh-google function, which keeps it server-side.
const FLAG = 'wh-google-connect'
const RESULT = 'wh-google-result'
export const GOOGLE_SCOPES = 'https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/drive.file'

export async function connectGoogle() {
  localStorage.setItem(FLAG, String(Date.now()))
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: window.location.origin, // same return address as normal Google login (already allowed in Supabase)
      scopes: GOOGLE_SCOPES,
      queryParams: { access_type: 'offline', prompt: 'consent' },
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
  if (window.location.pathname !== '/integrations') window.location.assign('/integrations')
  else window.dispatchEvent(new Event('wh-google'))
}

export function takeGoogleResult() {
  const raw = localStorage.getItem(RESULT)
  if (!raw) return null
  localStorage.removeItem(RESULT)
  try { return JSON.parse(raw) } catch { return null }
}

export async function googleCall(job) {
  const { data, error } = await supabase.functions.invoke('wh-google', { body: { job } })
  if (error) throw new Error((await error.context?.json?.().catch(() => null))?.error || error.message)
  return data
}
