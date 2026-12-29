// The left menu: Home and My day, then the other pages in groups. One group is open at a time, and the one with the current page opens by itself.
import { useEffect, useId, useRef, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { ChevronDown, Menu, X } from 'lucide-react'
import { GROUPS, TOP, canSee, navItemFor } from '../data/nav'

const Count = ({ n }) => (n > 0 ? <span className="rounded bg-board-tint-2 px-1.5 text-xs font-medium tabular-nums text-board-type">{n}</span> : null)

function Item({ n: { to, label, icon: Icon, end }, count, inside, mini }) {
  return (
    <NavLink to={to} end={end} title={mini ? label : undefined} className={`nav-item relative flex h-9 items-center gap-2.5 rounded-md text-sm ${mini ? 'justify-center' : inside ? 'pl-9 pr-2' : 'px-2.5'}`}>
      {!inside && <Icon size={17} className="shrink-0" aria-hidden="true" />}
      {mini ? <span className="sr-only">{label}</span> : <span className="flex-1 truncate">{label}</span>}
      {mini ? count > 0 && <span className="absolute right-0.5 top-0 rounded bg-board-2 px-1 text-[10px] font-semibold tabular-nums text-board-type">{count}</span> : <Count n={count} />}
    </NavLink>
  )
}

export function MenuList({ person, counts, mini = false }) {
  const { pathname } = useLocation(), id = useId()
  const here = navItemFor(pathname)
  const groups = GROUPS.map((g) => ({ ...g, items: g.items.filter((n) => canSee(n, person)) })).filter((g) => g.items.length)
  const current = groups.find((g) => g.items.includes(here))?.key ?? null
  const [open, setOpen] = useState(() => current ?? localStorage.getItem('wh-group') ?? groups[0]?.key)
  const [seen, setSeen] = useState(current)
  // Going to a page in another group opens that group.
  if (current !== seen) { setSeen(current); if (current) setOpen(current) }
  const toggle = (key) => { const next = open === key ? '' : key; localStorage.setItem('wh-group', next); setOpen(next) }
  if (mini) return (
    <div className="space-y-2">
      {[{ key: 'top', items: TOP }, ...groups].map((g) => <div key={g.key} className="border-b border-board-line pb-2 last:border-0">{g.items.map((n) => <Item key={n.to} n={n} mini count={counts[n.to]} />)}</div>)}
    </div>
  )
  return (
    <ul className="space-y-0.5">
      {TOP.map((n) => <li key={n.to}><Item n={n} count={counts[n.to]} /></li>)}
      {groups.map((g) => {
        if (g.items.length === 1) return <li key={g.key}><Item n={g.items[0]} count={counts[g.items[0].to]} /></li>
        const on = open === g.key, Icon = g.icon
        return (
          <li key={g.key}>
            <button type="button" aria-expanded={on} aria-controls={`${id}-${g.key}`} onClick={() => toggle(g.key)} className={`nav-item flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-sm ${g.key === current ? 'has-page font-semibold' : ''}`}>
              <Icon size={17} className="shrink-0" aria-hidden="true" />
              <span className="flex-1 truncate">{g.title}</span>
              {!on && <Count n={g.items.reduce((s, n) => s + (counts[n.to] || 0), 0)} />}
              <ChevronDown size={15} aria-hidden="true" className={`shrink-0 transition-transform duration-150 ${on ? '' : '-rotate-90'}`} />
            </button>
            <ul id={`${id}-${g.key}`} hidden={!on} className="mb-1.5 space-y-0.5 pt-0.5">
              {g.items.map((n) => <li key={n.to}><Item n={n} inside count={counts[n.to]} /></li>)}
            </ul>
          </li>
        )
      })}
    </ul>
  )
}

/** The same menu on a phone, behind a button. */
export function PhoneMenu({ person, counts }) {
  const box = useRef(null)
  const { pathname } = useLocation()
  useEffect(() => { box.current?.close() }, [pathname])
  return (
    <div className="md:hidden">
      <button type="button" aria-label="Menu" aria-haspopup="dialog" onClick={() => box.current.showModal()} className="btn-ghost w-9 justify-center px-0"><Menu size={19} aria-hidden="true" /></button>
      <dialog ref={box} aria-label="Menu" onClick={(e) => { if (e.target === box.current) box.current.close() }} className="sidebar theme-dark m-0 h-dvh max-h-none w-72 max-w-[85vw] overflow-y-auto p-3 backdrop:bg-black/40">
        <div className="mb-3 flex items-center justify-between pl-2"><img src="/brand/uwr.png" width="255" height="127" alt="Unique World Robotics" className="logo h-9 w-auto" />
          <button type="button" aria-label="Close menu" onClick={() => box.current.close()} className="btn-ghost w-9 justify-center px-0"><X size={18} aria-hidden="true" /></button></div>
        <nav aria-label="Pages"><MenuList person={person} counts={counts} /></nav>
      </dialog>
    </div>
  )
}
