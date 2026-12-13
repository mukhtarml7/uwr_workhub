import { X } from 'lucide-react'
import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useLocation } from 'react-router-dom'
import { pageMeta } from '../../data/nav'
import { STATUS_STYLE, PRIORITY_STYLE } from '../../data/constants'

export const Badge = ({ value, kind = 'status' }) => {
  const map = kind === 'priority' ? PRIORITY_STYLE : STATUS_STYLE
  const st = map[value] ?? { cls: 'bg-white/[0.04] text-zinc-300 ring-white/10', dot: '#6c7280' }
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${st.cls}`}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: st.dot }} />
      {value}
    </span>
  )
}

export const Avatar = ({ name = '?', size = 'h-7 w-7' }) => {
  const initials = name.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase()
  const hue = [...name].reduce((a, c) => a + c.charCodeAt(0), 0) % 360
  return (
    <span
      title={name}
      className={`${size} inline-flex shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-snow ring-2 ring-zinc-900`}
      style={{ background: `linear-gradient(135deg, hsl(${hue} 55% 52%), hsl(${(hue + 30) % 360} 50% 38%))` }}
    >
      {initials}
    </span>
  )
}

export const PageHeader = ({ title, subtitle, action, icon }) => {
  const meta = pageMeta(useLocation().pathname)
  const Icon = icon ?? meta?.icon
  return (
    <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
      <div className="flex min-w-0 items-center gap-3.5">
        {Icon && (
          <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${meta?.tone ?? 'from-indigo-500 to-violet-500'} text-snow shadow-[0_8px_20px_-8px_rgb(79_70_229/0.6),inset_0_1px_0_rgb(255_255_255/0.25)]`}>
            <Icon size={20} strokeWidth={2.1} />
          </span>
        )}
        <div className="min-w-0">
          <h1 className="text-[24px] font-semibold leading-tight tracking-[-0.025em] text-zinc-100">{title}</h1>
          {subtitle && <p className="mt-0.5 text-[13px] text-zinc-500">{subtitle}</p>}
        </div>
      </div>
      {action}
    </div>
  )
}

export function Modal({ open, title, onClose, children }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!open) return null
  // Portal to <body> so page animations (transforms) never clip or offset the overlay.
  return createPortal(
    <div className="anim-fade fixed inset-0 z-50 flex justify-center overflow-y-auto bg-slate-950/30 p-4 backdrop-blur-[2px]" onMouseDown={onClose}>
      <div className="anim-pop panel my-auto h-fit w-full max-w-lg p-6 shadow-2xl" onMouseDown={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold tracking-tight">{title}</h2>
          <button className="btn-ghost p-1" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  , document.body)
}

/**
 * Generic form driven by a field list.
 * field: { name, label, type: 'text'|'textarea'|'date'|'time'|'number'|'select', options: [values] or [{value,label}], full }
 */
export function RecordForm({ fields, initial, onSubmit, onDelete, submitLabel = 'Save' }) {
  const handle = (e) => {
    e.preventDefault()
    const data = Object.fromEntries(new FormData(e.currentTarget))
    fields.forEach((f) => { if (f.type === 'number') data[f.name] = Number(data[f.name] || 0) })
    onSubmit(data)
  }
  return (
    <form onSubmit={handle} className="grid grid-cols-2 gap-3">
      {fields.map((f) => (
        <div key={f.name} className={f.full || f.type === 'textarea' ? 'col-span-2' : 'col-span-2 sm:col-span-1'}>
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
      <div className="col-span-2 mt-2 flex items-center justify-between">
        {onDelete ? <button type="button" onClick={onDelete} className="btn text-rose-400 hover:bg-rose-500/10">Delete</button> : <span />}
        <button type="submit" className="btn-primary">{submitLabel}</button>
      </div>
    </form>
  )
}

export const EmptyState = ({ text }) => (
  <div className="rounded-xl border border-dashed border-white/[0.08] p-10 text-center text-sm text-zinc-500">{text}</div>
)
