import { useCallback, useEffect, useState } from 'react'
import { captureGoogleToken } from '../data/google'
import { Bot, Loader2 } from 'lucide-react'
import { supabase } from '../data/supabase'
import { TEAMS } from '../data/constants'
import Aurora from './reactbits/Aurora'
import BlurText from './reactbits/BlurText'

const friendly = (m) =>
  /schema cache|does not exist|Could not find the function/i.test(String(m))
    ? 'WorkHub needs its database tables. Run supabase/schema.sql in Supabase (SQL Editor, Run).'
    : String(m || 'Something went wrong. Try again.')

function Shell({ children }) {
  return (
    <div className="flex min-h-full bg-zinc-950">
      <div className="login-art theme-dark relative hidden flex-1 overflow-hidden lg:block">
        <div className="pointer-events-none absolute inset-0 opacity-90">
          <Aurora colorStops={['#4f46e5', '#a855f7', '#06b6d4']} amplitude={1.1} blend={0.6} speed={0.5} />
        </div>
        <div className="relative z-10 flex h-full flex-col justify-between p-12 text-white">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25 backdrop-blur"><Bot size={22} /></span>
            <span className="font-semibold">UWR WorkHub</span>
          </div>
          <div>
            <BlurText text="Plan it. Teach it. Ship it." delay={120} animateBy="words" direction="top" className="text-5xl font-bold leading-tight tracking-tight" />
            <p className="mt-4 max-w-md text-white/75">Projects, training sessions, students and content for the Unique World Robotics team, in one place.</p>
          </div>
          <p className="text-xs text-white/50">Unique World Robotics</p>
        </div>
      </div>
      <div className="flex w-full items-center justify-center p-6 lg:w-[480px] lg:shrink-0">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-fuchsia-500 text-white"><Bot size={22} /></span>
            <div><p className="font-semibold">UWR WorkHub</p><p className="text-xs text-zinc-500">Unique World Robotics</p></div>
          </div>
          {children}
        </div>
      </div>
    </div>
  )
}

function Login() {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const submit = async (e) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setBusy(true); setMsg('')
    const { error } = await supabase.auth.signInWithPassword({ email: String(f.get('email')).trim(), password: String(f.get('password')) })
    setBusy(false)
    if (error) setMsg('Email or password is wrong.')
  }
  const google = async () => {
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin, queryParams: { prompt: 'select_account' } } })
    if (error) setMsg(friendly(error.message))
  }
  return (
    <Shell>
      <h1 className="text-2xl font-bold tracking-tight text-zinc-100">Welcome back</h1>
      <p className="mt-1 mb-6 text-sm text-zinc-400">Log in with your UWR Google account or your UWR Leave login.</p>
      <button onClick={google} className="btn w-full justify-center gap-2 border border-zinc-700 bg-zinc-900 py-2.5 font-semibold text-zinc-100 shadow-sm hover:bg-zinc-800">
        <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
        Continue with Google
      </button>
      <div className="my-5 flex items-center gap-3 text-xs text-zinc-500"><span className="h-px flex-1 bg-zinc-700/70" />or with email<span className="h-px flex-1 bg-zinc-700/70" /></div>
      <form onSubmit={submit} className="space-y-3">
        <div><label className="label" htmlFor="email">Email</label><input id="email" name="email" type="email" required className="input" autoComplete="email" /></div>
        <div><label className="label" htmlFor="password">Password</label><input id="password" name="password" type="password" required className="input" autoComplete="current-password" /></div>
        <button disabled={busy} className="btn-primary w-full justify-center py-2.5">{busy ? <Loader2 size={16} className="animate-spin" /> : 'Log in'}</button>
      </form>
      {msg && <p className="mt-3 text-sm text-rose-400">{msg}</p>}
    </Shell>
  )
}

function Setup({ email, onDone }) {
  const [msg, setMsg] = useState('')
  const submit = async (e) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const { error } = await supabase.rpc('wh_bootstrap', { p_name: f.get('name'), p_team: f.get('team'), p_role: f.get('role') })
    if (error) setMsg(friendly(error.message)); else onDone()
  }
  return (
    <Shell>
      <h2 className="font-semibold">Set up WorkHub</h2>
      <p className="mt-1 mb-4 text-sm text-zinc-400">You are the first person here ({email}), so you become the admin. Admins add the team under Team.</p>
      <form onSubmit={submit} className="space-y-3">
        <div><label className="label" htmlFor="name">Your name</label><input id="name" name="name" required maxLength={60} className="input" /></div>
        <div><label className="label" htmlFor="role">Job title</label><input id="role" name="role" maxLength={60} className="input" /></div>
        <div><label className="label" htmlFor="team">Team</label><select id="team" name="team" className="input">{TEAMS.map((t) => <option key={t}>{t}</option>)}</select></div>
        <button className="btn-primary w-full justify-center">Finish setup</button>
      </form>
      {msg && <p className="mt-3 text-sm text-rose-400">{msg}</p>}
    </Shell>
  )
}

/** Shows login and setup screens until the person is a WorkHub member. Demo mode skips it. */
export default function AuthGate({ children }) {
  const [session, setSession] = useState(undefined)
  const [status, setStatus] = useState(null)
  const [msg, setMsg] = useState('')

  useEffect(() => {
    if (!supabase) return undefined
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => { setSession(s); captureGoogleToken(s) })
    return () => data.subscription.unsubscribe()
  }, [])

  const check = useCallback(async () => {
    const { data, error } = await supabase.rpc('wh_status')
    if (error) setMsg(friendly(error.message)); else setStatus(data)
  }, [])

  useEffect(() => {
    if (session) check() // eslint-disable-line react-hooks/set-state-in-effect
  }, [session, check])

  if (!supabase) return children
  if (session === undefined || (session && !status && !msg)) {
    return <div className="flex h-full items-center justify-center text-zinc-500"><Loader2 className="animate-spin" /></div>
  }
  if (!session) return <Login />
  const logout = <button onClick={() => { setStatus(null); supabase.auth.signOut() }} className="btn-ghost mt-4 w-full justify-center">Log out</button>
  if (msg) return <Shell><p className="text-sm text-rose-400">{msg}</p>{logout}</Shell>
  if (!status.member && !status.has_admin) return <Setup email={session.user.email} onDone={check} />
  if (!status.member) {
    return <Shell><p className="text-sm text-zinc-300">You're logged in as {session.user.email}, but you're not on the WorkHub team yet. Ask a WorkHub admin to add your email under Team.</p>{logout}</Shell>
  }
  return children
}

// eslint-disable-next-line react-refresh/only-export-components
export const logout = () => supabase?.auth.signOut()
