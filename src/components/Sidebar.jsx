// The left menu: Home and My day, then the other pages in groups. One group is open at a time, and the one with the current page opens by itself.
import { useEffect, useId, useRef, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { motion } from 'motion/react'
import { ChevronDown, Menu, X } from 'lucide-react'
import { GROUPS, TOP, canSee, navItemFor } from '../data/nav'

const Count = ({ n, on }) => (n > 0 ? <span className={`relative rounded-full px-1.5 text-[11px] font-semibold tabular-nums ${on ? 'bg-board text-board-type' : 'bg-board-tint-2 text-board-type'}`}>{n}</span> : null)

function Item({ n: { to, label, icon: Icon, end }, count, inside, mini, pill }) {
  return (
    <NavLink to={to} end={end} title={mini ? label : undefined} className={`nav-item group relative flex h-10 items-center gap-3 rounded-md text-sm ${mini ? 'justify-center' : inside ? 'pl-10 pr-2.5' : 'px-2.5'}`}>
      {({ isActive }) => (<>
        {isActive && <motion.span layoutId={pill} className="absolute inset-0 rounded-md bg-sun" transition={{ type: 'spring', stiffness: 480, damping: 38 }} aria-hidden="true" />}
        {!inside && <Icon size={18} className="relative shrink-0" aria-hidden="true" />}
        {mini ? <span className="sr-only">{label}</span> : <span className="relative flex-1 truncate">{label}</span>}
        {mini ? count > 0 && <span className="absolute -right-0.5 -top-0.5 rounded-full bg-sun px-1 text-[10px] font-semibold tabular-nums text-on-sun">{count}</span> : <Count n={count} on={isActive} />}
      </>)}
    </NavLink>
  )
}

export function MenuList({ person, counts, mini = false }) {
  const { pathname } = useLocation(), id = useId()
  const here = navItemFor(pathname)
  const top = TOP.filter((n) => canSee(n, person))
  const groups = GROUPS.map((g) => ({ ...g, items: g.items.filter((n) => !n.hidden && canSee(n, person)) })).filter((g) => g.items.length)
  const current = groups.find((g) => GROUPS.find((x) => x.key === g.key).items.includes(here))?.key ?? null
  const [open, setOpen] = useState(() => current ?? localStorage.getItem('wh-group') ?? groups[0]?.key)
  const [seen, setSeen] = useState(current)
  // Going to a page in another group opens that group.
  if (current !== seen) { setSeen(current); if (current) setOpen(current) }
  const toggle = (key) => { const next = open === key ? '' : key; localStorage.setItem('wh-group', next); setOpen(next) }
  if (mini) return (
    <div className="space-y-2">
      {[{ key: 'top', items: top }, ...groups].map((g) => <div key={g.key} className="border-b border-board-line pb-2 last:border-0">{g.items.map((n) => <Item key={n.to} n={n} mini pill={id} count={counts[n.to]} />)}</div>)}
    </div>
  )
  return (
    <ul className="space-y-0.5">
      {top.map((n) => <li key={n.to}><Item n={n} pill={id} count={counts[n.to]} /></li>)}
      {groups.map((g) => {
        if (g.items.length === 1) return <li key={g.key}><Item n={g.items[0]} pill={id} count={counts[g.items[0].to]} /></li>
        const on = open === g.key, Icon = g.icon
        return (
          <li key={g.key}>
            <button type="button" aria-expanded={on} aria-controls={`${id}-${g.key}`} onClick={() => toggle(g.key)} className={`nav-item flex h-10 w-full items-center gap-3 rounded-md px-2.5 text-left text-sm ${g.key === current ? 'font-semibold text-board-type' : ''}`}>
              <Icon size={18} className="shrink-0" aria-hidden="true" />
              <span className="flex-1 truncate">{g.title}</span>
              {!on && <Count n={g.items.reduce((s, n) => s + (counts[n.to] || 0), 0)} />}
              <ChevronDown size={15} aria-hidden="true" className={`shrink-0 transition-transform duration-150 ${on ? '' : '-rotate-90'}`} />
            </button>
            <ul id={`${id}-${g.key}`} hidden={!on} className="mb-1.5 space-y-0.5 pt-0.5">
              {g.items.map((n) => <li key={n.to}><Item n={n} inside pill={id} count={counts[n.to]} /></li>)}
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
        <div className="mb-3 flex items-center justify-between pl-2.5"><p className="font-display text-lg font-bold tracking-tight text-board-type">WorkHub</p>
          <button type="button" aria-label="Close menu" onClick={() => box.current.close()} className="btn-ghost w-9 justify-center px-0"><X size={18} aria-hidden="true" /></button></div>
        <nav aria-label="Pages"><MenuList person={person} counts={counts} /></nav>
      </dialog>
    </div>
  )
}
