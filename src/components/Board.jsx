import { useState } from 'react'

/** Simple drag-and-drop board. columns: string[]; items need .id and the field named by `groupBy`. */
export default function Board({ columns, items, groupBy, onMove, renderCard, onAdd }) {
  const [over, setOver] = useState(null)
  return (
    <div className="grid auto-cols-[minmax(200px,1fr)] grid-flow-col gap-4 overflow-x-auto pb-2">
      {columns.map((col) => {
        const colItems = items.filter((i) => i[groupBy] === col)
        return (
          <div
            key={col}
            onDragOver={(e) => { e.preventDefault(); setOver(col) }}
            onDragLeave={() => setOver(null)}
            onDrop={(e) => {
              e.preventDefault()
              setOver(null)
              const id = e.dataTransfer.getData('text/plain')
              if (id) onMove(id, col)
            }}
            className={`flex min-h-64 flex-col rounded-2xl border p-3 transition ${over === col ? 'border-brand-500/60 bg-brand-500/5' : 'border-white/10 bg-zinc-900/40'}`}
          >
            <div className="mb-3 flex items-center justify-between px-1">
              <h3 className="text-sm font-medium text-zinc-300">{col}</h3>
              <span className="rounded-full bg-white/5 px-2 text-xs text-zinc-400">{colItems.length}</span>
            </div>
            <div className="flex flex-col gap-2">
              {colItems.map((item) => (
                <div
                  key={item.id}
                  draggable
                  onDragStart={(e) => e.dataTransfer.setData('text/plain', item.id)}
                  className="cursor-grab rounded-xl border border-white/10 bg-zinc-900 p-3 shadow-sm hover:border-white/20 active:cursor-grabbing"
                >
                  {renderCard(item)}
                </div>
              ))}
              {onAdd && <button onClick={() => onAdd(col)} className="rounded-lg px-2 py-1.5 text-left text-xs text-zinc-500 hover:bg-white/5 hover:text-zinc-300">+ Create issue</button>}
            </div>
          </div>
        )
      })}
    </div>
  )
}
