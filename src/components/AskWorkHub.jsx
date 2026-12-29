// The helper on every page: people ask how to do something and get the steps, with links. The answers come from guideList.js, found by data/ask.js.
// No AI service is behind it, because Mukhtar wants no paid AI.
import { Fragment, useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { RotateCcw, SendHorizontal, X } from 'lucide-react'
import Robot from './Robot'
import { useStore } from '../data/store'
import { areaOf } from '../data/areas'
import { search } from '../data/ask'
import { canFollow } from '../data/guide'
import { GUIDES } from '../data/guideList'
import { NAV_ITEMS, canSee } from '../data/nav'
import { mayRequest } from '../data/requests'

/** The few marks an answer may have: **bold**, [links](/to/a/page) and numbered or dashed lists. Anything else stays plain text. */
function Marks({ text, onGo }) {
  return text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)\s]+\))/).map((t, i) => {
    const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(t)
    if (link) return NAV_ITEMS.some((n) => n.to === link[2].split('?')[0]) ? <Link key={i} to={link[2]} onClick={onGo} className="font-medium text-brand-400 underline underline-offset-4">{link[1]}</Link> : <Fragment key={i}>{link[1]}</Fragment>
    return /^\*\*.+\*\*$/.test(t) ? <strong key={i} className="font-semibold text-zinc-100">{t.slice(2, -2)}</strong> : <Fragment key={i}>{t}</Fragment>
  })
}
function Answer({ text, onGo }) {
  const parts = []
  for (const line of text.split('\n').map((l) => l.trim()).filter(Boolean)) {
    const item = /^(\d+[.)]|[-*•])\s+(.*)/.exec(line), kind = !item ? 'p' : /^\d/.test(item[1]) ? 'ol' : 'ul'
    if (item && parts.at(-1)?.kind === kind) parts.at(-1).rows.push(item[2]); else parts.push({ kind, rows: [item ? item[2] : line] })
  }
  return parts.map(({ kind: K, rows }, i) => (K === 'p' ? <p key={i}><Marks text={rows[0]} onGo={onGo} /></p>
    : <K key={i} className={`space-y-1 pl-5 ${K === 'ol' ? 'list-decimal' : 'list-disc'}`}>{rows.map((r, n) => <li key={n}><Marks text={r} onGo={onGo} /></li>)}</K>))
}

const pageOf = (to) => NAV_ITEMS.find((n) => n.to === to.split('?')[0])
/** The answer as text, and other questions that are close to it. */
const answerTo = (question, page, m) => {
  const head = mayRequest(m), rest = question.toLowerCase().replace(/[^a-z ]/g, '').trim()
  if (/^(hi|hello|hey|salam|good (morning|afternoon|evening))( there| bro)?$/.test(rest)) return { text: 'Hello! What do you want to do in WorkHub?', more: [] }
  if (/^(ok |okay )?(thanks|thank you|thankyou|thx|ok|okay|great|got it|perfect)( bro| so much| a lot)?$/.test(rest)) return { text: 'You’re welcome. Ask me anytime.', more: [] }
  const { hit, more } = search(question, page), others = more.map((d) => d.title)
  if (!hit) return { more: others, text: `${others.length ? 'I’m not sure what you mean. Is it one of these?' : 'I don’t know that one. Try other words, for example “book a class” or “student report”.'}\n${m?.isOwner ? 'If WorkHub can’t do it yet, ask Claude to build it.' : head ? 'If WorkHub can’t do it yet, ask for it on [Requests](/requests).' : 'If it isn’t here, ask your head.'}` }
  const dest = hit.to && pageOf(hit.to), may = hit.steps || hit.area ? canFollow(hit, m) : !dest || canSee(dest, m)
  const last = may ? (dest && hit.page !== page ? `[Open ${dest.label}](${hit.to})` : '')
    : dest?.owner ? '' : `You don’t have access to ${hit.area ? areaOf(hit.area).label : dest.label} for this. ${head ? 'Ask for it on [Requests](/requests).' : 'Ask your head or Mukhtar.'}`
  return { more: others, text: [`**${hit.title}**`, hit.steps ? hit.steps.map((x, n) => `${n + 1}. ${x}`).join('\n') : hit.text, last].filter(Boolean).join('\n') }
}

const STARTERS = ['Book a class', 'Fill in a class report with feedback', 'Free trials', 'Add an enquiry', 'Plan posts', 'Find teaching files', 'Start a project', 'Give a task to someone', 'Own to-do list with subtasks', 'End-of-day report', 'Meeting minutes and actions']

const Choices = ({ titles, onAsk }) => <ul className="flex flex-col items-start gap-2">{titles.map((t) => <li key={t}><button type="button" onClick={() => onAsk(t)} className="min-h-8 rounded-full bg-zinc-800 px-3.5 py-1.5 text-left text-sm text-zinc-100 transition-colors hover:bg-zinc-700">{t}</button></li>)}</ul>

// It sits above the badge that Netlify puts in the bottom right corner of the live site.
export default function AskWorkHub() {
  const { myself, previewing } = useStore()
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const [chat, setChat] = useState([])
  const [text, setText] = useState('')
  const opener = useRef(null), input = useRef(null), end = useRef(null)

  useEffect(() => { if (open) input.current?.focus() }, [open])
  // Show the start of the newest answer, under its question.
  useEffect(() => { end.current?.scrollIntoView({ block: 'start' }) }, [chat])

  const close = () => { setOpen(false); opener.current?.focus() }
  const ask = (question) => {
    const q = question.trim()
    if (!q) return
    setChat([...chat, { q, ...answerTo(q, `/${pathname.split('/')[1]}`, myself) }]); setText('')
    input.current?.focus()
  }
  const clear = () => { setChat([]); input.current?.focus() }
  // On a phone the panel covers the page, so a link closes it. On a wider screen it stays, so the steps can be followed.
  const onGo = () => { if (window.innerWidth < 640) setOpen(false) }
  const starters = STARTERS.map((t) => GUIDES.find((g) => g.title === t)).filter((g) => g && canFollow(g, myself) && canSee(NAV_ITEMS.find((n) => n.to === g.to.split('?')[0]), myself)).slice(0, 5)

  return (
    <div className="print:hidden">
      <button ref={opener} type="button" onClick={() => setOpen(!open)} aria-expanded={open} className={`fixed bottom-16 right-5 z-30 flex h-14 items-center gap-2 rounded-full bg-board py-1.5 pl-2 pr-5 max-sm:w-14 max-sm:justify-center max-sm:px-0 font-display text-base font-bold text-board-type shadow-xl transition-transform hover:-translate-y-0.5 ${open ? 'max-sm:hidden' : ''}`}>
        <Robot size={40} /> <span className="max-sm:sr-only">Ask</span>
      </button>
      {open && (
        <section role="dialog" aria-label="Ask WorkHub" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }}
          className="anim-pop panel fixed inset-x-3 bottom-14 z-40 flex h-[min(36rem,calc(100dvh-8rem))] flex-col overflow-hidden shadow-xl sm:inset-x-auto sm:bottom-32 sm:h-[min(36rem,calc(100dvh-13rem))] sm:right-5 sm:w-[25rem]">
          <header className="flex items-center gap-2 bg-board px-4 py-3 text-board-type">
            <Robot size={32} />
            <h2 className="flex-1 font-display text-lg font-bold tracking-tight text-inherit">Ask WorkHub</h2>
            {chat.length > 0 && <button type="button" onClick={clear} aria-label="Start again" className="rounded-md p-2 hover:bg-white/10"><RotateCcw size={16} /></button>}
            <button type="button" onClick={close} aria-label="Close Ask WorkHub" className="rounded-md p-2 hover:bg-white/10"><X size={18} /></button>
          </header>
          <div className="flex-1 overflow-y-auto p-4 text-sm leading-relaxed text-zinc-200" tabIndex={0} role="region" aria-label="Questions and answers">
            <p>What do you want to do? Write it in your own words and I’ll show you the steps.</p>
            {!chat.length && starters.length > 0 && <div className="mt-3"><Choices titles={starters.map((g) => g.title)} onAsk={ask} /></div>}
            <div role="log" aria-label="Chat" className="mt-4 space-y-4">
              {chat.map((m, i) => (
                <div key={i} ref={i === chat.length - 1 ? end : null} className="scroll-mt-3 space-y-3">
                  <p className="ml-auto w-fit max-w-[85%] whitespace-pre-line break-words rounded-lg bg-sun px-3.5 py-2 text-on-sun"><span className="sr-only">You: </span>{m.q}</p>
                  <div className="space-y-2 break-words"><span className="sr-only">WorkHub: </span><Answer text={m.text} onGo={onGo} /></div>
                  {m.more.length > 0 && <div><p className="mb-1.5 text-xs text-zinc-500">{m.text.startsWith('**') ? 'You can also ask' : 'Press the one you mean'}</p><Choices titles={m.more} onAsk={ask} /></div>}
                </div>
              ))}
            </div>
          </div>
          <form onSubmit={(e) => { e.preventDefault(); ask(text) }} className="border-t border-zinc-700/70 p-3">
            <div className="flex items-end gap-2">
              <textarea ref={input} rows={1} maxLength={1000} aria-label="Your question" placeholder="How do I…" className="input field-sizing-content max-h-28 min-h-10 flex-1 resize-none" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); ask(text) } }} />
              <button type="submit" disabled={!text.trim()} aria-label="Send question" className="btn-primary h-10 w-10 shrink-0 justify-center p-0"><SendHorizontal size={17} /></button>
            </div>
            <p className="mt-2 text-xs text-zinc-500">It knows how WorkHub works. It can’t look up your classes or students.{previewing ? ' You are previewing someone else.' : ''}</p>
          </form>
        </section>
      )}
    </div>
  )
}
