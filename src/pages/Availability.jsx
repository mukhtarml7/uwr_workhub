// Trainers mark when they are free each week; ops admins see everyone's week and find a free trainer.
import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Copy, Eraser, Save, Search, Check } from 'lucide-react'
import { useStore } from '../data/store'
import { Avatar, PageHeader, Pills } from '../components/ui'
import { mondayOf, addDaysIso, DAY_NAMES, toMin, toHm, fmtDate } from '../data/dates'

const FROM = 7 * 60, TO = 21 * 60, STEP = 30
const SLOTS = Array.from({ length: (TO - FROM) / STEP }, (_, i) => FROM + i * STEP)
const key = (day, slot) => `${day}-${slot}`

// Selected cells -> merged time ranges per day.
const toRanges = (cells) => {
  const out = []
  for (let day = 0; day < 7; day++) {
    let start = null
    SLOTS.forEach((s, i) => {
      const on = cells.has(key(day, s))
      if (on && start === null) start = s
      const last = i === SLOTS.length - 1
      if (start !== null && (!on || last)) { out.push({ day, start: toHm(start), end: toHm(on && last ? s + STEP : s) }); start = null }
    })
  }
  return out
}
const toCells = (rows) => {
  const set = new Set()
  rows.forEach((r) => { for (let m = toMin(r.start); m < toMin(r.end); m += STEP) if (m >= FROM && m < TO) set.add(key(r.day, m)) })
  return set
}
const hours = (rows) => rows.reduce((n, r) => n + (toMin(r.end) - toMin(r.start)) / 60, 0)
export { isTrainer } from '../data/training'
import { isTrainer } from '../data/training'

function WeekNav({ week, setWeek }) {
  const thisWeek = mondayOf()
  return (
    <div className="flex items-center gap-1">
      <button className="btn-ghost p-2" onClick={() => setWeek(addDaysIso(week, -7))} aria-label="Previous week"><ChevronLeft size={16} /></button>
      <span className="w-44 text-center text-sm font-medium">{fmtDate(week)} – {fmtDate(addDaysIso(week, 6))}</span>
      <button className="btn-ghost p-2" onClick={() => setWeek(addDaysIso(week, 7))} aria-label="Next week"><ChevronRight size={16} /></button>
      {week !== thisWeek && <button className="btn-ghost h-8 px-2 text-xs" onClick={() => setWeek(thisWeek)}>This week</button>}
    </div>
  )
}

function MyWeek({ week, memberId }) {
  const { availability, bulk, memberName } = useStore()
  const saved = useMemo(() => availability.filter((a) => a.memberId === memberId && a.weekStart === week), [availability, memberId, week])
  const [cells, setCells] = useState(() => toCells(saved))
  const [dirty, setDirty] = useState(false)
  const [done, setDone] = useState(false)
  const paint = useRef(null)

  useEffect(() => { setCells(toCells(saved)); setDirty(false) }, [saved]) // eslint-disable-line react-hooks/set-state-in-effect
  useEffect(() => { const up = () => { paint.current = null }; window.addEventListener('mouseup', up); return () => window.removeEventListener('mouseup', up) }, [])

  const setCell = (k, on) => setCells((c) => { const n = new Set(c); if (on) n.add(k); else n.delete(k); return n })
  const down = (k) => { paint.current = !cells.has(k); setCell(k, paint.current); setDirty(true) }
  const enter = (k) => { if (paint.current !== null) { setCell(k, paint.current); setDirty(true) } }
  // One tab stop for the whole grid: arrows move, Space or Enter marks a half hour.
  const [at, setAt] = useState({ day: 0, slot: 0 })
  const moveCell = (e, k) => {
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); setCell(k, !cells.has(k)); setDirty(true); return }
    const step = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key]
    if (!step) return
    e.preventDefault()
    document.querySelector(`[data-cell="${at.day + step[0]}-${at.slot + step[1]}"]`)?.focus()
  }
  const toggleDay = (day) => { const all = SLOTS.every((s) => cells.has(key(day, s))); setCells((c) => { const n = new Set(c); SLOTS.forEach((s) => (all ? n.delete(key(day, s)) : n.add(key(day, s)))); return n }); setDirty(true) }

  const copyLast = () => {
    const prev = availability.filter((a) => a.memberId === memberId && a.weekStart === addDaysIso(week, -7))
    setCells(toCells(prev)); setDirty(true)
  }
  const save = async () => {
    const items = toRanges(cells).map((r) => ({ ...r, memberId, weekStart: week, note: '' }))
    const ok = await bulk('availability', saved.map((a) => a.id), items)
    if (ok) { setDirty(false); setDone(true); setTimeout(() => setDone(false), 2000) }
  }
  const ranges = toRanges(cells)

  return (
    <div className="panel p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-zinc-400">
          {saved.length ? <>Saved for {memberName(memberId)}: <b className="text-zinc-200">{hours(saved)} hours</b> free this week.</> : <>Nothing saved for this week yet. <span className="sm:hidden">Tap each half hour when you’re free, or a day’s name for the whole day.</span><span className="max-sm:hidden">Click or drag to mark when you’re free. With the keyboard, use the arrows and Space.</span></>}
          {dirty && <span className="ml-2 text-amber-400">Unsaved changes ({hours(ranges)} h)</span>}
        </p>
        <div className="flex flex-wrap gap-2">
          <button className="btn-ghost h-8 border border-white/10 px-3 text-xs" onClick={copyLast}><Copy size={13} /> Copy last week</button>
          <button className="btn-ghost h-8 border border-white/10 px-3 text-xs" onClick={() => { setCells(new Set()); setDirty(true) }}><Eraser size={13} /> Clear</button>
          <button className="btn-primary h-8 px-3 text-xs" disabled={!dirty} onClick={save}>{done ? <Check size={13} /> : <Save size={13} />} {done ? 'Saved' : 'Save week'}</button>
        </div>
      </div>
      <div className="select-none overflow-x-auto">
        <div className="grid grid-cols-[2.5rem_repeat(7,minmax(0,1fr))] sm:min-w-[640px] sm:grid-cols-[3.5rem_repeat(7,minmax(0,1fr))]">
          <div />
          {DAY_NAMES.map((d, i) => (
            <button key={d} onClick={() => toggleDay(i)} title="Toggle whole day" className="pb-2 text-center text-xs font-medium text-zinc-400 hover:text-zinc-100">
              {d}<span className="block text-[11px] font-normal text-zinc-500">{fmtDate(addDaysIso(week, i))}</span>
            </button>
          ))}
          {SLOTS.map((s) => (
            <div key={s} className="contents">
              <div className="pr-2 text-right text-[10px] leading-6 max-sm:pr-1 text-zinc-500">{s % 60 === 0 ? toHm(s) : ''}</div>
              {DAY_NAMES.map((_, day) => {
                const k = key(day, s), on = cells.has(k)
                return (
                  <button key={k} type="button" data-cell={`${day}-${SLOTS.indexOf(s)}`} tabIndex={at.day === day && at.slot === SLOTS.indexOf(s) ? 0 : -1}
                    aria-pressed={on} aria-label={`${DAY_NAMES[day]} ${toHm(s)}, free`}
                    onFocus={() => setAt({ day, slot: SLOTS.indexOf(s) })} onKeyDown={(e) => moveCell(e, k)}
                    onMouseDown={() => down(k)} onMouseEnter={() => enter(k)}
                    className={`h-6 max-sm:h-7 focus-visible:relative focus-visible:z-10 cursor-pointer border-l border-white/[0.06] ${s % 60 === 0 ? 'border-t border-t-white/[0.08]' : ''} ${on ? 'bg-emerald-500/70 hover:bg-emerald-500' : 'hover:bg-brand-500/15'}`} />
                )
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function TeamWeek({ week, onEdit }) {
  const { availability, members } = useStore()
  const rows = availability.filter((a) => a.weekStart === week)
  const people = members.filter((m) => isTrainer(m) || rows.some((r) => r.memberId === m.id))
  const [q, setQ] = useState({ day: 0, from: '09:00', to: '11:00' })
  const free = people.filter((m) => rows.some((r) => r.memberId === m.id && r.day === Number(q.day) && toMin(r.start) <= toMin(q.from) && toMin(r.end) >= toMin(q.to)))
  const submitted = people.filter((m) => rows.some((r) => r.memberId === m.id)).length

  return (
    <div className="space-y-4">
      <div className="panel flex flex-wrap items-end gap-3 p-4">
        <div className="max-sm:w-full"><label className="label" htmlFor="av-day">Day</label><select id="av-day" className="input h-9 w-40 max-sm:w-full" value={q.day} onChange={(e) => setQ({ ...q, day: e.target.value })}>{DAY_NAMES.map((d, i) => <option key={d} value={i}>{d} {fmtDate(addDaysIso(week, i))}</option>)}</select></div>
        <div><label className="label" htmlFor="av-from">From</label><input id="av-from" type="time" step="1800" className="input h-9 w-32" value={q.from} onChange={(e) => setQ({ ...q, from: e.target.value })} /></div>
        <div><label className="label" htmlFor="av-to">To</label><input id="av-to" type="time" step="1800" className="input h-9 w-32" value={q.to} onChange={(e) => setQ({ ...q, to: e.target.value })} /></div>
        <div className="min-w-0 flex-1 max-sm:basis-full">
          <p className="label flex items-center gap-1"><Search size={12} /> Free for the whole slot</p>
          <div className="flex min-h-9 flex-wrap items-center gap-2">
            {free.length ? free.map((m) => <span key={m.id} className="flex items-center gap-1.5 rounded-full bg-emerald-500/15 py-0.5 pl-0.5 pr-2.5 text-xs font-medium text-emerald-400"><Avatar name={m.name} size="h-5 w-5" />{m.name}</span>)
              : <span className="text-sm text-zinc-500">No one is free then.</span>}
          </div>
        </div>
      </div>
      <div className="panel overflow-x-auto">
        <table className="stack-table w-full min-w-[760px] text-sm">
          <thead><tr className="border-b border-white/[0.06] text-left text-xs text-zinc-500">
            <th className="px-4 py-2.5 font-medium">Trainer ({submitted} of {people.length} sent)</th>
            {DAY_NAMES.map((d, i) => <th key={d} className="px-2 py-2.5 font-medium">{d} <span className="font-normal">{Number(addDaysIso(week, i).slice(8))}</span></th>)}
            <th className="px-3 py-2.5 text-right font-medium">Hours</th>
          </tr></thead>
          <tbody>
            {people.map((m) => {
              const mine = rows.filter((r) => r.memberId === m.id)
              return (
                <tr key={m.id} className="border-b border-white/[0.04] last:border-0">
                  <td className="stack-main px-4 py-2.5">
                    <button disabled={!onEdit} onClick={() => onEdit(m.id)} className="flex items-center gap-2 text-left hover:text-brand-400" title={onEdit ? 'Edit this week' : undefined}>
                      <Avatar name={m.name} size="h-6 w-6" /><span className="font-medium">{m.name}</span>
                      {!mine.length && <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-400">Not submitted</span>}
                    </button>
                  </td>
                  {DAY_NAMES.map((_, day) => (
                    <td key={day} data-label={`${DAY_NAMES[day]} ${fmtDate(addDaysIso(week, day))}`} className="px-2 py-2.5 align-top">
                      {mine.filter((r) => r.day === day).sort((a, b) => a.start.localeCompare(b.start)).map((r) => (
                        <span key={r.id} className="mb-1 block w-fit rounded bg-emerald-500/15 px-1.5 py-0.5 text-[11px] text-emerald-400">{r.start}–{r.end}</span>
                      ))}
                    </td>
                  ))}
                  <td data-label="Hours" className="px-3 py-2.5 text-right tabular-nums text-zinc-400">{hours(mine) || '—'}</td>
                </tr>
              )
            })}
            {!people.length && <tr><td colSpan={9} className="px-4 py-8 text-center text-sm text-zinc-500">No trainers yet. Set people’s access to Trainer under Team.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default function Availability() {
  const { me, can, sees, members, memberName } = useStore()
  const runs = can('classes'), all = sees('classes')
  const [week, setWeek] = useState(mondayOf())
  const [tab, setTab] = useState(all ? 'team' : 'mine')
  const [who, setWho] = useState(me)
  useEffect(() => { if (!who && me) setWho(me) }, [me, who]) // eslint-disable-line react-hooks/set-state-in-effect
  const edit = (id) => { setWho(id); setTab('mine') }

  return (
    <>
      <PageHeader
        title="Availability"
        subtitle={all ? 'Trainers mark when they’re free each week. Find who can take a session.' : 'Mark when you’re free each week so operations can schedule your sessions.'}
        action={<WeekNav week={week} setWeek={setWeek} />}
      />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        {all && (
          <Pills label="Show" value={tab} onChange={setTab} options={[['team', 'Team week'], ['mine', runs ? 'Edit a week' : 'My week']]} />
        )}
        {runs && tab === 'mine' && (
          <select aria-label="Person" className="input h-9 w-56" value={who || ''} onChange={(e) => setWho(e.target.value)}>
            {members.map((m) => <option key={m.id} value={m.id}>{m.name}{m.id === me ? ' (me)' : ''}</option>)}
          </select>
        )}
      </div>
      {tab === 'team' && all ? <TeamWeek week={week} onEdit={runs ? edit : null} /> : who ? <MyWeek key={`${who}-${week}`} week={week} memberId={who} /> : <p className="text-sm text-zinc-500">Ask an admin to add you to the team first. ({memberName(me)})</p>}
    </>
  )
}
