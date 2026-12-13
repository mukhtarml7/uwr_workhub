// Google Calendar integration: each person gets a private feed link (wh-ical edge function).
// Google Calendar subscribes once and refreshes on its own, so sessions and deadlines just appear.
import { useState } from 'react'
import { CalendarPlus, Copy, Check, RefreshCw } from 'lucide-react'
import { Modal } from './ui'
import { supabase, SUPABASE_URL } from '../data/supabase'
import { useStore } from '../data/store'

function LinkRow({ title, hint, url }) {
  const [copied, setCopied] = useState(false)
  const webcal = url.replace(/^https:/, 'webcal:')
  const google = `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcal)}`
  const copy = async () => { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1500) }
  return (
    <div className="rounded-lg border border-white/[0.08] p-3">
      <p className="text-sm font-medium">{title}</p>
      <p className="mb-2 text-xs text-zinc-500">{hint}</p>
      <div className="flex gap-2">
        <input readOnly value={url} onFocus={(e) => e.target.select()} className="input h-8 flex-1 font-mono text-[11px]" />
        <button onClick={copy} className="btn-ghost h-8 px-2 text-xs">{copied ? <Check size={13} /> : <Copy size={13} />} {copied ? 'Copied' : 'Copy'}</button>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <a href={google} target="_blank" rel="noreferrer" className="btn-primary h-8 px-3 text-xs"><CalendarPlus size={13} /> Add to Google Calendar</a>
        <a href={webcal} className="btn-ghost h-8 px-3 text-xs">Apple / Outlook</a>
      </div>
    </div>
  )
}

export default function CalendarSubscribe() {
  const { live } = useStore()
  const [open, setOpen] = useState(false)
  const [token, setToken] = useState('')
  const [err, setErr] = useState('')

  const load = async (reset = false) => {
    setErr('')
    const { data, error } = await supabase.rpc('wh_calendar_token', { p_reset: reset })
    if (error) setErr(error.message); else setToken(data)
  }
  const show = () => { setOpen(true); if (live && !token) load() }
  const base = `${SUPABASE_URL}/functions/v1/wh-ical?token=${token}`

  return (
    <>
      <button className="btn-ghost h-9 border border-white/10 px-3 text-sm" onClick={show}><CalendarPlus size={15} /> Add to Google Calendar</button>
      <Modal open={open} title="Add WorkHub to your calendar" onClose={() => setOpen(false)}>
        {!live ? (
          <p className="text-sm text-zinc-400">Calendar links work on the live site, where everyone shares the same data.</p>
        ) : !token ? (
          <p className="text-sm text-zinc-400">{err || 'Making your private link…'}</p>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-zinc-400">Subscribe once. Google Calendar then keeps it up to date by itself (Google refreshes every few hours).</p>
            <LinkRow title="My work" hint="Issues assigned to you, your training sessions, your content and projects you own." url={base} />
            <LinkRow title="Whole team" hint="Everyone's deadlines and every training session." url={`${base}&scope=all`} />
            <div className="flex items-center justify-between pt-1 text-xs text-zinc-500">
              <span>Keep these links private: anyone with them can see the calendar.</span>
              <button onClick={() => { if (window.confirm('Make new links? The old ones will stop working.')) load(true) }} className="flex items-center gap-1 hover:text-zinc-300"><RefreshCw size={12} /> New link</button>
            </div>
            {err && <p className="text-xs text-rose-400">{err}</p>}
          </div>
        )}
      </Modal>
    </>
  )
}
