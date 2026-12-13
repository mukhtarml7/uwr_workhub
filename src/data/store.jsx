// Data layer. With Supabase settings it reads and writes the shared database and stays live
// for everyone; without them (demo mode) it keeps sample data in this browser.
// The rest of the app only uses useStore().
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { seedData } from './seed'
import { supabase, TABLES, toRow, fromRow } from './supabase'

const KEY = 'uwr-workhub-v3'
const COLLECTIONS = Object.keys(TABLES)
const EMPTY = { members: [], projects: [], tasks: [], trainings: [], content: [], comments: [], attachments: [], activity: [] }
const StoreContext = createContext(null)

const loadLocal = () => {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return { ...EMPTY, ...JSON.parse(raw) }
  } catch { /* ignore corrupt data */ }
  return seedData()
}

const uid = () => Math.random().toString(36).slice(2, 10)
const live = !!supabase
const LOGGED = ['status', 'assigneeId', 'priority', 'type', 'start', 'due', 'title', 'description', 'parentId']
const FIELD_NAME = { assigneeId: 'assignee', parentId: 'epic' }
const makeKey = (name) => (name.trim().split(/\s+/).map((w) => w[0]).join('').replace(/[^A-Za-z0-9]/g, '').toUpperCase() || 'PRJ').slice(0, 5).padEnd(2, 'P')

export function StoreProvider({ children }) {
  const [db, setDb] = useState(() => (live ? EMPTY : loadLocal()))
  const [loading, setLoading] = useState(live)
  const [error, setError] = useState('')
  const [userId, setUserId] = useState(null)
  const [userEmail, setUserEmail] = useState('')

  useEffect(() => {
    if (!live) return
    supabase.auth.getUser().then(({ data }) => { setUserId(data.user?.id ?? null); setUserEmail(data.user?.email ?? '') })
  }, [])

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
      const record = { ...item, id: uid(), createdAt: new Date().toISOString() }
      setDb((prev) => {
        const next = { ...prev }
        if (collection === 'projects') { record.key = (record.key || makeKey(record.name)).toUpperCase(); record.seq = 0 }
        if (collection === 'tasks') {
          const p = prev.projects.find((x) => x.id === record.projectId)
          record.number = (p?.seq ?? 0) + 1
          record.reporterId = record.reporterId || meRef.current
          record.labels = record.labels || []
          next.projects = prev.projects.map((x) => (x.id === record.projectId ? { ...x, seq: record.number } : x))
          next.activity = [...prev.activity, { id: uid(), taskId: record.id, actorId: meRef.current, field: 'created', newValue: record.title, createdAt: record.createdAt }]
        }
        if (collection === 'comments' || collection === 'attachments') record.authorId = meRef.current
        next[collection] = [...prev[collection], record]
        return next
      })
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
      const next = { ...prev, [collection]: prev[collection].map((r) => (r.id === id ? { ...r, ...patch } : r)) }
      if (!live && collection === 'tasks') {
        const old = prev.tasks.find((t) => t.id === id) || {}
        const at = new Date().toISOString()
        const logs = LOGGED.filter((f) => f in patch && String(patch[f] ?? '') !== String(old[f] ?? ''))
          .map((f) => ({ id: uid(), taskId: id, actorId: meRef.current, field: FIELD_NAME[f] || f, oldValue: f === 'description' ? null : old[f], newValue: f === 'description' ? null : patch[f], createdAt: at }))
        next.activity = [...prev.activity, ...logs]
      }
      return next
    })
    if (!live) return
    const { error: e } = await supabase.from(TABLES[collection].table).update(toRow(collection, patch)).eq('id', id)
    if (e) { setError(e.message); setDb((prev) => ({ ...prev, [collection]: before })) }
  }, [])

  const remove = useCallback(async (collection, id) => {
    setDb((prev) => {
      const next = { ...prev, [collection]: prev[collection].filter((r) => r.id !== id) }
      if (collection === 'projects') next.tasks = prev.tasks.filter((t) => t.projectId !== id)
      if (collection === 'tasks') {
        next.tasks = next.tasks.filter((t) => !(t.parentId === id && t.type === 'Subtask')).map((t) => (t.parentId === id ? { ...t, parentId: '' } : t))
        next.comments = prev.comments.filter((c) => c.taskId !== id)
        next.attachments = (prev.attachments || []).filter((a) => a.taskId !== id)
      }
      return next
    })
    if (!live) return
    const { error: e } = await supabase.from(TABLES[collection].table).delete().eq('id', id)
    if (e) { setError(e.message); fetchCollection(collection) }
  }, [fetchCollection])

  const reset = useCallback(() => { if (!live) setDb(seedData()) }, [])

  const me = useMemo(() => {
    if (!live) return db.members[0]?.id ?? null
    const m = db.members.find((x) => x.userId === userId) || db.members.find((x) => x.email && x.email.toLowerCase() === userEmail.toLowerCase())
    return m?.id ?? null
  }, [db.members, userId, userEmail])
  const meRef = useRef(me)
  useEffect(() => { meRef.current = me }, [me])

  const issueKey = useCallback((t) => {
    const p = db.projects.find((x) => x.id === t?.projectId)
    return t ? `${p?.key || '?'}-${t.number || '?'}` : ''
  }, [db.projects])

  const memberName = useCallback(
    (id) => db.members.find((m) => m.id === id)?.name ?? 'Unassigned',
    [db.members],
  )

  const value = useMemo(
    () => ({ ...db, add, update, remove, reset, memberName, issueKey, me, live, loading, error, clearError: () => setError('') }),
    [db, add, update, remove, reset, memberName, issueKey, me, loading, error],
  )
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export const useStore = () => useContext(StoreContext)
