import { CalendarDays, FolderOpen, MessageCircle, Hash, Sheet, Mail, Database } from 'lucide-react'
import { useStore } from '../data/store'
import { PageHeader } from '../components/ui'

// Roadmap for integrations. Each needs the Supabase backend (or similar) to hold API keys safely.
const INTEGRATIONS = [
  { name: 'Supabase', icon: Database, what: 'Shared database, UWR Leave logins and live updates so everyone sees the same data.', status: 'Connected' },
  { name: 'Google Calendar', icon: CalendarDays, what: 'Training sessions and deadlines appear in trainers’ calendars automatically.', status: 'Planned' },
  { name: 'Google Drive', icon: FolderOpen, what: 'Attach curriculum files and lesson plans to content items and projects.', status: 'Planned' },
  { name: 'WhatsApp', icon: MessageCircle, what: 'Reminders to trainers and alerts when a task becomes overdue.', status: 'Planned' },
  { name: 'Slack', icon: Hash, what: 'Post status changes and a daily digest to a team channel.', status: 'Planned' },
  { name: 'Google Sheets / CSV', icon: Sheet, what: 'Import existing trackers and export reports.', status: 'Planned' },
  { name: 'Email digest', icon: Mail, what: 'Weekly summary of due work for each person.', status: 'Planned' },
]

export default function Integrations() {
  const { reset, live } = useStore()
  return (
    <>
      <PageHeader title="Integrations" subtitle="What will connect to WorkHub. Tell us which ones matter most." />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {INTEGRATIONS.map(({ name, icon: Icon, what, status }) => (
          <div key={name} className="anim-item lift panel p-5">
            <div className="flex items-center justify-between">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/5 text-zinc-300"><Icon size={19} /></span>
              <span className={`rounded-full px-2 py-0.5 text-xs ${status === 'Connected' ? 'bg-brand-500/20 text-brand-400' : 'bg-white/5 text-zinc-400'}`}>{status}</span>
            </div>
            <h3 className="mt-4 font-medium">{name}</h3>
            <p className="mt-1 text-sm text-zinc-400">{what}</p>
          </div>
        ))}
      </div>
      {!live && <div className="mt-10 panel p-5">
        <h3 className="font-medium">Sample data</h3>
        <p className="mt-1 text-sm text-zinc-400">Data is saved in this browser only for now. Reset brings back the sample projects and people.</p>
        <button className="btn mt-3 border border-white/10 text-zinc-300 hover:bg-white/5" onClick={() => { if (window.confirm('Reset all data to the sample set?')) reset() }}>Reset to sample data</button>
      </div>}
    </>
  )
}
