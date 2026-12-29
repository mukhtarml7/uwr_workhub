// Where you are: Home / Students / Layla. Every part before the last is a link, and Back goes to the page you came from.
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { useStore } from '../data/store'
import { navItemFor } from '../data/nav'

/** [label, address] for each step under Home. */
// eslint-disable-next-line react-refresh/only-export-components
export function useTrail() {
  const { pathname } = useLocation()
  const { projects, competitions, schoolGroups, students, courses, meetings } = useStore()
  const page = navItemFor(pathname)
  if (!page || page.to === '/') return []
  const [, area, id, sub] = pathname.split('/')
  const row = id && { projects, competitions, schools: schoolGroups, students, courses, meetings }[area]?.find((x) => x.id === id)
  return [[page.label, page.to], ...(id ? [[row?.name ?? row?.title ?? 'Not found', `${page.to}/${id}`]] : []), ...(sub === 'report' ? [['Report', pathname]] : [])]
}

export default function Crumbs() {
  const trail = useTrail(), navigate = useNavigate()
  if (!trail.length) return null
  // idx counts the pages opened in this tab. On the first one there is nothing to go back to, so go one step up.
  const back = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate(trail.at(-2)?.[1] ?? '/'))
  return (
    <div className="mb-3 flex items-center gap-2 text-sm print:hidden">
      <button type="button" onClick={back} className="btn-ghost -ml-2 h-8 gap-1.5 px-2"><ArrowLeft size={15} aria-hidden="true" /> Back</button>
      <span aria-hidden="true" className="h-4 w-px shrink-0 bg-zinc-700" />
      <nav aria-label="Breadcrumb" className="min-w-0">
        <ol className="flex min-w-0 items-center">
          {[['Home', '/'], ...trail].map(([label, to], i) => (
            <li key={to} className={`flex items-center ${i === trail.length ? 'min-w-0' : 'shrink-0'}`}>
              {i > 0 && <span aria-hidden="true" className="px-0.5 text-zinc-500">/</span>}
              {i === trail.length ? <span aria-current="page" className="truncate px-1.5 py-1 font-medium text-zinc-200">{label}</span> : <Link to={to} className="rounded px-1.5 py-1 text-zinc-500 hover:text-zinc-100 hover:underline">{label}</Link>}
            </li>
          ))}
        </ol>
      </nav>
    </div>
  )
}
