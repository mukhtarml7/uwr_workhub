// Data layer. v1 keeps everything in the browser (localStorage).
// Swap the load/save functions for Supabase later; the rest of the app only uses useStore().
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { seedData } from './seed'

const KEY = 'uwr-workhub-v1'
const StoreContext = createContext(null)

const load = () => {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw)
  } catch { /* ignore corrupt data */ }
  return seedData()
}

const uid = () => Math.random().toString(36).slice(2, 10)

export function StoreProvider({ children }) {
  const [db, setDb] = useState(load)

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(db))
  }, [db])

  const add = useCallback((collection, item) => {
    const record = { ...item, id: uid() }
    setDb((prev) => ({ ...prev, [collection]: [...prev[collection], record] }))
    return record
  }, [])

  const update = useCallback((collection, id, patch) => {
    setDb((prev) => ({
      ...prev,
      [collection]: prev[collection].map((r) => (r.id === id ? { ...r, ...patch } : r)),
    }))
  }, [])

  const remove = useCallback((collection, id) => {
    setDb((prev) => {
      const next = { ...prev, [collection]: prev[collection].filter((r) => r.id !== id) }
      if (collection === 'projects') next.tasks = prev.tasks.filter((t) => t.projectId !== id)
      return next
    })
  }, [])

  const reset = useCallback(() => setDb(seedData()), [])

  const memberName = useCallback(
    (id) => db.members.find((m) => m.id === id)?.name ?? 'Unassigned',
    [db.members],
  )

  const value = useMemo(
    () => ({ ...db, add, update, remove, reset, memberName }),
    [db, add, update, remove, reset, memberName],
  )
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export const useStore = () => useContext(StoreContext)
