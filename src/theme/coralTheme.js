// WorkHub's Astryx theme: Hallmark "Coral" (warm grey paper, ink, one coral signal).
import { defineTheme } from '@astryxdesign/core/theme'
import { themePalette } from '@astryxdesign/core/palette'

export const coralTheme = defineTheme({
  name: 'coral',
  palette: themePalette({ accent: '#bb3d31', neutral: '#867e7a', danger: '#c2410c', vibrancy: 45, recipe: 'astryx-oklch-v2' }),
  typography: {
    scale: { base: 14, ratio: 1.17 },
    body: { family: 'General Sans', fallbacks: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif' },
    heading: { family: 'General Sans', fallbacks: 'ui-sans-serif, system-ui, sans-serif', weight: 600 },
    code: { family: 'Geist Mono', fallbacks: 'ui-monospace, SFMono-Regular, Menlo, monospace' },
  },
  radius: { base: 6, multiplier: 1 },
  motion: { character: 'crisp' },
  tokens: {
    '--color-background-body': ['#f8f4f1', '#141110'],
    '--color-background-surface': ['#fdfbf8', '#1d1816'],
    '--color-background-card': ['#fdfbf8', '#1d1816'],
    '--color-background-popover': ['#fdfbf8', '#241e1b'],
    '--color-background-muted': ['#f1ece8', '#272120'],
    '--color-border': ['#e3dcd7', '#352d2a'],
    '--color-border-emphasized': ['#c7bfba', '#4d4440'],
    '--color-text-primary': ['#1d1614', '#f3eeea'],
    '--color-text-secondary': ['#615955', '#b0a7a2'],
    '--color-accent': ['#bb3d31', '#ef8b7b'],
    '--color-on-accent': ['#ffffff', '#1d1614'],
  },
  // WorkHub's own steps between Astryx's tokens, read by src/index.css.
  localTokens: {
    '--wh-ink-2': ['#2a2220', '#e6e0dc'],
    '--wh-ink-3': ['#3d3532', '#cfc7c2'],
    '--wh-ink-4': ['#544c48', '#b0a7a2'],
    '--wh-ink-6': ['#a39a95', '#6f6662'],
    '--wh-overlay': ['#1d1614', '#ffffff'],
    '--wh-accent-strong': ['#9f3027', '#f4a497'],
    '--wh-lit': ['rgb(255 253 250 / 0.9)', 'rgb(255 255 255 / 0.04)'],
    '--wh-edge': ['rgb(84 60 45 / 0.16)', 'rgb(0 0 0 / 0.5)'],
    '--wh-cast': ['rgb(84 60 45 / 0.22)', 'rgb(0 0 0 / 0.6)'],
    '--wh-cast-lift': ['rgb(84 60 45 / 0.3)', 'rgb(0 0 0 / 0.7)'],
  },
})
