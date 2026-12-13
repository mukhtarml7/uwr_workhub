import { Plus } from 'lucide-react'
import { useStore } from '../data/store'
import { PageHeader } from '../components/ui'
import { FilterBar, IssueList, useIssueFilter } from '../components/issues'
import { openCreate } from '../components/CreateIssue'
import { ImportButton, ExportButton } from '../components/ImportExport'

export default function Issues() {
  const { tasks, me } = useStore()
  const { filter, setFilter, filtered } = useIssueFilter(tasks, { withProject: true })
  const mineOpen = tasks.filter((t) => t.assigneeId === me && t.status !== 'Done').length
  return (
    <>
      <PageHeader
        title="Issues"
        subtitle={`${tasks.length} issues across all projects${me ? ` · ${mineOpen} open and assigned to you` : ''}. Press C to create, Ctrl/Cmd+K to search.`}
        action={
          <div className="flex flex-wrap gap-2">
            <ImportButton />
            <ExportButton issues={filtered} />
            <button className="btn-primary" onClick={() => openCreate()}><Plus size={16} /> Create issue</button>
          </div>
        }
      />
      <FilterBar filter={filter} setFilter={setFilter} showProject />
      <IssueList issues={filtered} showProject />
    </>
  )
}
