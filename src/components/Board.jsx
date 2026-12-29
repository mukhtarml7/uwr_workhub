import { useState } from 'react'

/** Simple drag-and-drop board. columns: string[]; items need .id and the field named by `groupBy`. */
export default function Board({ columns, items, groupBy, onMove, renderCard, onAdd, canMove = () => true }) {
  const [over, setOver] = useState(null)
  return (
    <div className="grid auto-cols-[82%] grid-flow-col gap-4 overflow-x-auto max-sm:snap-x max-sm:snap-mandatory sm:auto-cols-[minmax(200px,1fr)] pb-2">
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
            className={`flex min-h-64 snap-start flex-col rounded-lg border p-2.5 transition duration-200 ${over === col ? 'border-brand-500/50 bg-brand-500/[0.06]' : 'border-transparent bg-zinc-800/70'}`}
          >
            <div className="mb-3 flex items-center justify-between px-1">
              <h2 className="font-display text-base font-bold tracking-tight">{col}</h2>
              <span className="rounded-full bg-zinc-900 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-zinc-300">{colItems.length}</span>
            </div>
            <div className="flex flex-col gap-2">
              {colItems.map((item) => (
                <div
                  key={item.id}
                  draggable={canMove(item)}
                  onDragStart={(e) => e.dataTransfer.setData('text/plain', item.id)}
                  className={`anim-item lift ${canMove(item) ? 'cursor-grab active:cursor-grabbing' : ''} rounded-md bg-zinc-900 p-3.5 shadow-[var(--shadow-stock)] active:rotate-[0.5deg]`}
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
