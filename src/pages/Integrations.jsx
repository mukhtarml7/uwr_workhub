import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, FolderOpen, MessageCircle, Hash, Sheet, Mail, Database, Loader2, Send, Star } from 'lucide-react'
import { useStore } from '../data/store'
import { supabase } from '../data/supabase'
import { canSee } from '../data/nav'
import { PageHeader } from '../components/ui'
import GoogleConnect from '../components/GoogleConnect'

const TILE = ['var(--art-mint)', 'var(--art-sky)', 'var(--art-sun)', 'var(--art-lilac)', 'var(--art-peach)', 'var(--art-pink)']

export default function Integrations() {
  const { reset, live, members, me, myself } = useStore()
  const [ch, setCh] = useState(null)
  const [test, setTest] = useState('')
  const [testing, setTesting] = useState(false)
  const isAdmin = members.find((m) => m.id === me)?.access === 'admin'

  useEffect(() => {
    if (!live) return
    supabase.functions.invoke('wh-notify', { body: { job: 'status' } }).then(({ data }) => setCh(data || { email: false, whatsapp: false }))
  }, [live])

  const sendTest = async () => {
    setTesting(true); setTest('')
    const { data, error } = await supabase.functions.invoke('wh-notify', { body: { job: 'test' } })
    setTesting(false)
    if (error) { setTest(error.message); return }
    if (data.errors?.length) { setTest(data.errors[0]); return }
    setTest(data.skipped ? 'Nothing is due for you this week, so there was nothing to send.' : `Sent: ${data.email} email, ${data.whatsapp} WhatsApp.`)
  }

  const [waTest, setWaTest] = useState('')
  const sendWaTest = async () => {
    setWaTest('Sending…')
    const { data, error } = await supabase.functions.invoke('wh-notify', { body: { job: 'test_whatsapp' } })
    if (error) { const b = await error.context?.json?.().catch(() => null); setWaTest(b?.error || error.message); return }
    setWaTest(data?.ok ? 'Sent. Check your WhatsApp for a sample session reminder.' : data?.error || 'Not sent.')
  }

  const cards = [
    { name: 'Supabase', icon: Database, status: live ? 'Connected' : 'Later', what: 'Shared database, UWR Leave logins and live updates, so everyone sees the same data.' },
    { name: 'Google Calendar', icon: CalendarDays, status: 'Connected', what: 'Connect your Google account above and your training sessions are added to your own Google Calendar. Or subscribe with a private link to see tasks and deadlines too.', to: '/calendar', cta: 'Get my calendar link' },
    { name: 'Google Drive & files', icon: FolderOpen, status: 'Connected', what: 'Attach Drive, Docs, Sheets and Slides links, or upload files (up to 50 MB) on any task. Open a task and use Attachments.', to: '/issues', cta: 'Open tasks' },
    { name: 'Google Sheets / CSV', icon: Sheet, status: 'Connected', what: 'Import tasks from a Google Sheet link or a CSV file, with column matching. Export any filtered list to CSV.', to: '/issues', cta: 'Import or export' },
    { name: 'Email digest', icon: Mail, status: ch?.email ? 'Connected' : 'Later', what: 'A 7:00 weekday summary of overdue work, sessions and feedback to log. Built and scheduled; switched off for now.' },
    { name: 'Booking alerts', icon: Send, status: ch?.email && ch?.whatsapp ? 'Connected' : ch?.email || ch?.whatsapp ? 'Partly set up' : 'Needs setup', what: 'When a session is booked, the trainer and the student\'s parent get the date, time, place and trainer by email and WhatsApp. A weekly booking sends one message. Each session shows what was sent.', note: [!ch?.email && 'Email waits for RESEND_API_KEY and WH_EMAIL_FROM.', !ch?.whatsapp && 'WhatsApp waits for WA_TOKEN, WA_PHONE_ID and three approved templates.'].filter(Boolean).join(' ') },
    { name: 'Rating emails', icon: Star, status: 'Connected', what: 'After 6 classes and at the end of a course, competition or program, the parent or school gets a link to rate it, from Mukhtar’s Google account. Reminders follow after 3 and 7 days.', to: canSee({ growth: true }, myself) ? '/performance?view=ratings' : '', cta: 'See the ratings' },
    { name: 'WhatsApp for trainers', icon: MessageCircle, status: ch?.whatsapp ? 'Connected' : 'Needs setup', what: 'A reminder to the trainer 15 minutes before each session starts. Trainers need a phone number under Team.', note: ch?.whatsapp ? '' : 'Waiting for the WhatsApp Business keys (WA_TOKEN, WA_PHONE_ID).' },
    { name: 'Slack', icon: Hash, status: 'Later', what: 'Status changes and a daily digest in a team channel. Not planned for now.' },
  ]

  return (
    <>
      <PageHeader title="Integrations" subtitle="Tools connected to WorkHub, and what each one does." />
      <GoogleConnect />
      {[['Working now', ['Connected']], ['Needs setup', ['Needs setup', 'Partly set up']], ['Not in use', ['Later']]].map(([title, which]) => {
        const list = cards.filter((c) => which.includes(c.status))
        return list.length > 0 && (
          <section key={title} className="mt-6">
            <h2 className="mb-3 font-display text-xl font-bold tracking-tight">{title}<span className="ml-2 text-base text-zinc-500">{list.length}</span></h2>
            <ul className={title === 'Working now' ? 'grid gap-4 md:grid-cols-2' : 'panel divide-y divide-zinc-700/70 overflow-hidden'}>
              {list.map(({ name, icon: Icon, what, note, to, cta }) => (
                <li key={name} className={`anim-item flex items-start gap-4 ${title === 'Working now' ? 'panel p-5' : 'px-5 py-4'}`}>
                  <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-on-sun" style={{ background: title === 'Not in use' ? 'var(--color-tint-3)' : TILE[cards.findIndex((c) => c.name === name) % TILE.length] }}><Icon size={21} /></span>
                  <div className="min-w-0 flex-1"><h3 className="font-display text-base font-bold tracking-tight text-zinc-100">{name}</h3><p className="mt-0.5 text-sm text-zinc-400">{what}</p>{note && <p className="mt-1 text-xs text-zinc-500">{note}</p>}
                    {to && <Link to={to} className="mt-2 inline-block min-h-6 text-sm font-medium text-brand-400 underline underline-offset-4">{cta}</Link>}</div>
                </li>
              ))}
            </ul>
          </section>
        )
      })}
      {live && isAdmin && (ch?.email || ch?.whatsapp) && (
        <div className="mt-6 panel flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <h2 className="font-medium">Send me a test</h2>
            <p className="mt-1 text-sm text-zinc-400">Sends your own morning summary now, by email and WhatsApp (if you have a number).</p>
            {test && <p className="mt-2 text-sm text-zinc-300">{test}</p>}
          </div>
          <button className="btn-primary" disabled={testing} onClick={sendTest}>{testing && <Loader2 size={15} className="animate-spin" />} Send test</button>
        </div>
      )}
      {live && isAdmin && ch?.whatsapp && (
        <div className="mt-6 panel flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <h2 className="font-medium">Test the trainer WhatsApp</h2>
            <p className="mt-1 text-sm text-zinc-400">Sends a sample 15-minute session reminder to your own number (from Team).</p>
            {waTest && <p className="mt-2 text-sm text-zinc-300">{waTest}</p>}
          </div>
          <button className="btn-primary" onClick={sendWaTest}><MessageCircle size={15} /> Send WhatsApp test</button>
        </div>
      )}
      {!live && <div className="mt-10 panel p-5">
        <h2 className="font-medium">Sample data</h2>
        <p className="mt-1 text-sm text-zinc-400">Data is saved in this browser only for now. Reset brings back the sample projects and people.</p>
        <button className="btn mt-3 border border-white/10 text-zinc-300 hover:bg-white/5" onClick={() => { if (window.confirm('Reset all data to the sample set?')) reset() }}>Reset to sample data</button>
      </div>}
    </>
  )
}
