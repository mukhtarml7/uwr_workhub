export const toIso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export const today = () => toIso(new Date())

export const daysFromToday = (iso) => {
  if (!iso) return null
  const a = new Date(today())
  const b = new Date(iso)
  return Math.round((b - a) / 86400000)
}

export const fmtDate = (iso) =>
  iso ? new Date(iso + 'T00:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '—'

export const dueLabel = (iso, finished = false) => {
  if (finished) return { text: fmtDate(iso), tone: 'text-zinc-500' }
  const d = daysFromToday(iso)
  if (d === null) return { text: 'No date', tone: 'text-zinc-500' }
  if (d < 0) return { text: `${-d}d overdue`, tone: 'text-rose-400' }
  if (d === 0) return { text: 'Today', tone: 'text-amber-300' }
  if (d === 1) return { text: 'Tomorrow', tone: 'text-amber-300' }
  return { text: fmtDate(iso), tone: 'text-zinc-400' }
}

// Monday of the week that contains `iso` (or today), as YYYY-MM-DD.
export const mondayOf = (iso) => {
  const d = iso ? new Date(iso + 'T00:00:00') : new Date()
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return toIso(d)
}
export const addDaysIso = (iso, n) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return toIso(d) }
export const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
// '09:30' <-> minutes
export const toMin = (t) => { const [h, m] = String(t).split(':').map(Number); return h * 60 + (m || 0) }
export const toHm = (n) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`
