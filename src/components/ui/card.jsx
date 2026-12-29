// Shared parts for records. Work lists, calendars, paths and checklists get a layout that fits what they hold.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge, Pills, Ring } from './index'

/** The same grid on every page. `wide` is for cards that share the page with a side column. */
export const Cards = ({ children, wide, className = '' }) => <ul className={`grid gap-4 sm:grid-cols-2 ${wide ? '' : 'xl:grid-cols-3 2xl:grid-cols-4'} ${className}`}>{children}</ul>

/**
 * badge: a status word. face: node. title, meta: text.
 * ring: { pct, text?, label }; line and sub sit beside it. foot: text on the last line.
 * to makes the whole card open.
 */
export function Card({ to, badge, face, title, meta, ring, line, sub, foot }) {
  return (
    <div className="lift panel relative flex h-full flex-col gap-4 p-4">
      <div className="flex items-start gap-3">
        {face}
        <div className="min-w-0 flex-1">
          <h3 className="break-words text-base font-semibold leading-snug text-zinc-100"><Link to={to} className="card-open">{title}</Link></h3>
          {meta && <p className="text-sm text-zinc-500">{meta}</p>}
        </div>
        {badge && <Badge value={badge} />}
      </div>
      <div className="flex items-center gap-3">
        {ring && <Ring pct={ring.pct} size={44} label={ring.label}>{ring.text}</Ring>}
        <div className="min-w-0 text-sm"><p className="font-medium text-zinc-200">{line}</p>{sub && <p className="text-xs text-zinc-500">{sub}</p>}</div>
      </div>
      <p className="mt-auto flex items-center gap-2 border-t border-zinc-700/70 pt-3 text-sm text-zinc-400">{foot}</p>
    </div>
  )
}

/** Small button for a card's footer. */
export const CardButton = ({ strong, className = '', ...p }) => <button type="button" className={`${strong ? 'btn-primary' : 'btn-ghost border border-white/10'} h-8 px-3 text-xs ${className}`} {...p} />

/** Which of two or more ways to show a list, remembered per page on this device. The first option is the usual one. */
// eslint-disable-next-line react-refresh/only-export-components
export function useView(key, options) {
  const name = `wh-show-${key}`
  const [view, set] = useState(() => { const v = localStorage.getItem(name); return options.some(([k]) => k === v) ? v : options[0][0] })
  return [view, (v) => { localStorage.setItem(name, v); set(v) }]
}
export const ViewToggle = ({ view, setView, options }) => <span className="ml-auto print:hidden"><Pills label="Show as" value={view} onChange={setView} options={options} /></span>

/** Key facts in one strip at the top of a record. items: [[Icon, label, value]] */
export const Facts = ({ items, children }) => (
  <section className="panel p-5">
    <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
      {items.map(([Icon, label, value]) => <div key={label} className="relative pl-8"><dt className="text-xs text-zinc-500"><Icon size={18} className="absolute left-0 top-0.5 text-zinc-500" aria-hidden="true" />{label}</dt><dd className="font-medium text-zinc-200">{value}</dd></div>)}
    </dl>
    {children}
  </section>
)

export const Section = ({ title, count, children }) => <div className="mb-4 mt-8 flex flex-wrap items-center gap-3"><h2 className="text-base font-semibold">{title}{count !== undefined && <span className="ml-2 text-sm font-normal text-zinc-500">{count}</span>}</h2>{children}</div>
