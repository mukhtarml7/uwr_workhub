// Data layer. With Supabase settings it reads and writes the shared database and stays live
// for everyone; without them (demo mode) it keeps sample data in this browser.
// The rest of the app only uses useStore().
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { isHead, teamsOf } from './teams'
import { levelOf, maySee, mayWork } from './areas'
import { seedData } from './seed'
import { demoTrialEffects } from './trials'
import { demoRequestEffects } from './requests'
import { toHm, toMin } from './dates'
import { askLists } from './asks'
import { demoBatch } from './batches'
import { demoFollow } from './practices'
import { canRate, demoRatingEffects, ratingSummary } from './performance'
import { isTrainer, takes } from './training'
import { demoImport, demoSpend } from './leadSources'
import { MEDIA_BUCKET, filesOf } from './media'
import { supabase, TABLES, toRow, fromRow } from './supabase'

const KEY = 'uwr-workhub-v7'
const COLLECTIONS = Object.keys(TABLES)
const EMPTY = { members: [], projects: [], tasks: [], trainings: [], content: [], comments: [], attachments: [], availability: [], leave: [], courses: [], students: [], batches: [], enrolments: [], sessions: [], checks: [], ratings: [], trials: [], schoolGroups: [], schoolLogs: [], media: [], asks: [], requests: [], plans: [], planStudents: [], competitions: [], compTeams: [], entries: [], practices: [], activity: [], dailyReports: [], todoLists: [], programs: [], leads: [], leadSheets: [], adSpend: [], targets: [], campaigns: [], mktContent: [], activities: [], websiteLog: [], teamReports: [], teamActions: [], automations: [], notifications: [], meetings: [] }
const StoreContext = createContext(null)

const loadLocal = () => {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const saved = JSON.parse(raw)
      if (!saved.automations) { const s = seedData(); saved.automations = s.automations; saved.notifications = s.notifications }
      if (!saved.meetings) { const s = seedData(); saved.meetings = s.meetings; saved.teamActions = s.teamActions; saved.courses = s.courses }
      if (!saved.trials) saved.trials = seedData().trials
      if (!saved.schoolGroups) { const s = seedData(); Object.assign(saved, { schoolGroups: s.schoolGroups, schoolLogs: s.schoolLogs, media: s.media }) }
      if (!saved.leadSheets) { const s = seedData(); Object.assign(saved, { leadSheets: s.leadSheets, adSpend: s.adSpend, leads: s.leads }) }
      if (!saved.batches) saved.batches = []
      if (!saved.ratings) { const s = seedData(); Object.assign(saved, { ratings: s.ratings, checks: s.checks }) }
      if (!saved.leave) saved.leave = seedData().leave
      if (!saved.asks) saved.asks = seedData().asks
      if (!saved.requests) saved.requests = seedData().requests
      if (!saved.plans) { const s = seedData(); Object.assign(saved, { plans: s.plans, planStudents: s.planStudents, competitions: s.competitions, compTeams: s.compTeams, entries: s.entries }) }
      if (!saved.practices) saved.practices = []
      if (!saved.todoLists) { const s = seedData(); saved.todoLists = s.todoLists; saved.dailyReports = s.dailyReports; saved.members = saved.members.map((m) => { const x = s.members.find((y) => y.id === m.id); return { ...m, managerId: m.managerId ?? x?.managerId ?? '', alsoTeams: m.alsoTeams ?? x?.alsoTeams ?? [] } }) }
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

  const dbRef = useRef(db)
  useEffect(() => { dbRef.current = db }, [db])

  // Demo mode: save to the browser.
  useEffect(() => {
    if (!live) localStorage.setItem(KEY, JSON.stringify(db))
  }, [db])

  const fetchCollection = useCallback(async (collection) => {
    // A thousand rows at a time: the server never sends more in one go, and the newest leads would be the ones left out.
    let data = [], e = null
    for (;;) {
      const page = await supabase.from(TABLES[collection].table).select('*').order('created_at').order('id').range(data.length, data.length + 999)
      e = page.error
      if (e) break
      data = data.concat(page.data)
      if (page.data.length < 1000) break
    }
    // A table that isn't created yet (new feature, migration pending) just stays empty.
    if (e) { if (!/PGRST205|42P01|does not exist|schema cache/i.test(`${e.code} ${e.message}`)) setError(e.message); return }
    setDb((prev) => ({ ...prev, [collection]: data.map((r) => fromRow(collection, r)) }))
  }, [])

  // Live mode: load everything, then refresh a table whenever anyone changes it.
  useEffect(() => {
    if (!live) return undefined
    Promise.all(COLLECTIONS.map(fetchCollection)).finally(() => setLoading(false))
    const channel = supabase.channel('workhub')
    // A sheet brings in many rows at once, each with its own notice: read the table once when they have stopped.
    const waiting = {}
    COLLECTIONS.forEach((c) => {
      channel.on('postgres_changes', { event: '*', schema: 'public', table: TABLES[c].table }, () => { clearTimeout(waiting[c]); waiting[c] = setTimeout(() => fetchCollection(c), 250) })
    })
    // After a lost connection (the laptop slept), the changes made meanwhile were never announced: read everything once more.
    let joined = false
    channel.subscribe((status) => {
      if (status !== 'SUBSCRIBED') return
      if (joined) COLLECTIONS.forEach(fetchCollection)
      joined = true
    })
    return () => { Object.values(waiting).forEach(clearTimeout); supabase.removeChannel(channel) }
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
        if (['comments', 'attachments', 'media'].includes(collection)) record.authorId = meRef.current
        if (collection === 'schoolLogs') record.trainerId = record.trainerId || meRef.current
        if (collection === 'trials') record.requestedBy = meRef.current
        if (collection === 'practices') { record.createdBy = meRef.current; record.markedBy = Object.keys(record.attendance || {}).length ? meRef.current : '' }
        if (collection === 'asks') {
          record.fromId = meRef.current
          next.notifications = [...prev.notifications, { id: uid(), memberId: record.memberId, title: `New to-do from ${prev.members.find((m) => m.id === record.fromId)?.name}: ${record.title}`, body: '', link: `/daily?show=${record.id}`, automationId: '', createdAt: record.createdAt }]
        }
        if (collection === 'requests') record.memberId = meRef.current
        if (collection === 'checks') { record.byId = meRef.current; next.notifications = [...prev.notifications, { id: uid(), memberId: record.memberId, title: `Your weekly check is in: ${record.work} of 5`, body: record.note, link: `/performance?show=${record.id}`, automationId: '', createdAt: record.createdAt }] }
        next[collection] = [...prev[collection], record]
        return collection === 'requests' ? demoRequestEffects(next, record, null, uid) : next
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
      if (!live && collection === 'sessions' && ['date', 'start', 'trainerId'].some((k) => k in patch && patch[k] !== before.find((r) => r.id === id)?.[k])) next.sessions = next.sessions.map((r) => (r.id === id ? { ...r, batchId: '', coTrainerIds: [] } : r))
      if (!live && collection === 'practices' && patch.attendance) next.practices = next.practices.map((r) => (r.id === id ? { ...r, markedBy: meRef.current } : r))
      if (!live && collection === 'batches') return demoFollow(next, before.find((r) => r.id === id))
      // The live database does this with triggers (supabase/v25_trials.sql, v32_requests.sql).
      if (!live && collection === 'requests') return demoRequestEffects(next, next.requests.find((r) => r.id === id), prev.requests.find((r) => r.id === id), uid)
      if (!live && ['sessions', 'trainings', 'schoolGroups', 'projects'].includes(collection)) return demoRatingEffects(next, collection, prev[collection].find((r) => r.id === id), uid)
      return !live && ['trials', 'leads'].includes(collection) ? demoTrialEffects(next, collection, prev[collection].find((r) => r.id === id), uid) : next
    })
    if (!live) return true
    const { error: e } = await supabase.from(TABLES[collection].table).update(toRow(collection, patch)).eq('id', id)
    if (e) { setError(e.message); setDb((prev) => ({ ...prev, [collection]: before })) }
    return !e
  }, [])

  const remove = useCallback(async (collection, id) => {
    // The photos and files that go with it. A person can only remove files while they can still open what the files belong to, so their own go first.
    const files = filesOf(dbRef.current, collection, id)
    const clear = () => (live && files.length ? supabase.storage.from(MEDIA_BUCKET).remove(files.map((f) => f.path)) : null)
    if (['media', 'schoolLogs'].includes(collection)) await clear()
    setDb((prev) => {
      const next = { ...prev, [collection]: prev[collection].filter((r) => r.id !== id) }
      if (collection === 'projects') next.tasks = prev.tasks.filter((t) => t.projectId !== id)
      if (collection === 'students') { next.enrolments = prev.enrolments.filter((e) => e.studentId !== id); next.sessions = prev.sessions.filter((x) => x.studentId !== id); next.planStudents = prev.planStudents.filter((x) => x.studentId !== id); next.entries = prev.entries.filter((x) => x.studentId !== id) }
      if (collection === 'schoolGroups') { next.schoolLogs = prev.schoolLogs.filter((x) => x.groupId !== id); next.media = prev.media.filter((x) => x.groupId !== id) }
      if (collection === 'competitions') { next.compTeams = prev.compTeams.filter((x) => x.competitionId !== id); next.entries = prev.entries.filter((x) => x.competitionId !== id); next.practices = prev.practices.filter((x) => x.competitionId !== id); next.batches = prev.batches.filter((x) => x.competitionId !== id) }
      if (collection === 'compTeams') next.entries = prev.entries.map((x) => (x.teamId === id ? { ...x, teamId: '' } : x))
      if (collection === 'batches') ['enrolments', 'entries'].forEach((c) => { next[c] = prev[c].map((x) => (x.batchId === id ? { ...x, batchId: '' } : x)) })
      if (collection === 'enrolments') next.sessions = prev.sessions.filter((x) => x.enrolmentId !== id)
      if (collection === 'tasks') {
        next.tasks = next.tasks.filter((t) => !(t.parentId === id && t.type === 'Subtask')).map((t) => (t.parentId === id ? { ...t, parentId: '' } : t))
        next.comments = prev.comments.filter((c) => c.taskId !== id)
        next.attachments = (prev.attachments || []).filter((a) => a.taskId !== id)
      }
      return next
    })
    if (!live) return true
    const { error: e } = await supabase.from(TABLES[collection].table).delete().eq('id', id)
    if (e) { setError(e.message); fetchCollection(collection); if (collection === 'enrolments') fetchCollection('sessions') } else if (!['media', 'schoolLogs'].includes(collection)) await clear()
    return !e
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

  // Many rows at once, from a spreadsheet view. Returns how many could not be saved.
  const updateMany = useCallback(async (collection, items) => {
    if (!live) { for (const { id, patch } of items) await update(collection, id, patch); return 0 }
    const patches = new Map(items.map((x) => [x.id, x.patch])), queue = [...items]
    let failed = 0
    setDb((prev) => ({ ...prev, [collection]: prev[collection].map((r) => (patches.has(r.id) ? { ...r, ...patches.get(r.id) } : r)) }))
    await Promise.all(Array.from({ length: 6 }, async () => {
      for (let x = queue.shift(); x; x = queue.shift()) {
        const { data, error: e } = await supabase.from(TABLES[collection].table).update(toRow(collection, x.patch)).eq('id', x.id).select('id')
        if (e || !data.length) { failed++; if (e) setError(e.message) }
      }
    }))
    await fetchCollection(collection)
    return failed
  }, [update, fetchCollection])

  // Rows of a lead sheet, and a week of ad spend: the database checks them and leaves out what it already has (supabase/v34_lead_sources.sql).
  const importLeads = useCallback(async (sheetId, rows) => {
    if (!live) { const done = {}; setDb((prev) => { const [next, r] = demoImport(prev, sheetId, rows, uid); Object.assign(done, r); return next }); await new Promise((ok) => setTimeout(ok)); return done }
    const { data, error: e } = await supabase.rpc('wh_import_leads', { p_sheet: sheetId, p_rows: rows })
    if (e) throw new Error(e.message)
    await Promise.all([fetchCollection('leads'), fetchCollection('leadSheets')])
    return data
  }, [fetchCollection])
  const saveSpend = useCallback(async (rows) => {
    if (!live) { setDb((prev) => demoSpend(prev, rows, uid)); return true }
    const { error: e } = await supabase.rpc('wh_save_ad_spend', { p_rows: rows.map((r) => toRow('adSpend', r)) })
    if (e) throw new Error(e.message)
    await fetchCollection('adSpend')
    return true
  }, [fetchCollection])

  // The rest of a course with another class length (a plan from data/classLength.js): saved in one step, with one alert for each trainer.
  const setClassLength = useCallback(async (enrolmentId, plan, cancelSurplus) => {
    const lengths = [...plan.changes, ...(cancelSurplus ? [] : plan.surplus)], cancel = cancelSurplus ? plan.surplus.map((x) => x.s.id) : []
    if (live) {
      const { error: e } = await supabase.rpc('wh_set_class_length', { p_enrolment: enrolmentId, p_minutes: plan.each, p_hours: plan.total, p_planned: plan.planned, p_lengths: lengths.map((x) => ({ id: x.s.id, minutes: x.minutes })), p_cancel: cancel })
      if (e) { setError(e.message); return e.message }
      await Promise.all([fetchCollection('enrolments'), fetchCollection('sessions')])
      return ''
    }
    setDb((prev) => ({
      ...prev,
      enrolments: prev.enrolments.map((e) => (e.id === enrolmentId ? { ...e, classMinutes: plan.each, courseHours: plan.total, sessionsPlanned: plan.planned } : e)),
      sessions: prev.sessions.map((s) => {
        const to = lengths.find((x) => x.s.id === s.id)
        return cancel.includes(s.id) ? { ...s, status: 'Cancelled' } : to ? { ...s, end: toHm(toMin(s.start) + to.minutes) } : s
      }),
    }))
    return ''
  }, [fetchCollection])

  // Batches (supabase/v36_batches.sql): the whole group is changed in one step. Gives { result } or { error }.
  const batchAction = useCallback(async (action, args) => {
    if (!live) {
      try { const [next, result] = demoBatch(dbRef.current, action, args, uid); setDb(next); return { result } } catch (e) { return { error: e.message } }
    }
    const { data, error: e } = await supabase.rpc(`wh_batch_${action}`, args)
    if (e) return { error: e.message }
    await Promise.all((action === 'enter' ? ['batches', 'entries'] : ['batches', 'enrolments', 'sessions']).map(fetchCollection))
    return { result: data }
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
  // leadsTrainer: this person is the manager of a trainer, so the Performance page is theirs too.
  const meRow = useMemo(() => { const m = db.members.find((x) => x.id === me); return m && { ...m, leadsTrainer: db.members.some((x) => x.managerId === m.id && isTrainer(x)) } }, [db.members, me])
  const amTrainer = myAccess === 'trainer' || !!meRow?.isTrainer
  // Until an owner is recorded (older database), any admin counts as owner.
  const amOwner = db.members.some((m) => m.isOwner) ? !!meRow?.isOwner : myAccess === 'admin'
  const myTeam = meRow?.team || ''
  // The main team first, then the others this person also works on. Mirrors wh_my_teams.
  const myTeams = useMemo(() => teamsOf(meRow), [meRow])
  // My level in each area, set by the owner on the Access page. Mirrors wh_area, wh_sees (may read everything),
  // wh_manages (may add and change everything) and wh_leads_area (in charge: may delete).
  const { level, sees, can, heads } = useMemo(() => {
    const row = meRow || { access: myAccess }, level = (area) => levelOf(row, area)
    return { level, sees: (area) => maySee(level(area)), can: (area) => mayWork(level(area)), heads: (area) => level(area) === 'manage' }
  }, [meRow, myAccess])
  const isContent = can('content')
  // Mirrors wh_in_growth: anyone who works in Sales or Marketing.
  // Shown once the Sales & Marketing tables exist (programs are seeded by the migration).
  const inGrowth = (can('sales') || can('marketing')) && (!live || db.programs.length > 0)
  // Whether I may change a row (or add one, without a row) in Sales and Marketing, where every table opens in the same form.
  const mayEdit = useCallback((collection, row) => {
    const mine = (area, col = 'ownerId') => can(area) || (level(area) === 'own' && (!row || row[col] === me))
    if (collection === 'leads') return mine('sales')
    if (collection === 'mktContent' || collection === 'activities') return mine('marketing')
    if (collection === 'websiteLog') return mine('marketing', 'doneBy')
    if (['campaigns', 'leadSheets', 'adSpend'].includes(collection)) return can('marketing')
    if (collection === 'teamActions') return can('sales') || can('marketing') || myTeams.includes(row?.team) || row?.ownerId === me
    return can('sales') || can('marketing') // targets and weekly reports
  }, [can, level, me, myTeams])
  // Mirrors wh_may_change_task.
  const mayChangeTask = useCallback((t) => {
    if (can('projects') || (me && (t.assigneeId === me || t.reporterId === me))) return true
    const p = db.projects.find((x) => x.id === t.projectId), parent = db.tasks.find((x) => x.id === t.parentId)
    return !!p && (!p.ownerId || p.ownerId === me) || (parent?.type !== 'Epic' && !!me && parent?.assigneeId === me)
  }, [can, db.projects, db.tasks, me])
  // Mirrors wh_can_add_issue in the database: the project lead, ops admins and admins add issues;
  // whoever is assigned an issue can add subtasks to it.
  const canAddIssue = useCallback((projectId, parentId, type) => {
    if (can('projects')) return true
    const p = db.projects.find((x) => x.id === projectId)
    if (p && (!p.ownerId || p.ownerId === me)) return true
    if (type === 'Subtask') return db.tasks.some((t) => t.id === parentId && t.assigneeId === me)
    return false
  }, [can, db.projects, db.tasks, me])

  const issueKey = useCallback((t) => {
    const p = db.projects.find((x) => x.id === t?.projectId)
    return t ? `${p?.key || '?'}-${t.number || '?'}` : ''
  }, [db.projects])

  const memberName = useCallback(
    (id) => db.members.find((m) => m.id === id)?.name ?? 'Unassigned',
    [db.members],
  )

  // Mirrors wh_sees_day: whose to-dos and daily reports I can read. Nobody reads the owner's.
  const seesDay = useCallback((id) => {
    const m = db.members.find((x) => x.id === id)
    return id === me || (!!m && !m.isOwner && (amOwner || m.managerId === me || (['Sales', 'Marketing'].includes(meRow?.team) && isHead(meRow) && !isHead(m) && (m.alsoTeams || []).includes(meRow.team))))
  }, [db.members, me, meRow, amOwner])

  // Mirrors wh_can_rate: whose weekly check I write, and whose ratings I read.
  const rates = useCallback((id) => canRate(meRow, db.members.find((m) => m.id === id)), [db.members, meRow])

  // While previewing, hide what the database would not send this person (it still sends it to the admin).
  const shown = useMemo(() => {
    if (!previewing) return live ? db : { ...db, todoLists: db.todoLists.filter((t) => seesDay(t.memberId)), asks: db.asks.filter((a) => a.fromId === me || seesDay(a.memberId)), dailyReports: db.dailyReports.filter((r) => seesDay(r.memberId)) }
    const mine = (r) => takes(r, me)
    const myBatches = new Set(db.batches.filter(mine).map((b) => b.id)), myPractices = db.practices.filter((p) => mine(p) && p.status !== 'Cancelled')
    const classes = sees('classes'), records = classes || sees('yearlong'), everyone = records || can('competitions')
    const enrolments = records ? db.enrolments : db.enrolments.filter((e) => mine(e) || myBatches.has(e.batchId))
    // Mirrors wh_can_see_student: my own students, and the ones I coach or train for a competition.
    const coached = db.entries.filter((e) => e.status !== 'Withdrawn' && (myBatches.has(e.batchId) || myPractices.some((p) => p.competitionId === e.competitionId && (p.batchId ? p.batchId === e.batchId : !p.teamId || p.teamId === e.teamId)) || db.competitions.find((c) => c.id === e.competitionId)?.coachId === me || db.compTeams.find((t) => t.id === e.teamId)?.coachId === me))
    const studentIds = new Set([...enrolments, ...coached].map((e) => e.studentId))
    const ofMine = (rows) => (everyone ? rows : rows.filter((r) => studentIds.has(r.studentId)))
    const groups = sees('schools') ? db.schoolGroups : db.schoolGroups.filter((g) => g.trainerIds.includes(me)), groupIds = new Set(groups.map((g) => g.id))
    const schoolLogs = db.schoolLogs.filter((l) => groupIds.has(l.groupId)), logIds = new Set(schoolLogs.map((l) => l.id))
    const sessionsSeen = records ? db.sessions : db.sessions.filter(mine), sessionIds = new Set(sessionsSeen.map((s) => s.id))
    const meetingSeen = (m) => isOps || (m.teams || []).some((t) => myTeams.includes(t)) || (m.attendees || []).includes(me)
    const meetings = db.meetings.filter(meetingSeen)
    const meetingIds = new Set(meetings.map((m) => m.id))
    const growth = (rows) => (sees('sales') || sees('marketing') ? rows : [])
    const only = (area, rows, col) => (sees(area) ? rows : col && level(area) === 'own' ? rows.filter((r) => r[col] === me) : [])
    const leadRows = only('sales', db.leads, 'ownerId'), leadIds = new Set(leadRows.map((l) => l.id))
    // Mirrors wh_my_projects and wh_my_courses.
    const onTask = (t) => t.assigneeId === me || t.reporterId === me
    const myProjects = new Set([...db.projects.filter((p) => p.ownerId === me).map((p) => p.id), ...db.tasks.filter(onTask).map((t) => t.projectId)])
    const tasksSeen = sees('projects') ? db.tasks : db.tasks.filter((t) => onTask(t) || myProjects.has(t.projectId)), taskIds = new Set(tasksSeen.map((t) => t.id))
    const taught = new Set([...db.enrolments.filter(mine).map((e) => e.courseId), ...db.trials.filter(mine).flatMap((t) => [t.courseId, t.fitCourseId])])
    const onTasks = (rows) => rows.filter((r) => taskIds.has(r.taskId))
    return {
      ...db,
      enrolments,
      leave: classes ? db.leave : db.leave.filter((l) => l.memberId === me),
      students: everyone ? db.students : db.students.filter((x) => studentIds.has(x.id)),
      planStudents: ofMine(db.planStudents), entries: ofMine(db.entries),
      sessions: sessionsSeen, batches: everyone ? db.batches : db.batches.filter((b) => mine(b) || sessionsSeen.some((s) => s.batchId === b.id)), schoolGroups: groups, schoolLogs,
      media: db.media.filter((x) => sessionIds.has(x.sessionId) || logIds.has(x.logId) || groupIds.has(x.groupId)),
      trials: classes || sees('sales') ? db.trials : db.trials.filter((t) => mine(t) || leadIds.has(t.leadId)),
      dailyReports: db.dailyReports.filter((r) => seesDay(r.memberId)),
      todoLists: db.todoLists.filter((t) => seesDay(t.memberId)),
      asks: db.asks.filter((a) => a.fromId === me || seesDay(a.memberId)),
      checks: db.checks.filter((c) => c.memberId === me || rates(c.memberId)), ratings: db.ratings.filter((r) => !r.trainerIds.includes(me) && r.trainerIds.some(rates)),
      requests: db.requests.filter((r) => r.memberId === me),
      notifications: db.notifications.filter((n) => n.memberId === me),
      automations: isOps ? db.automations : [],
      leads: leadRows, leadSheets: growth(db.leadSheets), adSpend: growth(db.adSpend), targets: growth(db.targets), campaigns: only('marketing', db.campaigns), mktContent: only('marketing', db.mktContent, 'ownerId'),
      activities: only('marketing', db.activities, 'ownerId'), websiteLog: only('marketing', db.websiteLog, 'doneBy'), teamReports: growth(db.teamReports),
      projects: sees('projects') ? db.projects : db.projects.filter((p) => myProjects.has(p.id)), tasks: tasksSeen,
      comments: onTasks(db.comments), attachments: onTasks(db.attachments), activity: onTasks(db.activity),
      courses: classes || ['courses', 'yearlong'].some(sees) || ['sales', 'marketing'].some((a) => level(a) !== 'none') ? db.courses : db.courses.filter((c) => taught.has(c.id)),
      trainings: sees('workshops') ? db.trainings : db.trainings.filter(mine),
      content: sees('content') ? db.content : db.content.filter((c) => c.ownerId === me || c.reviewerId === me),
      practices: classes || can('competitions') ? db.practices : db.practices.filter((p) => mine(p) || myBatches.has(p.batchId) || db.competitions.some((c) => c.id === p.competitionId && c.coachId === me) || db.compTeams.some((t) => t.id === p.teamId && t.coachId === me)),
      competitions: sees('competitions') ? db.competitions : db.competitions.filter((c) => c.coachId === me || myPractices.some((p) => p.competitionId === c.id) || db.batches.some((b) => b.competitionId === c.id && myBatches.has(b.id))), compTeams: sees('competitions') ? db.compTeams : db.compTeams.filter((t) => t.coachId === me),
      meetings,
      teamActions: db.teamActions.filter((a) => inGrowth || myTeams.includes(a.team) || a.ownerId === me || meetingIds.has(a.meetingId)),
    }
  }, [previewing, db, live, me, isOps, can, sees, level, myTeams, inGrowth, seesDay, rates])
  // What a trainer reads about themselves. In a preview it comes from the owner's rows.
  const ratingsOf = useCallback((id) => ratingSummary(db.ratings, id), [db.ratings])

  // Everything that counts for a day: people's own lists plus the to-dos given to them.
  const dayLists = useMemo(() => [...shown.todoLists, ...askLists(shown.asks)], [shown.todoLists, shown.asks])

  const value = useMemo(
    () => ({
      ...shown, dayLists, memberName, issueKey, me, myself: meRow, can, sees, heads, level, mayEdit, mayChangeTask, myAccess, isOps, isContent, amTrainer, amOwner, myTeam, myTeams, inGrowth, canAddIssue, seesDay, rates, ratingsOf, demoDb: live ? null : db, live, loading, error, clearError: () => setError(''),
      add: previewing ? blocked : add, update: previewing ? blocked : update, remove: previewing ? blocked : remove, bulk: previewing ? blocked : bulk, updateMany: previewing ? blocked : updateMany, importLeads: previewing ? blocked : importLeads, saveSpend: previewing ? blocked : saveSpend, setClassLength: previewing ? blocked : setClassLength, batchAction: previewing ? async () => { blocked(); return { error: 'Preview only: nothing can be changed.' } } : batchAction, refetch: fetchCollection, reset,
      previewing, canPreview, startPreview: setPreviewId, stopPreview: () => setPreviewId(null),
    }),
    [shown, db, dayLists, add, update, remove, bulk, updateMany, importLeads, saveSpend, setClassLength, batchAction, fetchCollection, reset, memberName, issueKey, me, meRow, can, sees, heads, level, mayEdit, mayChangeTask, myAccess, isOps, isContent, amTrainer, amOwner, myTeam, myTeams, inGrowth, canAddIssue, seesDay, rates, ratingsOf, loading, error, previewing, canPreview, blocked, setPreviewId],
  )
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export const useStore = () => useContext(StoreContext)
