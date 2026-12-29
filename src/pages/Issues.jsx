import { Check, Circle, Hammer, Plus, ScanEye } from 'lucide-react'
import { TASK_STATUSES } from '../data/constants'
import { useStore } from '../data/store'
import { PageHeader } from '../components/ui'
import { Stat } from '../components/growth'
import { FilterBar, IssueList, useIssueFilter } from '../components/issues'
import { openCreate } from '../components/CreateIssue'
import { ImportButton, ExportButton } from '../components/ImportExport'

const LOOK = { 'To do': [Circle, 'text-sky-400'], 'In progress': [Hammer, 'text-amber-400'], Review: [ScanEye, 'text-violet-400'], Done: [Check, 'text-emerald-400'] }

export default function Issues() {
  const { tasks, me } = useStore()
  const { filter, setFilter, filtered } = useIssueFilter(tasks, { withProject: true })
  const mineOpen = tasks.filter((t) => t.assigneeId === me && t.status !== 'Done').length
  return (
    <>
      <PageHeader
        title="Issues"
        subtitle={<>{tasks.length} issues across all projects{me ? `, ${mineOpen} open and assigned to you` : ''}.<span className="max-md:hidden"> Press C to create, Ctrl/Cmd+K to search.</span></>}
        action={
          <div className="flex flex-wrap gap-2">
            <ImportButton />
            <ExportButton issues={filtered} />
            <button className="btn-primary" onClick={() => openCreate()}><Plus size={16} /> Create issue</button>
          </div>
        }
      />
      <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4" role="group" aria-label="Status">
        {TASK_STATUSES.map((st) => {
          const [Icon, tone] = LOOK[st] || LOOK['To do']
          const on = filter.status === st
          return <Stat key={st} label={st} value={tasks.filter((t) => t.status === st).length} icon={Icon} tone={tone} pressed={on} onClick={() => setFilter((f) => ({ ...f, status: on ? '' : st }))} />
        })}
      </div>
      <FilterBar filter={filter} setFilter={setFilter} showProject />
      <IssueList issues={filtered} showProject />
    </>
  )
}
