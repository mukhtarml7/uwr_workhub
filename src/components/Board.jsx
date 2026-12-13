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
            className={`flex min-h-64 flex-col rounded-xl border p-2.5 transition duration-200 ${over === col ? 'border-brand-500/50 bg-brand-500/[0.06]' : 'border-zinc-700/60 bg-zinc-800/60'}`}
          >
            <div className="mb-3 flex items-center justify-between px-1">
              <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-zinc-400">{col}</h3>
              <span className="rounded-full bg-white/5 px-2 text-xs text-zinc-400">{colItems.length}</span>
            </div>
            <div className="flex flex-col gap-2">
              {colItems.map((item) => (
                <div
                  key={item.id}
                  draggable
                  onDragStart={(e) => e.dataTransfer.setData('text/plain', item.id)}
                  className="anim-item lift cursor-grab rounded-lg border border-white/[0.07] bg-zinc-900 p-3 shadow-[0_1px_2px_rgb(16_24_40/0.05)] active:cursor-grabbing active:rotate-[0.5deg]"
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
