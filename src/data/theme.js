import { useEffect, useState } from 'react'

// Light / dark / follow the computer. The dark palette is the same token set Mission Control uses.
const KEY = 'wh-theme'
const media = () => window.matchMedia?.('(prefers-color-scheme: dark)')

export const getThemeChoice = () => localStorage.getItem(KEY) || 'light'
export const isDark = (choice = getThemeChoice()) => choice === 'dark' || (choice === 'system' && !!media()?.matches)

export function applyTheme(choice = getThemeChoice()) {
  const dark = isDark(choice)
  document.documentElement.classList.toggle('theme-dark', dark)
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light'
}

export function setTheme(choice) {
  localStorage.setItem(KEY, choice)
  applyTheme(choice)
  window.dispatchEvent(new Event('wh-theme'))
}

export function initTheme() {
  applyTheme()
  media()?.addEventListener?.('change', () => { if (getThemeChoice() === 'system') applyTheme() })
}

// React hook: true while the app is in dark mode.
export function useIsDark() {
  const [dark, setDark] = useState(() => isDark())
  useEffect(() => {
    const on = () => setDark(isDark())
    window.addEventListener('wh-theme', on)
    const m = media(); m?.addEventListener?.('change', on)
    return () => { window.removeEventListener('wh-theme', on); m?.removeEventListener?.('change', on) }
  }, [])
  return dark
}

// React hook: the stored choice ('light' | 'dark' | 'system'), for the Astryx <Theme mode>.
export function useThemeChoice() {
  const [choice, setChoice] = useState(getThemeChoice)
  useEffect(() => {
    const on = () => setChoice(getThemeChoice())
    window.addEventListener('wh-theme', on)
    return () => window.removeEventListener('wh-theme', on)
  }, [])
  return choice
}
