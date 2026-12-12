// Data layer. With Supabase settings it reads and writes the shared database and stays live
// for everyone; without them (demo mode) it keeps sample data in this browser.
// The rest of the app only uses useStore().
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { seedData } from './seed'
import { supabase, TABLES, toRow, fromRow } from './supabase'

const KEY = 'uwr-workhub-v1'
const COLLECTIONS = Object.keys(TABLES)
const EMPTY = { members: [], projects: [], tasks: [], trainings: [], content: [] }
const StoreContext = createContext(null)

const loadLocal = () => {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw)
  } catch { /* ignore corrupt data */ }
  return seedData()
}

const uid = () => Math.random().toString(36).slice(2, 10)
const live = !!supabase

export function StoreProvider({ children }) {
  const [db, setDb] = useState(() => (live ? EMPTY : loadLocal()))
  const [loading, setLoading] = useState(live)
  const [error, setError] = useState('')

  // Demo mode: save to the browser.
  useEffect(() => {
    if (!live) localStorage.setItem(KEY, JSON.stringify(db))
  }, [db])

  const fetchCollection = useCallback(async (collection) => {
    const { data, error: e } = await supabase.from(TABLES[collection].table).select('*').order('created_at')
    if (e) { setError(e.message); return }
    setDb((prev) => ({ ...prev, [collection]: data.map((r) => fromRow(collection, r)) }))
  }, [])

  // Live mode: load everything, then refresh a table whenever anyone changes it.
  useEffect(() => {
    if (!live) return undefined
    Promise.all(COLLECTIONS.map(fetchCollection)).finally(() => setLoading(false))
    const channel = supabase.channel('workhub')
    COLLECTIONS.forEach((c) => {
      channel.on('postgres_changes', { event: '*', schema: 'public', table: TABLES[c].table }, () => fetchCollection(c))
    })
    channel.subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [fetchCollection])

  const add = useCallback(async (collection, item) => {
    if (!live) {
      const record = { ...item, id: uid() }
      setDb((prev) => ({ ...prev, [collection]: [...prev[collection], record] }))
      return record
    }
    const { data, error: e } = await supabase.from(TABLES[collection].table).insert(toRow(collection, item)).select().single()
    if (e) { setError(e.message); return null }
    const record = fromRow(collection, data)
    setDb((prev) => (prev[collection].some((r) => r.id === record.id) ? prev : { ...prev, [collection]: [...prev[collection], record] }))
    return record
  }, [])

  const update = useCallback(async (collection, id, patch) => {
    let before
    setDb((prev) => {
      before = prev[collection]
      return { ...prev, [collection]: prev[collection].map((r) => (r.id === id ? { ...r, ...patch } : r)) }
    })
    if (!live) return
    const { error: e } = await supabase.from(TABLES[collection].table).update(toRow(collection, patch)).eq('id', id)
    if (e) { setError(e.message); setDb((prev) => ({ ...prev, [collection]: before })) }
  }, [])

  const remove = useCallback(async (collection, id) => {
    setDb((prev) => {
      const next = { ...prev, [collection]: prev[collection].filter((r) => r.id !== id) }
      if (collection === 'projects') next.tasks = prev.tasks.filter((t) => t.projectId !== id)
      return next
    })
    if (!live) return
    const { error: e } = await supabase.from(TABLES[collection].table).delete().eq('id', id)
    if (e) { setError(e.message); fetchCollection(collection) }
  }, [fetchCollection])

  const reset = useCallback(() => { if (!live) setDb(seedData()) }, [])

  const memberName = useCallback(
    (id) => db.members.find((m) => m.id === id)?.name ?? 'Unassigned',
    [db.members],
  )

  const value = useMemo(
    () => ({ ...db, add, update, remove, reset, memberName, live, loading, error, clearError: () => setError('') }),
    [db, add, update, remove, reset, memberName, loading, error],
  )
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export const useStore = () => useContext(StoreContext)
