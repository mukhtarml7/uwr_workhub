// Data layer. With Supabase settings it reads and writes the shared database and stays live
// for everyone; without them (demo mode) it keeps sample data in this browser.
// The rest of the app only uses useStore().
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { seedData } from './seed'
import { supabase, TABLES, toRow, fromRow } from './supabase'

const KEY = 'uwr-workhub-v7'
const COLLECTIONS = Object.keys(TABLES)
const EMPTY = { members: [], projects: [], tasks: [], trainings: [], content: [], comments: [], attachments: [], availability: [], courses: [], students: [], enrolments: [], sessions: [], activity: [], dailyReports: [], programs: [], leads: [], targets: [], campaigns: [], mktContent: [], activities: [], websiteLog: [], teamReports: [], teamActions: [], automations: [], notifications: [], meetings: [] }
const StoreContext = createContext(null)

const loadLocal = () => {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const saved = JSON.parse(raw)
      if (!saved.automations) { const s = seedData(); saved.automations = s.automations; saved.notifications = s.notifications }
      if (!saved.meetings) { const s = seedData(); saved.meetings = s.meetings; saved.teamActions = s.teamActions; saved.courses = s.courses }
      return { ...EMPTY, ...saved }
    }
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
    // A table that isn't created yet (new feature, migration pending) just stays empty.
    if (e) { if (!/PGRST205|42P01|does not exist|schema cache/i.test(`${e.code} ${e.message}`)) setError(e.message); return }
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
      if (collection === 'students') { next.enrolments = prev.enrolments.filter((e) => e.studentId !== id); next.sessions = prev.sessions.filter((x) => x.studentId !== id) }
      if (collection === 'enrolments') next.sessions = prev.sessions.filter((x) => x.enrolmentId !== id)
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

  // Remove some rows and add others in one go (used for a trainer's week of availability).
  const bulk = useCallback(async (collection, removeIds, items) => {
    const recs = items.map((it) => ({ ...it, id: uid(), createdAt: new Date().toISOString() }))
    if (!live) {
      setDb((prev) => ({ ...prev, [collection]: [...prev[collection].filter((r) => !removeIds.includes(r.id)), ...recs] }))
      return true
    }
    const t = TABLES[collection].table
    if (removeIds.length) {
      const { error: e } = await supabase.from(t).delete().in('id', removeIds)
      if (e) { setError(e.message); return false }
    }
    if (items.length) {
      const { error: e } = await supabase.from(t).insert(items.map((it) => toRow(collection, it)))
      if (e) { setError(e.message); fetchCollection(collection); return false }
    }
    await fetchCollection(collection)
    return true
  }, [fetchCollection])

  const reset = useCallback(() => { if (!live) setDb(seedData()) }, [])

  const realMe = useMemo(() => {
    if (!live) return db.members[0]?.id ?? null
    const m = db.members.find((x) => x.userId === userId) || db.members.find((x) => x.email && x.email.toLowerCase() === userEmail.toLowerCase())
    return m?.id ?? null
  }, [db.members, userId, userEmail])
  // "Preview as": an admin sees WorkHub as someone else does. Nothing can be changed meanwhile.
  const [previewId, setPreviewIdState] = useState(() => sessionStorage.getItem('wh-preview'))
  const setPreviewId = useCallback((id) => { if (id) sessionStorage.setItem('wh-preview', id); else sessionStorage.removeItem('wh-preview'); setPreviewIdState(id) }, [])
  const realAccess = db.members.find((m) => m.id === realMe)?.access || (live ? 'member' : 'admin')
  const canPreview = realAccess === 'admin'
  const previewing = canPreview && previewId && previewId !== realMe && db.members.some((m) => m.id === previewId) ? previewId : null
  const me = previewing || realMe
  const blocked = useCallback(() => { setError('Preview only: changes are switched off while you look at WorkHub as someone else.'); return null }, [])
  const meRef = useRef(me)
  useEffect(() => { meRef.current = me }, [me])

  const myAccess = db.members.find((m) => m.id === me)?.access || (live || previewing ? 'member' : 'admin')
  const isOps = myAccess === 'admin' || myAccess === 'ops'
  const meRow = db.members.find((m) => m.id === me)
  const amTrainer = myAccess === 'trainer' || !!meRow?.isTrainer
  // Until an owner is recorded (older database), any admin counts as owner.
  const amOwner = db.members.some((m) => m.isOwner) ? !!meRow?.isOwner : myAccess === 'admin'
  const myTeam = meRow?.team || ''
  // Mirrors wh_in_growth: Sales & Marketing pages are for those teams plus admins and ops admins.
  // Shown once the Sales & Marketing tables exist (programs are seeded by the migration).
  const inGrowth = (isOps || myTeam === 'Sales' || myTeam === 'Marketing') && (!live || db.programs.length > 0)
  // Mirrors wh_can_add_issue in the database: the project lead, ops admins and admins add issues;
  // whoever is assigned an issue can add subtasks to it.
  const canAddIssue = useCallback((projectId, parentId, type) => {
    if (isOps) return true
    const p = db.projects.find((x) => x.id === projectId)
    if (p && (!p.ownerId || p.ownerId === me)) return true
    if (type === 'Subtask') return db.tasks.some((t) => t.id === parentId && t.assigneeId === me)
    return false
  }, [isOps, db.projects, db.tasks, me])

  const issueKey = useCallback((t) => {
    const p = db.projects.find((x) => x.id === t?.projectId)
    return t ? `${p?.key || '?'}-${t.number || '?'}` : ''
  }, [db.projects])

  const memberName = useCallback(
    (id) => db.members.find((m) => m.id === id)?.name ?? 'Unassigned',
    [db.members],
  )

  // While previewing, hide what the database would not send this person (it still sends it to the admin).
  const shown = useMemo(() => {
    if (!previewing) return db
    const mine = (r) => r.trainerId === me
    const enrolments = isOps ? db.enrolments : db.enrolments.filter(mine)
    const studentIds = new Set(enrolments.map((e) => e.studentId))
    const meetingSeen = (m) => isOps || (m.teams || []).includes(myTeam) || (m.attendees || []).includes(me)
    const meetings = db.meetings.filter(meetingSeen)
    const meetingIds = new Set(meetings.map((m) => m.id))
    const growth = (rows) => (inGrowth ? rows : [])
    return {
      ...db,
      enrolments,
      students: isOps ? db.students : db.students.filter((x) => studentIds.has(x.id)),
      sessions: isOps ? db.sessions : db.sessions.filter(mine),
      dailyReports: isOps ? db.dailyReports : db.dailyReports.filter((r) => r.memberId === me),
      notifications: db.notifications.filter((n) => n.memberId === me),
      automations: isOps ? db.automations : [],
      leads: growth(db.leads), targets: growth(db.targets), campaigns: growth(db.campaigns), mktContent: growth(db.mktContent),
      activities: growth(db.activities), websiteLog: growth(db.websiteLog), teamReports: growth(db.teamReports),
      meetings,
      teamActions: db.teamActions.filter((a) => inGrowth || a.team === myTeam || a.ownerId === me || meetingIds.has(a.meetingId)),
    }
  }, [previewing, db, me, isOps, myTeam, inGrowth])

  const value = useMemo(
    () => ({
      ...shown, memberName, issueKey, me, myAccess, isOps, amTrainer, amOwner, myTeam, inGrowth, canAddIssue, live, loading, error, clearError: () => setError(''),
      add: previewing ? blocked : add, update: previewing ? blocked : update, remove: previewing ? blocked : remove, bulk: previewing ? blocked : bulk, reset,
      previewing, canPreview, startPreview: setPreviewId, stopPreview: () => setPreviewId(null),
    }),
    [shown, add, update, remove, bulk, reset, memberName, issueKey, me, myAccess, isOps, amTrainer, amOwner, myTeam, inGrowth, canAddIssue, loading, error, previewing, canPreview, blocked, setPreviewId],
  )
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export const useStore = () => useContext(StoreContext)
