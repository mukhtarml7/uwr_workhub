import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { ChevronDown, ChevronRight, Plus } from 'lucide-react'
import { toIso, today } from '../data/dates'

/** Phones get a narrow name column, so the bars are on screen. */
const narrow = window.matchMedia('(max-width: 639px)')
const useNarrow = () => useSyncExternalStore((fn) => { narrow.addEventListener('change', fn); return () => narrow.removeEventListener('change', fn) }, () => narrow.matches)

const ZOOMS = { Weeks: 40, Months: 16, Quarters: 6 }
const DAY = 86400000
const parse = (iso) => new Date(iso + 'T00:00:00')
const addDays = (iso, n) => { const d = parse(iso); d.setDate(d.getDate() + n); return toIso(d) }
const diff = (a, b) => Math.round((parse(b) - parse(a)) / DAY)

/**
 * Gantt-style timeline.
 * groups: [{ id, label, sub?, items: [item] }]
 * item: { id, label, start, end, color, progress? (0-1), done?, depth?, avatar?, meta?, expandable?, expanded?, onAdd?, addLabel?, addShown? }
 * onChange(item, { start, end }) is called after dragging a bar or its edges. onOpen(item) on click.
 */
export default function Timeline({ groups, onChange, onOpen, onToggle, leftWidth: wideLeft = 300 }) {
  const leftWidth = useNarrow() ? 152 : wideLeft
  const [zoom, setZoom] = useState('Weeks')
  const [drag, setDrag] = useState(null) // { id, mode, x0, start, end, ds, de }
  const [collapsed, setCollapsed] = useState({})
  const moved = useRef(false)
  const dayW = ZOOMS[zoom]

  const all = groups.flatMap((g) => g.items)
  const dated = all.filter((i) => i.start || i.end)
  const t0 = today()
  const range = useMemo(() => {
    let lo = addDays(t0, -14), hi = addDays(t0, zoom === 'Weeks' ? 45 : zoom === 'Months' ? 120 : 270)
    dated.forEach((i) => {
      const s = i.start || i.end, e = i.end || i.start
      if (s < lo) lo = addDays(s, -7)
      if (e > hi) hi = addDays(e, 14)
    })
    return { lo, days: diff(lo, hi) + 1 }
  }, [dated, t0, zoom])

  const days = useMemo(() => Array.from({ length: range.days }, (_, i) => addDays(range.lo, i)), [range])
  const months = useMemo(() => {
    const out = []
    days.forEach((d, i) => {
      const m = d.slice(0, 7)
      if (!out.length || out[out.length - 1].m !== m) out.push({ m, i, n: 1 }); else out[out.length - 1].n++
    })
    return out
  }, [days])
  const width = range.days * dayW
  const todayX = diff(range.lo, t0) * dayW
  const scroller = useRef(null)
  // Start with today near the left edge, and again when the zoom changes.
  useEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = Math.max(0, todayX - (narrow.matches ? 2 : 7) * dayW)
  }, [zoom]) // eslint-disable-line react-hooks/exhaustive-deps

  const begin = (e, item, mode) => {
    // A finger scrolls the timeline; dragging bars is for a mouse or a pen. A tap still opens the item.
    if (!onChange || item.locked || e.pointerType === 'touch') return
    e.stopPropagation()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    moved.current = false
    const s = item.start || item.end, en = item.end || item.start
    setDrag({ id: item.id, item, mode, x0: e.clientX, start: s, end: en, ds: 0, de: 0 })
  }
  const move = (e) => {
    if (!drag) return
    const d = Math.round((e.clientX - drag.x0) / dayW)
    if (d !== 0) moved.current = true
    const span = diff(drag.start, drag.end)
    if (drag.mode === 'move') setDrag({ ...drag, ds: d, de: d })
    if (drag.mode === 'left') setDrag({ ...drag, ds: Math.min(d, span), de: 0 })
    if (drag.mode === 'right') setDrag({ ...drag, ds: 0, de: Math.max(d, -span) })
  }
  const end = () => {
    if (!drag) return
    if (moved.current && (drag.ds || drag.de)) onChange(drag.item, { start: addDays(drag.start, drag.ds), end: addDays(drag.end, drag.de) })
    setDrag(null)
  }

  return (
    <div className="panel overflow-hidden">
      <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
        <p className="text-xs text-zinc-500 max-sm:hidden">{onChange ? 'Drag a bar to move it, drag its ends to change dates.' : ''}</p>
        <div className="flex gap-1">
          {Object.keys(ZOOMS).map((z) => (
            <button key={z} onClick={() => setZoom(z)} className={`rounded-md px-2.5 py-1 text-xs ${zoom === z ? 'bg-white/[0.08] text-zinc-100 ring-1 ring-inset ring-white/10' : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'}`}>{z}</button>
          ))}
        </div>
      </div>
      <div ref={scroller} className="relative max-h-[70vh] overflow-auto" onPointerMove={move} onPointerUp={end} onPointerLeave={end} onPointerCancel={() => setDrag(null)}>
        <div style={{ width: leftWidth + width }} className="relative">
          {/* header */}
          <div className="sticky top-0 z-20 flex border-b border-zinc-700 bg-zinc-900">
            <div style={{ width: leftWidth }} className="sticky left-0 z-30 shrink-0 border-r border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-500">Work</div>
            <div className="relative" style={{ width }}>
              <div className="flex h-6">
                {months.map((m) => (
                  <div key={m.m} style={{ width: m.n * dayW }} className="truncate border-l border-white/10 px-2 text-[11px] font-medium leading-6 text-zinc-300">
                    {parse(m.m + '-01').toLocaleDateString(undefined, { month: zoom === 'Quarters' ? 'short' : 'long', year: 'numeric' })}
                  </div>
                ))}
              </div>
              {zoom !== 'Quarters' && (
                <div className="flex h-5">
                  {days.map((d) => {
                    const dt = parse(d)
                    const show = zoom === 'Weeks' || dt.getDay() === 1
                    return <div key={d} style={{ width: dayW }} className={`shrink-0 text-center text-[10px] leading-5 ${d === t0 ? 'font-bold text-brand-400' : 'text-zinc-500'}`}>{show ? dt.getDate() : ''}</div>
                  })}
                </div>
              )}
            </div>
          </div>

          {/* weekend shading + today line */}
          <div className="pointer-events-none absolute bottom-0 top-0 z-0 flex" style={{ left: leftWidth, width }}>
            {zoom !== 'Quarters' && days.map((d) => { const w = parse(d).getDay(); return <div key={d} style={{ width: dayW }} className={`shrink-0 ${w === 0 || w === 6 ? 'bg-white/[0.02]' : ''}`} /> })}
          </div>
          <div className="pointer-events-none absolute bottom-0 top-0 z-10 w-px bg-brand-500/70" style={{ left: leftWidth + todayX + dayW / 2 }} />

          {groups.map((g) => {
            const isCol = collapsed[g.id]
            return (
              <div key={g.id}>
                {g.label && (
                  <div className="border-b border-white/5 bg-zinc-800" style={{ width: leftWidth + width }}>
                    <button onClick={() => setCollapsed((c) => ({ ...c, [g.id]: !c[g.id] }))} className="sticky left-0 z-10 flex items-center gap-2 px-3 py-1.5 text-left text-xs font-semibold text-zinc-300">
                      {isCol ? <ChevronRight size={13} /> : <ChevronDown size={13} />} {g.label} <span className="font-normal text-zinc-500">{g.sub}</span>
                    </button>
                  </div>
                )}
                {!isCol && g.items.map((item) => {
                  const live = drag?.id === item.id ? drag : null
                  const s0 = item.start || item.end, e0 = item.end || item.start
                  const s = s0 && (live ? addDays(live.start, live.ds) : s0)
                  const e = e0 && (live ? addDays(live.end, live.de) : e0)
                  const x = s ? diff(range.lo, s) * dayW : 0
                  const w = s ? (diff(s, e) + 1) * dayW : 0
                  const milestone = !item.start && !!item.end
                  return (
                    <div key={item.id} className="group relative flex h-10 border-b border-white/5 hover:bg-white/[0.02]">
                      <div style={{ width: leftWidth, paddingLeft: leftWidth < 200 ? 8 + (item.depth || 0) * 8 : 12 + (item.depth || 0) * 18 }} className="sticky left-0 z-10 flex shrink-0 items-center gap-2 border-r border-zinc-700 bg-zinc-900 pr-2">
                        {item.expandable && (
                          <button onClick={() => onToggle?.(item)} aria-expanded={!!item.expanded} aria-label={`Show what is inside ${item.label}`} className="flex h-6 w-6 shrink-0 items-center justify-center text-zinc-500 hover:text-zinc-200">{item.expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</button>
                        )}
                        {item.icon}
                        <button onClick={() => onOpen?.(item)} className={`min-w-0 flex-1 truncate text-left text-sm hover:text-brand-400 ${item.done ? 'text-zinc-500 line-through' : ''}`} title={item.label}>{item.label}</button>
                        {item.onAdd && <button onClick={item.onAdd} title={item.addLabel} aria-label={item.addLabel} className={`flex h-6 w-6 shrink-0 items-center justify-center max-sm:hidden ${item.addShown ? '' : 'opacity-0 focus-visible:opacity-100 group-hover:opacity-100'} rounded text-zinc-500 hover:bg-white/[0.08] hover:text-zinc-200`}><Plus size={15} aria-hidden="true" /></button>}
                        <span className="contents max-sm:hidden">{item.avatar}</span>
                      </div>
                      <div className="relative flex-1">
                        {s ? (
                          milestone ? (
                            <div onPointerDown={(ev) => begin(ev, item, 'move')} onClick={() => !moved.current && onOpen?.(item)}
                              className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rotate-45 cursor-grab rounded-sm" style={{ left: x + dayW / 2, background: item.color }} title={`${item.label}, due ${e}`} />
                          ) : (
                            <div
                              onPointerDown={(ev) => begin(ev, item, 'move')}
                              onClick={() => !moved.current && onOpen?.(item)}
                              title={`${item.label}, ${s} → ${e}`}
                              className={`absolute top-1/2 flex h-6 -translate-y-1/2 items-center overflow-hidden rounded-md text-[11px] font-medium text-zinc-100 shadow-sm ${onChange && !item.locked ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'} ${live ? 'ring-2 ring-white/60' : ''}`}
                              style={{ left: x, width: Math.max(w, 6), background: `${item.color}26`, border: `1px solid ${item.color}` }}
                            >
                              {/* A tint with a solid edge, so the name stays readable over it. */}
                              <div className="absolute inset-y-0 left-0" style={{ width: `${(item.progress ?? 0) * 100}%`, background: `${item.color}40`, borderBottom: `3px solid ${item.color}` }} />
                              <span className={`relative truncate px-2 ${item.done ? 'line-through' : ''}`}>{w > 60 ? item.label : ''}</span>
                              {onChange && !item.locked && <>
                                <span onPointerDown={(ev) => begin(ev, item, 'left')} className="absolute inset-y-0 left-0 w-2 cursor-ew-resize opacity-0 group-hover:opacity-100 bg-white/30" />
                                <span onPointerDown={(ev) => begin(ev, item, 'right')} className="absolute inset-y-0 right-0 w-2 cursor-ew-resize opacity-0 group-hover:opacity-100 bg-white/30" />
                              </>}
                            </div>
                          )
                        ) : (
                          <span className="sticky left-2 top-0 flex h-full items-center pl-3 text-[11px] text-zinc-500">No dates, open to schedule</span>
                        )}
                        {live && <span className="absolute -top-0.5 z-20 rounded bg-zinc-800 px-1.5 text-[10px] text-zinc-200" style={{ left: x }}>{s} → {e}</span>}
                      </div>
                    </div>
                  )
                })}
              </div>
            )
          })}
          {!all.length && <p className="p-8 text-center text-sm text-zinc-500">Nothing to show.</p>}
        </div>
      </div>
    </div>
  )
}
