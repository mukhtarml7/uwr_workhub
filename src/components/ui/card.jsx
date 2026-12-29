// Shared parts for records. A cover card is for things you browse. Work lists, calendars, paths and checklists get a layout that fits what they hold.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge, Pills, Ring } from './index'
import { pageArt } from '../PageArt'

const COVER = 'h-28 w-full overflow-hidden rounded-t-lg'

/** The same grid on every page. `wide` is for cards that share the page with a side column. */
export const Cards = ({ children, wide, className = '' }) => <ul className={`grid gap-5 sm:grid-cols-2 ${wide ? '' : 'xl:grid-cols-3 2xl:grid-cols-4'} ${className}`}>{children}</ul>

/** 48px round face: initials, an icon or a date. */
export const Face = ({ icon: Icon, tone = 'var(--color-tint-1)', children }) => (
  <span aria-hidden="true" className="flex h-12 w-12 flex-col items-center justify-center rounded-full text-on-sun" style={{ background: tone }}>{Icon ? <Icon size={21} /> : children}</span>
)
export const DateFace = ({ date, tone }) => {
  const d = date && new Date(`${date}T00:00:00`)
  return <Face tone={tone || 'var(--color-sun)'}>{d ? <><span className="font-display text-lg font-bold leading-none">{d.getDate()}</span><span className="text-[10px] font-medium leading-tight">{d.toLocaleDateString(undefined, { month: 'short' })}</span></> : <span className="text-lg font-bold">?</span>}</Face>
}

// Grounds on which every part of a scene stays visible.
const DARK = ['#c23a22', '#142f3f', '#35215f', '#0a7a4c'], LIGHT = ['#8ccbf5', '#8fe0b8', '#c3b3f5', '#ffab7a']
const GROUNDS = { '/competitions': DARK, '/marketing': DARK, '/sales': ['#0a7a4c', '#142f3f', '#35215f'], '/schools': LIGHT, '/meetings': LIGHT }
/** A page's own scene as a card cover. The same name always gets the same colour. */
export function SceneCover({ page, name = '' }) {
  const { ground, Art } = pageArt(page), set = GROUNDS[page]
  const bg = set ? set[[...name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % set.length] : ground
  return <span aria-hidden="true" className={`block ${COVER}`} style={{ background: bg }}><svg viewBox="0 0 480 200" preserveAspectRatio="xMidYMin slice" className="h-full w-full"><Art /></svg></span>
}

/**
 * cover: node. badge: a status word or a node. face: node. title, meta: text.
 * ring: { pct, text?, label } or figure: a number or icon in a disc; line and sub sit beside it.
 * foot: text on the last line. actions: buttons, beside it. children: anything extra, above the footer.
 * to or onClick makes the whole card open; actions and children stay usable on top.
 */
export function Card({ to, onClick, cover, badge, face, title, meta, ring, figure, line, sub, foot, actions, children, hot, as: H = 'h3' }) {
  const opens = to || onClick
  return (
    <div className={`cover-host panel relative flex h-full flex-col text-left ${opens ? 'lift' : ''} ${hot ? 'ring-2 ring-amber-500' : ''}`}>
      <div className="relative">
        {cover}
        {face && <span className="absolute -bottom-6 left-4 rounded-full bg-zinc-900 p-1">{face}</span>}
        {badge && <span className="absolute right-3 top-3 flex rounded-full bg-zinc-900">{typeof badge === 'string' ? <Badge value={badge} /> : badge}</span>}
      </div>
      <div className="flex flex-1 flex-col gap-4 px-4 pb-3 pt-8">
        <div>
          <H className="break-words font-display text-lg font-bold leading-snug tracking-tight text-zinc-100">
            {to ? <Link to={to} className="card-open">{title}</Link> : onClick ? <button type="button" onClick={onClick} className="card-open text-left">{title}</button> : title}
          </H>
          {meta && <p className="text-sm text-zinc-500">{meta}</p>}
        </div>
        {(ring || figure !== undefined || line) && (
          <div className="flex items-center gap-3">
            {ring ? <Ring pct={ring.pct} size={52} label={ring.label}>{ring.text}</Ring> : figure !== undefined && <span aria-hidden="true" className="flex h-13 w-13 shrink-0 items-center justify-center rounded-full bg-zinc-800 font-display text-xl font-bold tabular-nums text-zinc-100">{figure}</span>}
            <div className="min-w-0 text-sm"><p className="font-medium text-zinc-200">{line}</p>{sub && <p className="text-xs text-zinc-500">{sub}</p>}</div>
          </div>
        )}
        {children}
        {(foot || actions) && (
          <div className="mt-auto flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-zinc-700/70 pt-3 text-sm text-zinc-400">
            <span className="flex min-w-0 items-center gap-2">{foot}</span>
            {actions && <span className="relative z-[2] flex flex-wrap items-center gap-1.5 print:hidden">{actions}</span>}
          </div>
        )}
      </div>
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
export const ViewToggle = ({ view, setView, options }) => <span className="sm:ml-auto print:hidden"><Pills label="Show as" value={view} onChange={setView} options={options} /></span>

/** Key facts in one strip at the top of a record. items: [[Icon, label, value]] */
export const Facts = ({ items, children }) => (
  <section className="anim-item panel p-5">
    <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
      {items.map(([Icon, label, value]) => <div key={label} className="relative pl-8"><dt className="text-xs text-zinc-500"><Icon size={18} className="absolute left-0 top-0.5 text-brand-400" aria-hidden="true" />{label}</dt><dd className="font-medium text-zinc-200">{value}</dd></div>)}
    </dl>
    {children}
  </section>
)

export const Section = ({ title, count, children }) => <div className="mb-4 mt-8 flex flex-wrap items-center gap-3"><h2 className="font-display text-xl font-bold tracking-tight">{title}{count !== undefined && <span className="ml-2 text-base text-zinc-500">{count}</span>}</h2>{children}</div>
