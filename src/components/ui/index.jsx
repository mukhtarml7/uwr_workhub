import { useEffect, useRef } from 'react'
import { Badge as AxBadge } from '@astryxdesign/core/Badge'
import { useLocation } from 'react-router-dom'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { Layout, LayoutContent } from '@astryxdesign/core/Layout'
import { STATUS_STYLE, PRIORITY_STYLE } from '../../data/constants'
import { pageMeta } from '../../data/nav'
import { motion } from 'motion/react'
import Robot from '../Robot'
import { pageArt } from '../PageArt'

// Shared primitives, built on Astryx components so every page reads the same tokens.
export const Badge = ({ value, kind = 'status' }) => {
  const map = kind === 'priority' ? PRIORITY_STYLE : STATUS_STYLE
  return <AxBadge label={value} variant={map[value]?.variant ?? 'neutral'} />
}

const AVATAR_SIZES = { 4: 16, 5: 20, 6: 24, 7: 28, 8: 32, 9: 36, 10: 40, 11: 48, 12: 48 }
/** Initials on a colour that always belongs to the same name. */
export const Avatar = ({ name = '?', size = 'h-7 w-7' }) => {
  const px = AVATAR_SIZES[Number(/h-(\d+)/.exec(size)?.[1])] ?? 28
  const words = name.trim().split(/\s+/)
  const initials = ((words[0]?.[0] || '?') + (px >= 24 && words.length > 1 ? words.at(-1)[0] : '')).toUpperCase()
  const tint = ([...name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % 8) + 1
  return (
    <span role="img" aria-label={name} title={name} className="inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold leading-none text-on-sun"
      style={{ width: px, height: px, fontSize: Math.max(8, Math.round(px * 0.38)), background: `var(--color-tint-${tint})` }}>{initials}</span>
  )
}

/** The coloured banner at the top of a page: what it is on the left, its own moving picture on the right. */
export const PageHeader = ({ title, subtitle, phoneSubtitle, action, children }) => {
  const { ground, ink, Art } = pageArt(pageMeta(useLocation().pathname)?.to) ?? { ground: 'var(--color-board)', ink: 'var(--color-board-type)' }
  return (
    <header className="page-banner cover-host relative mb-6 overflow-hidden rounded-xl" style={{ background: ground, color: ink }}>
      {Art && <svg aria-hidden="true" viewBox="0 0 480 200" preserveAspectRatio="xMidYMid slice" className="absolute inset-y-0 right-0 hidden h-full w-[44%] md:block print:hidden"><Art /></svg>}
      <div className="relative px-5 py-5 sm:px-9 md:flex md:min-h-44 md:w-[58%] md:flex-col md:justify-center md:py-6">
        {/* On a phone the picture sits in the corner and the words run around it. */}
        {Art && <svg aria-hidden="true" viewBox="0 0 480 200" preserveAspectRatio="xMidYMid slice" className="float-right -mr-5 -mt-5 mb-1 ml-3 h-24 w-36 md:hidden print:hidden"><Art /></svg>}
        <h1 className="font-display text-[1.75rem] font-bold leading-[1.08] tracking-tight text-balance text-inherit sm:text-[2.6rem]">{title}</h1>
        {subtitle && <p className="mt-2 max-w-xl text-sm leading-relaxed text-inherit">{phoneSubtitle ? <><span className="sm:hidden">{phoneSubtitle}</span><span className="max-sm:hidden">{subtitle}</span></> : subtitle}</p>}
        {children}
        {action && <div className="banner-tray clear-both mt-4 w-fit max-w-full rounded-[1.6rem] bg-zinc-900 p-1.5 text-zinc-100 print:hidden">{action}</div>}
      </div>
    </header>
  )
}

/** A row of choices with one yellow pill that slides to the chosen one. options: [[value, text, count?]] */
export function Pills({ label, value, onChange, options }) {
  // When the row is wider than the screen, keep the chosen one in view.
  const row = useRef(null)
  useEffect(() => {
    const el = row.current, on = el?.querySelector('[aria-pressed="true"]')
    if (on && el.scrollWidth > el.clientWidth) el.scrollLeft = on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2
  }, [value])
  return (
    <div ref={row} role="group" aria-label={label} className="relative flex w-fit max-w-full gap-1 overflow-x-auto rounded-full bg-zinc-900 p-1 shadow-[var(--shadow-stock)]">
      {options.map(([v, text, n]) => (
        <button key={v} aria-pressed={value === v} onClick={() => onChange(v)} className={`relative whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm transition-colors ${value === v ? 'font-semibold text-on-sun' : 'text-zinc-400 hover:text-zinc-100'}`}>
          {value === v && <motion.span layoutId={`pill-${label}`} className="absolute inset-0 rounded-full bg-sun" transition={{ type: 'spring', stiffness: 480, damping: 36 }} />}
          <span className="relative">{text}{n !== undefined && <span className="ml-1.5 text-xs">{n}</span>}</span>
        </button>
      ))}
    </div>
  )
}

/** A ring that fills to a percentage, with whatever sits in the middle. */
export function Ring({ pct, size = 56, label, children, tone = 'var(--color-brand-500)' }) {
  return (
    <span role="img" aria-label={label ?? `${pct}%`} className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg viewBox="0 0 40 40" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="20" cy="20" r="17" fill="none" stroke="var(--color-zinc-800)" strokeWidth="4.5" />
        {pct > 0 && <motion.circle cx="20" cy="20" r="17" fill="none" stroke={tone} strokeWidth="4.5" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: Math.min(1, pct / 100) }} transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }} />}
      </svg>
      <span className="relative text-xs font-semibold tabular-nums text-zinc-100">{children ?? `${pct}%`}</span>
    </span>
  )
}

/** A tear-off calendar leaf: month on top, big day below. */
export function DateLeaf({ date, tone = 'var(--color-board)' }) {
  const d = new Date(`${date}T00:00:00`)
  return (
    <span className="flex w-14 shrink-0 flex-col overflow-hidden rounded-md bg-zinc-800 text-center">
      <span className="py-0.5 text-[11px] font-medium text-snow" style={{ background: tone }}>{d.toLocaleDateString(undefined, { month: 'short' })}</span>
      <span className="font-display text-2xl font-bold leading-9 text-zinc-100">{d.getDate()}</span>
      <span className="pb-1 text-[10px] leading-none text-zinc-400">{d.toLocaleDateString(undefined, { weekday: 'short' })}</span>
    </span>
  )
}

/** Overlapping initials for a group of people. */
export const People = ({ names, max = 5, size = 'h-7 w-7' }) => (
  <span className="flex items-center -space-x-1.5">
    {names.slice(0, max).map((n, i) => <Avatar key={n + i} name={n} size={size} />)}
    {names.length > max && <span className="pl-3 text-xs text-zinc-500">and {names.length - max} more</span>}
  </span>
)

export function Modal({ open, title, onClose, children, width = 520 }) {
  if (!open) return null
  return (
    <Dialog isOpen onOpenChange={(o) => { if (!o) onClose() }} width={width} purpose="form" maxHeight="88dvh">
      {/* Header stays put; long forms scroll inside the content area. */}
      <Layout
        header={<DialogHeader title={title} onOpenChange={(o) => { if (!o) onClose() }} />}
        content={<LayoutContent padding={0}><div className="px-4 pb-6 pt-1 sm:px-6">{children}</div></LayoutContent>}
      />
    </Dialog>
  )
}

/**
 * Generic form driven by a field list.
 * field: { name, label, type: 'text'|'textarea'|'date'|'time'|'number'|'select', options: [values] or [{value,label}], full }
 */
/** readOnly shows the same record without a way to change it. */
export function RecordForm({ fields, initial, onSubmit, onDelete, submitLabel = 'Save', readOnly }) {
  const handle = (e) => {
    e.preventDefault()
    const data = Object.fromEntries(new FormData(e.currentTarget))
    fields.forEach((f) => { if (f.type === 'number') data[f.name] = Number(data[f.name] || 0); if (f.type === 'checks') data[f.name] = new FormData(e.currentTarget).getAll(f.name) })
    onSubmit(data)
  }
  return (
    <form onSubmit={handle}><fieldset disabled={readOnly} className="grid min-w-0 grid-cols-2 gap-3">
      {fields.map((f) => (
        f.type === 'checks' ? (
          <fieldset key={f.name} className="col-span-2">
            <legend className="label">{f.label}</legend>
            <div className="flex flex-wrap gap-x-5 gap-y-1">
              {f.options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o)).map((o) => <label key={o.value} className="flex min-h-7 items-center gap-2 text-sm text-zinc-200"><input type="checkbox" name={f.name} value={o.value} defaultChecked={(initial?.[f.name] || []).includes(o.value)} className="h-4 w-4 accent-brand-500" />{o.label}</label>)}
            </div>
            {f.hint && <p className="mt-1 text-xs text-zinc-500">{f.hint}</p>}
          </fieldset>
        ) : <div key={f.name} className={f.full || f.type === 'textarea' ? 'col-span-2' : 'col-span-2 sm:col-span-1'}>
          <label className="label" htmlFor={f.name}>{f.label}</label>
          {f.type === 'select' ? (
            <select id={f.name} name={f.name} defaultValue={initial?.[f.name] ?? ''} className="input">
              {f.allowEmpty && <option value="">None</option>}
              {f.options.map((o) => {
                const opt = typeof o === 'string' ? { value: o, label: o } : o
                return <option key={opt.value} value={opt.value}>{opt.label}</option>
              })}
            </select>
          ) : f.type === 'textarea' ? (
            <textarea id={f.name} name={f.name} rows={3} defaultValue={initial?.[f.name] ?? ''} className="input" />
          ) : (
            <input
              id={f.name} name={f.name} type={f.type || 'text'} required={f.required} step={f.step} placeholder={f.placeholder}
              defaultValue={initial?.[f.name] ?? ''} className="input"
            />
          )}
        </div>
      ))}
      {!readOnly && <div className="col-span-2 mt-2 flex items-center justify-between">
        {onDelete ? <button type="button" onClick={onDelete} className="btn text-rose-400 hover:bg-rose-500/10">Delete</button> : <span />}
        <button type="submit" className="btn-primary">{submitLabel}</button>
      </div>}
    </fieldset></form>
  )
}

export const EmptyState = ({ text }) => (
  <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-zinc-700 px-6 py-9 text-center text-sm text-zinc-500">
    <Robot size={44} happy={false} head="var(--color-border-emphasized)" ink="var(--color-background-body)" />
    <p className="max-w-sm">{text}</p>
  </div>
)
