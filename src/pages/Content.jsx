import { useState } from 'react'
import { ExternalLink, Plus } from 'lucide-react'
import { useStore } from '../data/store'
import Board from '../components/Board'
import { Avatar, Modal, PageHeader, RecordForm } from '../components/ui'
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

export default function Content() {
  const { content, members, add, update, remove, memberName } = useStore()
  const [editing, setEditing] = useState(null)
  const [type, setType] = useState('All')
  const items = content.filter((c) => type === 'All' || c.type === type)

  return (
    <>
      <PageHeader
        title="Content development"
        subtitle="Drag items through the pipeline as they move from idea to published."
        action={<button className="btn-primary" onClick={() => setEditing('new')}><Plus size={16} /> New item</button>}
      />
      <div className="mb-4 flex flex-wrap gap-2">
        {['All', ...CONTENT_TYPES].map((t) => (
          <button key={t} onClick={() => setType(t)} className={`rounded-full px-3 py-1 text-sm ${type === t ? 'bg-white/[0.08] text-zinc-100 ring-1 ring-inset ring-white/10' : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'}`}>{t}</button>
        ))}
      </div>
      <Board
        columns={CONTENT_STAGES}
        items={items}
        groupBy="stage"
        onMove={(id, stage) => update('content', id, { stage })}
        renderCard={(c) => {
          const due = dueLabel(c.due, c.stage === 'Published')
          return (
            <button className="w-full text-left" onClick={() => setEditing(c)}>
              <p className="text-[11px] uppercase tracking-wide text-zinc-500">{c.type}</p>
              <p className="mt-0.5 text-sm">{c.title}</p>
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
            </button>
          )
        }}
      />
      <Modal open={!!editing} title={editing === 'new' ? 'New content item' : 'Edit content item'} onClose={() => setEditing(null)}>
        <RecordForm
          fields={fields(members)}
          initial={editing === 'new' ? { stage: 'Idea', type: 'Lesson plan' } : editing}
          onSubmit={(data) => { if (editing === 'new') add('content', data); else update('content', editing.id, data); setEditing(null) }}
          onDelete={editing && editing !== 'new' ? () => { remove('content', editing.id); setEditing(null) } : undefined}
        />
      </Modal>
    </>
  )
}
