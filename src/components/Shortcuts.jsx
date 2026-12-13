import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Modal } from './ui'
import { getThemeChoice, isDark, setTheme } from '../data/theme'

const GO = { h: ['/', 'Home'], i: ['/issues', 'Issues'], p: ['/projects', 'Projects'], t: ['/timeline', 'Timeline'], s: ['/students', 'Students'], e: ['/sessions', 'Sessions'], d: ['/training-dashboard', 'Training dashboard'], a: ['/availability', 'Availability'], c: ['/calendar', 'Calendar'], r: ['/daily', 'Daily report'], l: ['/sales', 'Sales'], m: ['/marketing', 'Marketing'] }
const typing = () => ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName) || document.activeElement?.isContentEditable

export const openShortcuts = () => window.dispatchEvent(new Event('wh:shortcuts'))

const Key = ({ children }) => <kbd className="inline-flex h-6 min-w-6 items-center justify-center rounded-md border border-zinc-700 bg-zinc-950 px-1.5 font-sans text-[11px] font-medium text-zinc-300 shadow-[0_1px_0_rgb(0_0_0/0.06)]">{children}</kbd>
const Row = ({ keys, label }) => (
    <div className="flex items-center justify-between py-1.5 text-sm"><span className="text-zinc-300">{label}</span><span className="flex gap-1">{keys.map((k) => <Key key={k}>{k}</Key>)}</span></div>
)

/** Keyboard shortcuts: ? for help, G then a letter to jump, Shift+D for dark mode. */
export default function Shortcuts() {
  const [open, setOpen] = useState(false)
  const pending = useRef(0)
  const navigate = useNavigate()
  useEffect(() => {
    const onKey = (e) => {
      if (typing() || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === '?') { e.preventDefault(); setOpen((o) => !o); return }
      if (e.key === 'D' && e.shiftKey) { setTheme(isDark(getThemeChoice()) ? 'light' : 'dark'); return }
      if (e.key === 'g') { pending.current = Date.now(); return }
      if (Date.now() - pending.current < 1200 && GO[e.key]) { pending.current = 0; navigate(GO[e.key][0]) }
    }
    const onOpen = () => setOpen(true)
    window.addEventListener('keydown', onKey)
    window.addEventListener('wh:shortcuts', onOpen)
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('wh:shortcuts', onOpen) }
  }, [navigate])

  const mod = /Mac/.test(navigator.platform) ? '⌘' : 'Ctrl'
  return (
    <Modal open={open} title="Keyboard shortcuts" onClose={() => setOpen(false)}>
      <div className="grid gap-x-8 sm:grid-cols-2">
        <div>
          <p className="mb-1 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-zinc-500">Anywhere</p>
          <Row keys={[mod, 'K']} label="Search and jump" />
          <Row keys={['C']} label="Create an issue" />
          <Row keys={['Shift', 'D']} label="Dark / light mode" />
          <Row keys={['?']} label="This help" />
          <Row keys={['Esc']} label="Close a panel" />
        </div>
        <div>
          <p className="mb-1 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-zinc-500">Go to</p>
          {Object.entries(GO).map(([k, [, label]]) => <Row key={k} keys={['G', k.toUpperCase()]} label={label} />)}
        </div>
      </div>
    </Modal>
  )
}
