import { isTrainer } from '../data/training'
import { useCallback, useEffect, useState } from 'react'
import { CalendarCheck, FolderSync, Loader2, RefreshCw, Unplug } from 'lucide-react'
import { useStore } from '../data/store'
import { supabase } from '../data/supabase'
import { connectGoogle, googleCall, takeGoogleResult } from '../data/google'

const GoogleMark = () => (
  <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
    <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
  </svg>
)

/** "My Google account" panel: connect, see status, sync, disconnect. */
export default function GoogleConnect() {
  const { live, isOps, members } = useStore()
  const [st, setSt] = useState(null)
  const [busy, setBusy] = useState('')
  const [note, setNote] = useState('')
  const [team, setTeam] = useState(null)

  const load = useCallback(async () => {
    try { setSt(await googleCall('status')) } catch (e) { setSt({ error: e.message }) }
    if (isOps) {
      const { data } = await supabase.rpc('wh_google_connected')
      setTeam(new Set((data || []).map((r) => (typeof r === 'string' ? r : r.wh_google_connected))))
    }
  }, [isOps])

  useEffect(() => {
    if (!live) return undefined
    const onResult = () => {
      const r = takeGoogleResult()
      if (r?.error) setNote(r.error)
      else if (r?.connected) {
        const missing = [!r.calendar && 'Calendar', !r.drive && 'Drive'].filter(Boolean)
        setNote(missing.length
          ? `Connected as ${r.google_email}, but ${missing.join(' and ')} access wasn't ticked. Connect again and tick every box.`
          : r.synced?.events ? `Added ${r.synced.events} upcoming session${r.synced.events === 1 ? '' : 's'} to your Google Calendar.` : '')
      }
      load()
    }
    onResult()
    window.addEventListener('wh-google', onResult)
    return () => window.removeEventListener('wh-google', onResult)
  }, [live, load])

  const run = async (job) => {
    setBusy(job); setNote('')
    try {
      if (job === 'connect') { await connectGoogle(); return }
      const r = await googleCall(job)
      if (job === 'sync') setNote(`Synced: ${r.events} calendar event${r.events === 1 ? '' : 's'}, ${r.folders} Drive folder${r.folders === 1 ? '' : 's'}${r.errors ? `, ${r.errors} failed` : ''}.`)
      if (job === 'disconnect') setNote('Disconnected. WorkHub no longer touches your Google account.')
      await load()
    } catch (e) { setNote(e.message) }
    setBusy('')
  }

  const trainers = members.filter((m) => isTrainer(m) || ['ops', 'admin'].includes(m.access))
  const connected = st?.connected

  return (
    <div className="panel anim-item mb-6 p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10" style={{ background: "#fff" }}><GoogleMark /></span>
          <div>
            <h3 className="font-medium">My Google account</h3>
            <p className="mt-1 max-w-xl text-sm text-zinc-400">
              Connect once. Sessions you're booked on go straight into your Google Calendar (and move or disappear when they change),
              and each student gets a Drive folder shared with their trainer. WorkHub only sees calendar events and files it creates.
            </p>
            {live && st && !st.error && (
              <p className="mt-2 flex flex-wrap items-center gap-3 text-sm">
                {connected
                  ? <span className="inline-flex items-center gap-1.5 text-emerald-400"><CalendarCheck size={15} /> Connected as {st.google_email}</span>
                  : <span className="text-zinc-400">Not connected</span>}
                {!st.configured && <span className="text-amber-400">Google keys missing on the server: {[!st.has_id && 'GOOGLE_CLIENT_ID', !st.has_secret && 'GOOGLE_CLIENT_SECRET'].filter(Boolean).join(' and ')}.</span>}
              </p>
            )}
            {!live && <p className="mt-2 text-sm text-zinc-500">Available on the live site with Google login.</p>}
            {note && <p className="mt-2 text-sm text-zinc-300">{note}</p>}
          </div>
        </div>
        {live && (
          <div className="flex flex-wrap gap-2">
            {!connected && <button className="btn-primary" disabled={!!busy || !st?.configured} onClick={() => run('connect')}>{busy === 'connect' ? <Loader2 size={15} className="animate-spin" /> : <GoogleMark />} Connect Google</button>}
            {connected && <button className="btn border border-white/10 text-zinc-300 hover:bg-white/5" disabled={!!busy} onClick={() => run('sync')}>{busy === 'sync' ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />} {isOps ? 'Sync everyone' : 'Sync now'}</button>}
            {connected && <button className="btn-ghost" disabled={!!busy} onClick={() => run('disconnect')}>{busy === 'disconnect' ? <Loader2 size={15} className="animate-spin" /> : <Unplug size={15} />} Disconnect</button>}
          </div>
        )}
      </div>
      {live && isOps && team && trainers.length > 0 && (
        <div className="mt-4 border-t border-white/10 pt-4">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-zinc-500"><FolderSync size={13} /> Team ({trainers.filter((m) => team.has(m.id)).length} of {trainers.length} connected)</p>
          <div className="flex flex-wrap gap-2">
            {trainers.map((m) => (
              <span key={m.id} className={`rounded-full px-2.5 py-1 text-xs ${team.has(m.id) ? 'bg-emerald-500/15 text-emerald-400' : 'bg-white/5 text-zinc-400'}`}>{m.name}</span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
