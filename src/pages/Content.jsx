import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useOpenParam } from '../components/useOpenParam'
import { ClipboardCheck, Clapperboard, ExternalLink, FileText, Library, NotebookText, Plus, Wrench } from 'lucide-react'
import { useStore } from '../data/store'
import ContentLibrary from '../components/ContentLibrary'
import Board from '../components/Board'
import { Avatar, Modal, PageHeader, Pills, RecordForm } from '../components/ui'
import { CONTENT_STAGES, CONTENT_TYPES } from '../data/constants'
import { dueLabel } from '../data/dates'

const fields = (members) => {
  const people = members.map((m) => ({ value: m.id, label: m.name }))
  return [
    { name: 'title', label: 'Title', required: true, full: true },
    { name: 'type', label: 'Type', type: 'select', options: CONTENT_TYPES },
    { name: 'stage', label: 'Stage', type: 'select', options: CONTENT_STAGES },
    { name: 'ownerId', label: 'Owner', type: 'select', options: people },
    { name: 'reviewerId', label: 'Reviewer', type: 'select', allowEmpty: true, options: people },
    { name: 'due', label: 'Due date', type: 'date' },
    { name: 'link', label: 'File link (Google Drive, etc.)', type: 'url' },
  ]
}

const TYPE = { Curriculum: [Library, '#8fe0b8'], 'Lesson plan': [NotebookText, '#ffcf45'], Video: [Clapperboard, '#ffab7a'], Worksheet: [FileText, '#8ccbf5'], 'Kit guide': [Wrench, '#c3b3f5'], Assessment: [ClipboardCheck, '#f8c6dc'] }
const icon = (type) => { const I = (TYPE[type] || TYPE.Curriculum)[0]; return <I size={12} aria-hidden="true" /> }

export default function Content() {
  const { content, members, add, update, remove, memberName, isContent, heads, me } = useStore()
  const [params, setParams] = useSearchParams()
  const view = params.get('view') === 'pipeline' ? 'pipeline' : 'files'
  const setView = (v) => setParams(v === 'pipeline' ? { view: v } : {})
  const canEdit = (c) => isContent || c.ownerId === me || c.reviewerId === me
  const [openId, setOpenId] = useOpenParam()
  const [adding, setAdding] = useState(false)
  const editing = adding ? 'new' : content.find((c) => c.id === openId && canEdit(c)) || null
  const setEditing = (c) => { setAdding(c === 'new'); if (c !== 'new') setOpenId(c?.id || '') }
  const [type, setType] = useState('All')
  const items = content.filter((c) => type === 'All' || c.type === type)

  // An open folder has its own banner, like a course page does.
  if (view === 'files' && params.get('folder')) return <ContentLibrary />

  return (
    <>
      <PageHeader
        title="Content"
        subtitle="Teaching files from Google Drive, and new material being made."
        action={isContent && <button className="btn-primary" onClick={() => { setView('pipeline'); setEditing('new') }}><Plus size={16} /> New item</button>}
      />
      <div className="mb-5"><Pills label="Show" value={view} onChange={setView} options={[['files', 'Library'], ['pipeline', 'In the making']]} /></div>
      {view === 'files' ? <ContentLibrary /> : (<>
      <div className="mb-5"><Pills label="Type" value={type} onChange={setType} options={['All', ...CONTENT_TYPES].map((t) => [t, t])} /></div>
      <Board
        columns={CONTENT_STAGES}
        items={items}
        groupBy="stage"
        canMove={canEdit}
        onMove={(id, stage) => { const c = content.find((x) => x.id === id); if (c && canEdit(c)) update('content', id, { stage }) }}
        renderCard={(c) => {
          const due = dueLabel(c.due, c.stage === 'Published')
          const Card = canEdit(c) ? 'button' : 'div'
          return (
            <Card className="w-full text-left" onClick={canEdit(c) ? () => setEditing(c) : undefined}>
              <span className="inline-flex items-center gap-1.5 rounded bg-zinc-800 px-2 py-1 text-[11px] font-medium text-zinc-300">{icon(c.type)}{c.type}</span>
              <p className="mt-2 font-medium leading-snug">{c.title}</p>
              <div className="mt-2 flex items-center justify-between">
                <span className="flex -space-x-1.5">
                  <Avatar name={memberName(c.ownerId)} size="h-6 w-6" />
                  {c.reviewerId && <Avatar name={memberName(c.reviewerId)} size="h-6 w-6" />}
                </span>
                <span className="flex items-center gap-2">
                  {c.link && <a href={c.link} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="text-zinc-400 hover:text-brand-400"><ExternalLink size={13} /></a>}
                  <span className={`text-[11px] ${due.tone}`}>{due.text}</span>
                </span>
              </div>
            </Card>
          )
        }}
      />
      </>)}
      <Modal open={!!editing} title={editing === 'new' ? 'New content item' : 'Edit content item'} onClose={() => setEditing(null)}>
        <RecordForm
          fields={fields(members)}
          initial={editing === 'new' ? { stage: 'Idea', type: 'Lesson plan' } : editing}
          onSubmit={(data) => { if (editing === 'new') add('content', data); else update('content', editing.id, data); setEditing(null) }}
          onDelete={heads('content') && editing && editing !== 'new' ? () => { remove('content', editing.id); setEditing(null) } : undefined}
        />
      </Modal>
    </>
  )
}
