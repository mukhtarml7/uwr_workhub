import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { Layout, LayoutContent } from '@astryxdesign/core/Layout'
import { STATUS_STYLE, PRIORITY_STYLE } from '../../data/constants'

// Shared primitives, built on Astryx components so every page reads the same tokens.
const TINT = { success: 'bg-emerald-500/10 text-emerald-400', info: 'bg-sky-500/10 text-sky-300', warning: 'bg-amber-500/15 text-amber-400', error: 'bg-rose-500/10 text-rose-400', purple: 'bg-violet-500/10 text-violet-300' }
/** A status word on a light tint, so a column of them stays calm. */
export const Badge = ({ value, kind = 'status' }) => {
  const map = kind === 'priority' ? PRIORITY_STYLE : STATUS_STYLE
  return <span className={`inline-flex shrink-0 items-center whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-medium ${TINT[map[value]?.variant] || 'bg-zinc-800 text-zinc-300'}`}>{value}</span>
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

/** The top of a page: its name, one line about it if needed, and what you can do there. */
export const PageHeader = ({ title, subtitle, action, children }) => (
  <header className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
    <div className="min-w-0 max-w-3xl">
      <h1 className="page-title break-words">{title}</h1>
      {subtitle && <p className="mt-1 text-sm text-zinc-500">{subtitle}</p>}
      {children}
    </div>
    {action && <div className="max-w-full print:hidden">{action}</div>}
  </header>
)

/** A row of choices, the chosen one raised. options: [[value, text, count?]] */
export function Pills({ label, value, onChange, options }) {
  return (
    <div role="group" aria-label={label} className="flex w-fit max-w-full gap-0.5 overflow-x-auto rounded-md bg-zinc-800 p-0.5">
      {options.map(([v, text, n]) => (
        <button key={v} aria-pressed={value === v} onClick={() => onChange(v)} className={`whitespace-nowrap rounded px-3 py-1.5 text-sm transition-colors ${value === v ? 'bg-zinc-900 font-medium text-zinc-100 shadow-[var(--shadow-stock)]' : 'text-zinc-400 hover:text-zinc-100'}`}>
          {text}{n !== undefined && <span className="ml-1.5 text-xs text-zinc-500">{n}</span>}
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
        {pct > 0 && <circle cx="20" cy="20" r="17" fill="none" stroke={tone} strokeWidth="4.5" strokeDasharray={`${Math.min(1, pct / 100) * 106.8} 107`} />}
      </svg>
      <span className="relative text-xs font-semibold tabular-nums text-zinc-100">{children ?? `${pct}%`}</span>
    </span>
  )
}

/** A date: the day big, with its month and weekday. */
export function DateLeaf({ date }) {
  const d = new Date(`${date}T00:00:00`)
  return (
    <span className="flex w-12 shrink-0 flex-col text-center">
      <span className="text-xs leading-none text-zinc-500">{d.toLocaleDateString(undefined, { month: 'short' })}</span>
      <span className="text-xl font-semibold leading-7 text-zinc-100">{d.getDate()}</span>
      <span className="text-xs leading-none text-zinc-500">{d.toLocaleDateString(undefined, { weekday: 'short' })}</span>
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
        content={<LayoutContent padding={0}><div className="px-6 pb-6 pt-1">{children}</div></LayoutContent>}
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

export const EmptyState = ({ text }) => <p className="rounded-lg border border-dashed border-zinc-700 px-6 py-8 text-center text-sm text-zinc-500">{text}</p>
