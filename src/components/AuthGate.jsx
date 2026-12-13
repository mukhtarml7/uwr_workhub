import { useCallback, useEffect, useState } from 'react'
import { captureGoogleToken } from '../data/google'
import { Bot, Loader2 } from 'lucide-react'
import { supabase } from '../data/supabase'
import { TEAMS } from '../data/constants'

const friendly = (m) =>
  /schema cache|does not exist|Could not find the function/i.test(String(m))
    ? 'WorkHub needs its database tables. Run supabase/schema.sql in Supabase (SQL Editor, Run).'
    : String(m || 'Something went wrong. Try again.')

function Shell({ children }) {
  return (
    <div className="flex min-h-full items-center justify-center p-6">
      <div className="panel w-full max-w-sm bg-zinc-900 p-7">
        <div className="mb-6 flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-500/20 text-brand-400"><Bot size={22} /></span>
          <div>
            <p className="font-semibold">UWR WorkHub</p>
            <p className="text-xs text-zinc-500">Unique World Robotics</p>
          </div>
        </div>
        {children}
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
      <p className="mb-4 text-sm text-zinc-400">Log in with your UWR Leave account.</p>
      <form onSubmit={submit} className="space-y-3">
        <div><label className="label" htmlFor="email">Email</label><input id="email" name="email" type="email" required className="input" autoComplete="email" /></div>
        <div><label className="label" htmlFor="password">Password</label><input id="password" name="password" type="password" required className="input" autoComplete="current-password" /></div>
        <button disabled={busy} className="btn-primary w-full justify-center">{busy ? <Loader2 size={16} className="animate-spin" /> : 'Log in'}</button>
      </form>
      <button onClick={google} className="btn mt-3 w-full justify-center border border-white/10 text-zinc-200 hover:bg-white/5">Continue with Google</button>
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
