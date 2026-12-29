// WorkHub's Astryx theme: white and grey, with one green for what you can press and where you are.
import { defineTheme } from '@astryxdesign/core/theme'
import { themePalette } from '@astryxdesign/core/palette'

export const circuitTheme = defineTheme({
  name: 'circuit',
  palette: themePalette({ accent: '#0a7a4c', neutral: '#6f8078', danger: '#cf3a24', vibrancy: 55, recipe: 'astryx-oklch-v2' }),
  typography: {
    scale: { base: 14, ratio: 1.17 },
    body: { family: 'Funnel Sans Variable', fallbacks: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif' },
    heading: { family: 'Funnel Sans Variable', fallbacks: 'ui-sans-serif, system-ui, sans-serif', weight: 600 },
    code: { family: 'Geist Mono', fallbacks: 'ui-monospace, SFMono-Regular, Menlo, monospace' },
  },
  radius: { base: 6, multiplier: 1 },
  motion: { character: 'crisp' },
  tokens: {
    '--radius-element': '6px',
    '--radius-container': '10px',
    '--color-background-body': ['#f7f8f7', '#0f1412'],
    '--color-background-surface': ['#ffffff', '#171d1a'],
    '--color-background-card': ['#ffffff', '#171d1a'],
    '--color-background-popover': ['#ffffff', '#1e2622'],
    '--color-background-muted': ['#eef0ee', '#222b27'],
    '--color-border': ['#dfe3e0', '#2d3833'],
    '--color-border-emphasized': ['#b3bbb6', '#45534c'],
    '--color-text-primary': ['#16201b', '#e9eeeb'],
    '--color-text-secondary': ['#58635d', '#a2afa8'],
    '--color-accent': ['#0a7a4c', '#4fd092'],
    '--color-on-accent': ['#ffffff', '#06231a'],
  },
  // WorkHub's own steps between Astryx's tokens, read by src/index.css.
  localTokens: {
    '--wh-ink-2': ['#26312b', '#dbe3de'],
    '--wh-ink-3': ['#38443e', '#c4cfc9'],
    '--wh-ink-4': ['#4b5751', '#a9b6af'],
    '--wh-ink-6': ['#929c96', '#67756d'],
    '--wh-overlay': ['#16201b', '#ffffff'],
    '--wh-accent-strong': ['#075f3a', '#7be3b0'],
    '--wh-field': ['#7b8f83', '#6d8a7c'], // field outlines, 3:1 on their surface
    '--wh-edge': ['rgb(20 30 25 / 0.11)', 'rgb(255 255 255 / 0.09)'],
    '--wh-cast': ['rgb(20 30 25 / 0.04)', 'rgb(0 0 0 / 0.5)'],
    '--wh-cast-lift': ['rgb(20 30 25 / 0.16)', 'rgb(0 0 0 / 0.7)'],
  },
})
