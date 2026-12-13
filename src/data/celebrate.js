import confetti from 'canvas-confetti'

/** A small burst when an issue is finished. Skipped for people who prefer less motion. */
export function celebrate() {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
  confetti({ particleCount: 70, spread: 65, startVelocity: 38, gravity: 1.1, ticks: 160, origin: { x: 0.5, y: 0.75 }, colors: ['#4f6bed', '#10b981', '#f59e0b', '#a855f7'] })
}
