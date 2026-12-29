// To-do lists as pages: the lists on the left, the open one on the right. Type, press Enter, press Tab to go a step in.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, CalendarDays, Check, Highlighter, IndentDecrease, IndentIncrease, Plus, Redo2, Repeat, Search, Trash2, Undo2, X } from 'lucide-react'
import { useStore } from '../data/store'
import { addDaysIso, dueLabel, fmtDate, mondayOf, today } from '../data/dates'
import { REPEATS, dayOf, readTodo, repeatLabel, weekTitle } from '../data/todos'
import * as O from '../data/outline'
import { celebrate } from '../data/celebrate'
import { EmptyState } from './ui'

const monthOf = (stamp) => new Date(stamp || Date.now()).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })

/** The square box in front of a line. */
function Box({ done, label, onClick, disabled }) {
  return (
    <button type="button" role="checkbox" aria-checked={done} aria-label={label} onClick={onClick} disabled={disabled} className="flex h-8 w-7 shrink-0 items-center justify-center rounded">
      <span className={`flex h-[1.15rem] w-[1.15rem] items-center justify-center rounded border-[1.5px] ${done ? 'border-brand-500 bg-brand-500 text-on-brand' : 'border-zinc-500 bg-zinc-900'}`}>{done && <Check size={13} strokeWidth={3} aria-hidden="true" />}</span>
    </button>
  )
}

const DueChip = ({ line }) => (line.due || line.repeat) && (
  <span className={`flex items-center gap-1 whitespace-nowrap text-xs ${line.doneAt ? 'text-zinc-500' : dueLabel(line.due).tone}`}>
    {line.repeat ? <Repeat size={12} aria-hidden="true" /> : <CalendarDays size={12} aria-hidden="true" />}{line.doneAt ? fmtDate(line.due) : dueLabel(line.due).text}{line.repeat && <span className="sr-only">, {repeatLabel(line.repeat)}</span>}
  </span>
)

const textLook = (l, heading) => `${l.doneAt ? 'text-zinc-500 line-through' : l.mark ? 'text-on-sun' : 'text-zinc-100'} ${l.mark && !l.doneAt ? 'bg-sun' : 'bg-transparent'} ${heading && !l.level ? 'font-semibold' : ''}`
const indentOf = (level) => ({ paddingInlineStart: `calc(${level} * clamp(0.9rem, 3vw, 1.75rem))` })

/** A list someone else wrote, to read. */
export function Outline({ lines }) {
  return (
    <ul className="space-y-0.5">
      {lines.map((l, i) => l.text.trim() && (
        <li key={l.id} style={indentOf(l.level)} className="flex items-start gap-2 text-sm">
          <span role="img" aria-label={l.doneAt ? 'Done' : 'Not done'} className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${l.doneAt ? 'border-brand-500 bg-brand-500 text-on-brand' : 'border-zinc-500'}`}>{l.doneAt && <Check size={11} strokeWidth={3} />}</span>
          <span className={`min-w-0 break-words rounded px-1 ${textLook(l, !O.isLeaf(lines, i))}`}>{l.text}</span><DueChip line={l} />
        </li>
      ))}
    </ul>
  )
}

function Tool({ icon: Icon, label, keys, ...rest }) {
  // Keep the cursor in the text while a tool is used.
  return <button type="button" aria-label={label} title={keys ? `${label} (${keys})` : label} onMouseDown={(e) => e.preventDefault()} className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-300 hover:bg-zinc-800 aria-pressed:bg-sun aria-pressed:text-on-sun aria-expanded:bg-zinc-800 disabled:text-zinc-600 disabled:hover:bg-transparent" {...rest}><Icon size={17} aria-hidden="true" /></button>
}

/** Keeps a page saved while someone types: a moment after the last change, and at once when they leave. */
function useAutosave(list, save) {
  const [state, setState] = useState('saved')
  const pending = useRef(null), timer = useRef(0), touched = useRef(0), saver = useRef(save)
  useEffect(() => { saver.current = save }, [save])
  const flush = useCallback(async () => {
    clearTimeout(timer.current)
    const patch = pending.current; if (!patch) return
    pending.current = null
    const ok = await saver.current(list.id, patch)
    if (ok) { if (!pending.current) setState('saved'); return }
    // Couldn't save: keep the words and try again, newest words first.
    pending.current = { ...patch, ...pending.current }; setState('failed'); timer.current = setTimeout(flush, 5000)
  }, [list.id])
  const queue = useCallback((patch) => {
    pending.current = { ...pending.current, ...patch }; touched.current = Date.now(); setState('saving')
    clearTimeout(timer.current); timer.current = setTimeout(flush, 600)
  }, [flush])
  useEffect(() => {
    const leave = () => { if (document.visibilityState === 'hidden') flush() }
    document.addEventListener('visibilitychange', leave); window.addEventListener('pagehide', flush)
    return () => { document.removeEventListener('visibilitychange', leave); window.removeEventListener('pagehide', flush); flush() }
  }, [flush])
  const idle = useCallback(() => !pending.current && Date.now() - touched.current > 4000, [])
  return { state, queue, flush, idle }
}

function Pad({ list, older, readOnly, suggestions, sees, onCarry, onDelete }) {
  const { update } = useStore()
  const { state, queue, idle } = useAutosave(list, useCallback((id, p) => update('todoLists', id, p), [update]))
  const [lines, setLines] = useState(() => (list.lines.length ? list.lines : [O.newLine()]))
  const [title, setTitle] = useState(list.title)
  const [cur, setCur] = useState('')
  const [dating, setDating] = useState(false)
  const [past, setPast] = useState([]), [future, setFuture] = useState([])
  const boxes = useRef(new Map()), want = useRef(null), typing = useRef({ id: '', at: 0 }), start = useRef(''), free = useRef(false)
  const t0 = today()

  // Changes made on another device or tab, once this one has been quiet for a moment.
  useEffect(() => {
    const take = () => {
      if (!idle()) return false
      setLines((now) => (JSON.stringify(now) === JSON.stringify(list.lines) || (!list.lines.length && now.length === 1 && !now[0].text) ? now : list.lines.length ? list.lines : [O.newLine()])); setTitle(list.title)
      return true
    }
    if (take()) return undefined
    const t = setInterval(() => { if (take()) clearInterval(t) }, 1500)
    return () => clearInterval(t)
  }, [list.lines, list.title, idle])

  useLayoutEffect(() => {
    if (!want.current) return
    const el = boxes.current.get(want.current.id), at = want.current.at
    want.current = null
    if (el) { el.focus(); const p = at === 'end' ? el.value.length : at; el.setSelectionRange(p, p) }
  })

  /** Every change goes through here, so every change can be undone. Typing in one line undoes in one go. */
  const change = (next, { focus, at = 'end', typed } = {}) => {
    if (readOnly || next === lines) return
    const same = typed && typing.current.id === typed && Date.now() - typing.current.at < 2000
    typing.current = { id: typed || '', at: Date.now() }
    if (!same) setPast((p) => [...p.slice(-99), lines])
    setFuture([]); setLines(next); queue({ lines: next })
    if (focus) want.current = { id: focus, at }
  }
  const step = (from, setFrom, setTo) => {
    if (!from.length) return
    const next = from.at(-1)
    setFrom(from.slice(0, -1)); setTo((x) => [...x, lines]); setLines(next); queue({ lines: next }); typing.current = { id: '', at: 0 }
    if (cur) want.current = { id: next.some((l) => l.id === cur) ? cur : next.at(-1)?.id, at: 'end' }
  }
  const undo = () => step(past, setPast, setFuture), redo = () => step(future, setFuture, setPast)

  const at = lines.findIndex((l) => l.id === cur), line = lines[at]
  const act = (next) => change(next, { focus: cur })
  /** "Leadership meeting - Tuesday" gets Tuesday's date. The words stay as typed. */
  const readDate = (l) => { const got = l.due || l.text === start.current ? {} : readTodo(l.text); return got.due ? { due: got.due, repeat: got.repeat || '' } : null }
  const tickAt = (i) => {
    const next = O.tick(lines, i, t0); change(next)
    const p = O.progress(next)
    if (!lines[i].doneAt && p.total > 2 && p.done === p.total) celebrate()
  }
  const addAfter = (text) => { const l = O.newLine(text), last = lines.at(-1); change(last && !last.text ? [...lines.slice(0, -1), { ...last, text, level: 0 }] : [...lines, l]) }

  const onKey = (e, i) => {
    const l = lines[i], el = e.currentTarget, a = el.selectionStart, z = el.selectionEnd, mod = e.metaKey || e.ctrlKey, k = e.key
    const stop = () => e.preventDefault()
    if (e.nativeEvent.isComposing) return
    if (mod && k.toLowerCase() === 'z') { stop(); return e.shiftKey ? redo() : undo() }
    if (mod && k.toLowerCase() === 'y') { stop(); return redo() }
    if (mod && k === 'Enter') { stop(); want.current = { id: l.id, at: a }; return tickAt(i) }
    if (mod && e.shiftKey && k.toLowerCase() === 'h') { stop(); return change(O.patch(lines, i, { mark: !l.mark }), { focus: l.id, at: a }) }
    if (e.altKey && (k === 'ArrowUp' || k === 'ArrowDown')) { stop(); return change(O.move(lines, i, k === 'ArrowUp' ? -1 : 1), { focus: l.id, at: a }) }
    if (k === 'Escape') { free.current = true; return }
    if (k === 'Tab' && !free.current && !mod && !e.altKey) {
      // Tab goes in and out a step. When it can't, or after Escape, it moves on as usual.
      const next = O.shift(lines, i, e.shiftKey ? -1 : 1)
      if (next !== lines) { stop(); change(next, { focus: l.id, at: a }) }
      return
    }
    if (k === 'Enter' && !e.shiftKey) {
      stop()
      if (!l.text && l.level) return change(O.shift(lines, i, -1), { focus: l.id })
      const fresh = O.newLine(l.text.slice(z), z >= l.text.length && !O.isLeaf(lines, i) ? l.level + 1 : l.level)
      const kept = { ...l, text: l.text.slice(0, a) }
      return change([...lines.slice(0, i), { ...kept, ...readDate(kept) }, fresh, ...lines.slice(i + 1)], { focus: fresh.id, at: 0 })
    }
    if (k === 'Backspace' && a === 0 && z === 0) {
      if (l.level) { stop(); return change(O.shift(lines, i, -1), { focus: l.id, at: 0 }) }
      if (i > 0) { stop(); const up = lines[i - 1]; return change(O.remove(O.patch(lines, i - 1, { text: up.text + l.text }), i), { focus: up.id, at: up.text.length }) }
      if (!l.text && lines.length > 1) { stop(); return change(O.remove(lines, i), { focus: lines[1].id, at: 0 }) }
      return
    }
    const oneRow = el.offsetHeight < 44
    if (k === 'ArrowUp' && i > 0 && (oneRow || a === 0)) { stop(); boxes.current.get(lines[i - 1].id)?.focus() }
    if (k === 'ArrowDown' && i < lines.length - 1 && (oneRow || a === l.text.length)) { stop(); boxes.current.get(lines[i + 1].id)?.focus() }
  }
  const onPaste = (e, i) => {
    const rows = O.readPaste(e.clipboardData.getData('text/html'), e.clipboardData.getData('text/plain'))
    if (rows.length < 2) return
    e.preventDefault()
    const l = lines[i], now = new Date().toISOString()
    const fresh = rows.map((r) => O.newLine(r.text, r.level + l.level, { doneAt: r.done ? now : '' }))
    change(O.tidy([...lines.slice(0, l.text ? i + 1 : i), ...fresh, ...lines.slice(i + 1)]), { focus: fresh.at(-1).id })
  }

  const p = O.progress(lines)
  const ideas = suggestions.filter((s) => !lines.some((l) => l.text === s.label)).slice(0, 4)
  const quick = [['Today', t0], ['Tomorrow', addDaysIso(t0, 1)], ['Next week', addDaysIso(mondayOf(t0), 7)], ['No date', '']]

  return (
    <div className="flex min-h-[30rem] flex-col">
      <div role="toolbar" aria-label="List tools" className="sticky top-0 z-10 flex flex-wrap items-center gap-0.5 rounded-t-lg border-b border-zinc-700/70 bg-zinc-900 px-3 py-2">
        <Tool icon={Undo2} label="Undo" keys="Ctrl or ⌘ Z" disabled={!past.length} onClick={undo} />
        <Tool icon={Redo2} label="Redo" disabled={!future.length} onClick={redo} />
        <span className="mx-1 h-5 w-px bg-zinc-700" />
        <Tool icon={IndentIncrease} label="Make it a subtask" keys="Tab" disabled={!line || !O.canIndent(lines, at)} onClick={() => act(O.shift(lines, at, 1))} />
        <Tool icon={IndentDecrease} label="Move it back out" keys="Shift Tab" disabled={!line?.level} onClick={() => act(O.shift(lines, at, -1))} />
        <Tool icon={ArrowUp} label="Move line up" keys="Alt ↑" disabled={!line} onClick={() => act(O.move(lines, at, -1))} />
        <Tool icon={ArrowDown} label="Move line down" keys="Alt ↓" disabled={!line} onClick={() => act(O.move(lines, at, 1))} />
        <span className="mx-1 h-5 w-px bg-zinc-700" />
        <Tool icon={Highlighter} label="Highlight" keys="Ctrl or ⌘ Shift H" disabled={!line} aria-pressed={!!line?.mark} onClick={() => act(O.patch(lines, at, { mark: !line.mark }))} />
        <Tool icon={CalendarDays} label="Date and repeat" disabled={!line} aria-expanded={dating && !!line} onClick={() => setDating((d) => !d)} />
        <Tool icon={X} label="Remove line" disabled={!line} onClick={() => { const next = O.remove(lines, at, true); change(next.length ? next : [O.newLine()], { focus: (next[at] || next.at(-1))?.id }) }} />
        <span role="status" className={`ml-auto px-1 text-xs ${state === 'failed' ? 'text-rose-400' : 'text-zinc-500'}`}>{readOnly ? 'Preview' : state === 'saved' ? 'All changes saved' : state === 'saving' ? 'Saving' : 'Not saved yet. Trying again.'}</span>
        <button type="button" aria-label="Delete this list" title="Delete this list" onClick={onDelete} disabled={readOnly} className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-400 hover:bg-rose-500/10 hover:text-rose-400"><Trash2 size={16} aria-hidden="true" /></button>
        {dating && line && (
          <div role="group" aria-label={`Date for ${line.text || 'this line'}`} className="mt-1 flex w-full flex-wrap items-center gap-2 border-t border-zinc-700/70 pt-2">
            {quick.map(([l, d]) => <button key={l} type="button" aria-pressed={line.due === d} onClick={() => change(O.patch(lines, at, { due: d, ...(!d && { repeat: '' }) }))} className={`rounded px-3 py-1.5 text-sm ${line.due === d ? 'bg-brand-500 font-medium text-on-brand' : 'bg-zinc-800 text-zinc-300 hover:underline'}`}>{l}</button>)}
            <input aria-label="Date" type="date" className="input h-9 w-40" value={line.due} onChange={(e) => change(O.patch(lines, at, { due: e.target.value }))} />
            <select aria-label="Repeat" className="input h-9 w-44" value={line.repeat} onChange={(e) => change(O.patch(lines, at, { repeat: e.target.value, ...(e.target.value && !line.due && { due: t0 }) }))}>{REPEATS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          </div>
        )}
      </div>

      <div className="flex-1 px-4 pb-6 pt-5 sm:px-8">
        <input aria-label="List name" value={title} maxLength={200} readOnly={readOnly} onChange={(e) => { setTitle(e.target.value); queue({ title: e.target.value.trim() || 'To-do' }) }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); boxes.current.get(lines[0]?.id)?.focus() } }}
          className="w-full rounded bg-transparent text-2xl font-semibold text-zinc-100" />
        <p className="mb-4 mt-1 text-sm text-zinc-500">{p.total ? `${p.done} of ${p.total} done. ` : ''}{sees}</p>

        {older && !p.total && !readOnly && (
          <button type="button" onClick={onCarry} className="btn-primary mb-4 h-auto min-h-9 whitespace-normal py-2 text-left">Bring over the {older.count} not finished from “{older.title}”</button>
        )}

        <ul aria-label={title} aria-describedby="pad-help">
          {lines.map((l, i) => {
            const leaf = O.isLeaf(lines, i)
            return (
              <li key={l.id} style={indentOf(l.level)} className="flex items-start gap-1">
                <Box done={!!l.doneAt} label={l.text || 'Empty line'} disabled={readOnly || !l.text.trim()} onClick={() => tickAt(i)} />
                <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 py-0.5">
                  {/* The hidden copy of the text gives the box its height and width, so long lines wrap. */}
                  <span className="relative inline-grid min-w-0 max-w-full text-base leading-6 after:invisible after:col-start-1 after:row-start-1 after:whitespace-pre-wrap after:break-words after:px-1 after:py-0.5 after:content-[attr(data-text)_'_'] [overflow-wrap:anywhere]" data-text={l.text || (i === 0 && lines.length === 1 ? 'Type your first to-do' : 'To-do'.repeat(3))}>
                    <textarea ref={(el) => { if (el) boxes.current.set(l.id, el); else boxes.current.delete(l.id) }} rows={1} cols={1} value={l.text} readOnly={readOnly} maxLength={500}
                      aria-label={`${l.level ? `Subtask, step ${l.level}` : 'To-do'}, line ${i + 1}`} placeholder={lines.length === 1 ? 'Type your first to-do' : i === lines.length - 1 ? 'To-do' : ''}
                      onFocus={() => { setCur(l.id); start.current = l.text; free.current = false }}
                      onBlur={() => { const d = !readOnly && readDate(l); if (d) change(O.patch(lines, i, d), { typed: l.id }) }}
                      onChange={(e) => { const text = e.target.value.replace(/\n/g, ' '); change(O.patch(lines, i, { text }), { typed: l.id }) }}
                      onKeyDown={(e) => onKey(e, i)} onPaste={(e) => onPaste(e, i)}
                      className={`col-start-1 row-start-1 h-full w-full resize-none overflow-hidden rounded px-1 py-0.5 placeholder:text-zinc-500 ${textLook(l, !leaf)}`} />
                  </span>
                  <DueChip line={l} />
                </span>
              </li>
            )
          })}
        </ul>
        {!readOnly && <button type="button" onClick={() => { const l = O.newLine('', 0); if (lines.at(-1)?.text) change([...lines, l], { focus: l.id }); else boxes.current.get(lines.at(-1)?.id)?.focus() }} className="mt-1 flex min-h-8 items-center gap-2 rounded pl-1.5 pr-3 text-sm text-zinc-500 hover:text-zinc-200"><Plus size={16} aria-hidden="true" /> Add a line</button>}

        {ideas.length > 0 && !readOnly && (
          <div className="mt-6 flex flex-wrap items-center gap-1.5">
            <span className="mr-1 flex items-center gap-1 text-xs text-zinc-500">Add from your work:</span>
            {ideas.map((s) => <button key={s.id} type="button" onClick={() => addAfter(s.label)} className="min-h-6 rounded border border-zinc-700 px-2.5 py-1 text-left text-xs text-zinc-300 hover:border-brand-500 hover:text-brand-400"><span className="sr-only">Add </span>{s.label}</button>)}
          </div>
        )}
      </div>
      <p id="pad-help" className="border-t border-zinc-700/70 px-4 py-2.5 text-xs text-zinc-500 sm:px-8">Enter: new line. Tab: subtask. Shift Tab: back out. Press Esc first to leave the list with Tab. End a line with a day, like “Tuesday”, and it gets that date.</p>
    </div>
  )
}

export default function TodoPad({ suggestions = [], sees }) {
  const { me, todoLists, previewing, add, update, remove } = useStore()
  const [picked, setPicked] = useState('')
  const [q, setQ] = useState('')
  const mine = useMemo(() => todoLists.filter((l) => l.memberId === me).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))), [todoLists, me])
  const list = mine.find((l) => l.id === picked) || mine[0]
  const words = q.trim().toLowerCase()
  const found = words ? mine.filter((l) => l.title.toLowerCase().includes(words) || l.lines.some((x) => x.text.toLowerCase().includes(words))) : mine
  const months = [...new Set(found.map((l) => monthOf(l.createdAt)))]
  const making = useRef(false)

  const create = async () => {
    if (making.current) return
    making.current = true
    const week = weekTitle(), name = mine.some((l) => l.title === week) ? `To-do ${fmtDate(today())}` : week
    const rec = await add('todoLists', { memberId: me, title: name, lines: [] })
    making.current = false
    if (rec) { setPicked(rec.id); setQ('') }
  }
  // What an empty list can take over from the one before it.
  const before = list && mine[mine.indexOf(list) + 1]
  const open = before && O.splitOpen(before.lines).open
  const older = open?.length ? { count: O.progress(open).total, title: before.title } : null
  const [round, setRound] = useState(0) // starts the page afresh after bringing lines over
  const carry = async () => {
    const { open: go, rest } = O.splitOpen(before.lines)
    // The new list first: if that fails, nothing has left the old one.
    if (await update('todoLists', list.id, { lines: go })) { setRound((r) => r + 1); await update('todoLists', before.id, { lines: rest }) }
  }
  const del = () => {
    const n = O.progress(list.lines).total
    if (n && !window.confirm(`Delete “${list.title}” and its ${n} to-do${n === 1 ? '' : 's'}? This can’t be undone.`)) return
    remove('todoLists', list.id); setPicked('')
  }

  if (!list) return (
    <section aria-label="My to-dos" className="panel p-6">
      <EmptyState text={`Start this week’s list and type away. ${sees}`} />
      {!previewing && <p className="mt-4 text-center"><button className="btn-primary" onClick={create}><Plus size={16} aria-hidden="true" /> Start {weekTitle()}</button></p>}
    </section>
  )
  return (
    <section aria-label="My to-dos" className="grid gap-4 lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-start">
      <div className="flex flex-col gap-3">
        <div className="flex gap-2">
          <select aria-label="Open a list" value={list.id} onChange={(e) => setPicked(e.target.value)} className="input lg:hidden">{mine.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}</select>
          <button className="btn-primary shrink-0 lg:w-full lg:justify-center" onClick={create} disabled={!!previewing}><Plus size={16} aria-hidden="true" /> New list</button>
        </div>
        <div className="hidden lg:block">
          {mine.length > 3 && <div className="relative mb-3"><Search size={15} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" /><input type="search" aria-label="Search my lists" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search my lists" className="input pl-9" /></div>}
          <nav aria-label="My lists" className="max-h-[70vh] space-y-4 overflow-y-auto p-0.5">
            {months.map((m) => (
              <div key={m}>
                <h3 className="mb-1.5 text-xs font-medium text-zinc-500">{m}</h3>
                <ul className="space-y-1.5">
                  {found.filter((l) => monthOf(l.createdAt) === m).map((l) => {
                    const p = O.progress(l.lines), on = l.id === list.id
                    return (
                      <li key={l.id}><button type="button" aria-current={on ? 'true' : undefined} onClick={() => setPicked(l.id)} className={`w-full rounded-lg p-3 text-left ${on ? 'panel' : 'hover:bg-zinc-800'}`}>
                        <span className="block font-medium text-zinc-100">{l.title}</span>
                        <span className="mt-0.5 line-clamp-2 text-xs text-zinc-500">{l.lines.filter((x) => x.text).slice(0, 8).map((x) => x.text).join(', ') || 'Empty'}</span>
                        <span className="mt-1 block text-xs text-zinc-500">{p.total ? `${p.done} of ${p.total} done` : fmtDate(dayOf(l.createdAt))}</span>
                      </button></li>
                    )
                  })}
                </ul>
              </div>
            ))}
            {!found.length && <p className="text-sm text-zinc-500">Nothing matches.</p>}
          </nav>
        </div>
      </div>
      <div className="panel min-w-0"><Pad key={list.id + round} list={list} older={older} readOnly={!!previewing} suggestions={suggestions} sees={sees} onCarry={carry} onDelete={del} /></div>
    </section>
  )
}
