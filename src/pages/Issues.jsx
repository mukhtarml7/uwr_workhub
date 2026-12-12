import { Plus } from 'lucide-react'
import { useStore } from '../data/store'
import { PageHeader } from '../components/ui'
import { FilterBar, IssueList, useIssueFilter } from '../components/issues'
import { openCreate } from '../components/CreateIssue'

export default function Issues() {
  const { tasks, me } = useStore()
  const { filter, setFilter, filtered } = useIssueFilter(tasks, { withProject: true })
  const mineOpen = tasks.filter((t) => t.assigneeId === me && t.status !== 'Done').length
  return (
    <>
      <PageHeader
        title="Issues"
        subtitle={`${tasks.length} issues across all projects${me ? ` · ${mineOpen} open and assigned to you` : ''}. Press C to create, Ctrl/Cmd+K to search.`}
        action={<button className="btn-primary" onClick={() => openCreate()}><Plus size={16} /> Create issue</button>}
      />
      <FilterBar filter={filter} setFilter={setFilter} showProject />
      <IssueList issues={filtered} showProject />
    </>
  )
}
