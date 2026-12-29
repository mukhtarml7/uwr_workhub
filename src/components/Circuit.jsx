// Circuit-board artwork: bundles of traces that turn at 45 degrees and end in pads.
const GAP = 13

/** One bundle: `n` parallel traces from x0, turning at each [x, dy], ending at x1. */
function bundle({ x0 = -10, y, n, turns, x1 }) {
  return Array.from({ length: n }, (_, i) => {
    let d = `M${x0} ${y + i * GAP}`
    let cy = y + i * GAP
    turns.forEach(([x, dy]) => {
      const nudge = i * GAP * 0.414 * (dy > 0 ? -1 : 1) // keeps the spacing even through a 45 degree turn
      const from = x + nudge
      cy += dy
      d += `H${from.toFixed(1)}L${(from + Math.abs(dy)).toFixed(1)} ${cy}`
    })
    const end = x1 - (i % 2) * 26
    return { d: `${d}H${end}`, end: [end, cy], start: [x0, y + i * GAP] }
  })
}

const TRACES = [
  { y: 26, n: 4, turns: [[430, 70], [700, -40]], x1: 1010 },
  { y: 118, n: 3, turns: [[250, -36], [560, 96]], x1: 905 },
  { y: 206, n: 5, turns: [[340, 58], [640, -84], [930, 30]], x1: 1215 },
  { y: 306, n: 3, turns: [[520, -30], [820, 44]], x1: 1130 },
  { x0: 1080, y: 40, n: 3, turns: [[1130, 60]], x1: 1290 },
].flatMap(bundle)

const Layer = ({ className, stroke, width }) => (
  <g className={className} fill="none" stroke={stroke} strokeWidth={width} strokeLinejoin="round">
    {TRACES.map((t) => <path key={t.d} d={t.d} />)}
    {TRACES.map((t) => <circle key={t.d} cx={t.end[0] + 4} cy={t.end[1]} r="4" />)}
  </g>
)

export default function Circuit() {
  return (
    <svg aria-hidden="true" viewBox="0 0 1200 380" preserveAspectRatio="xMaxYMid slice" className="pointer-events-none absolute inset-0 h-full w-full">
      <Layer stroke="var(--color-board-line)" width="2" />
    </svg>
  )
}
