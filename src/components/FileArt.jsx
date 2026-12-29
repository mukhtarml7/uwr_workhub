// Pictures for the content library: one drawing per kind of file, and a shelf for a folder of courses.
// Same idea as the course covers.
/* eslint-disable react-refresh/only-export-components */
const C = { sun: '#ffcf45', tomato: '#ea5338', blue: '#2f6fed', sky: '#8ccbf5', leaf: '#0a7a4c', mint: '#8fe0b8', night: '#142f3f', pine: '#0b3a2a', lilac: '#c3b3f5', plum: '#35215f', peach: '#ffab7a', pink: '#f8c6dc', white: '#ffffff', line: '#d9e4dc' }
const move = (x, y, r = 0) => ({ '--to': `translate(${x}px, ${y}px) rotate(${r}deg)` })
const Lines = ({ x, y, widths, gap = 14, ink = C.line }) => widths.map((w, i) => <rect key={i} x={x} y={y + i * gap} width={w} height="7" rx="3.5" fill={ink} />)
const Sheet = ({ x, y, w = 96, h = 124, fill = C.white, children }) => <g transform={`translate(${x} ${y})`}><rect width={w} height={h} rx="8" fill={fill} />{children}</g>

const Slides = () => (
  <>
    <g className="cover-part" style={move(-14, 4, -5)}><rect x="66" y="50" width="172" height="104" rx="9" fill={C.tomato} /></g>
    <g className="cover-part" style={move(8, -6, 2)}>
      <rect x="82" y="34" width="172" height="108" rx="9" fill={C.white} /><rect x="96" y="48" width="70" height="10" rx="5" fill={C.night} />
      <Lines x={96} y={70} widths={[54, 62, 44]} />
      <rect x="180" y="96" width="14" height="32" rx="3" fill={C.blue} /><rect x="200" y="78" width="14" height="50" rx="3" fill={C.leaf} /><rect x="220" y="62" width="14" height="66" rx="3" fill={C.tomato} />
    </g>
  </>
)
const Paper = ({ badge }) => (
  <>
    <g className="cover-part" style={move(-14, 2, -7)}><Sheet x={94} y={34} fill={C.night} /></g>
    <g className="cover-part" style={move(8, -7, 3)}><Sheet x={122} y={26} w={104} h={134}>
      <rect x="14" y="16" width="52" height="10" rx="5" fill={C.night} /><Lines x={14} y={40} widths={[76, 68, 76, 50, 72, 40]} />
      {badge && <><rect x="52" y="76" width="66" height="28" rx="8" fill={C.tomato} /><text x="85" y="95.5" textAnchor="middle" fontSize="15" fontWeight="700" fill={C.white}>{badge}</text></>}
    </Sheet></g>
  </>
)
const Grid = () => (
  <g className="cover-part" style={move(0, -6)}>
    <rect x="70" y="30" width="180" height="124" rx="9" fill={C.white} /><path d="M79 30h162q9 0 9 9v17H70V39q0-9 9-9z" fill={C.leaf} />
    {[0, 1, 2, 3].flatMap((r) => [0, 1, 2, 3].map((c) => <rect key={`${r}${c}`} x={80 + c * 41} y={66 + r * 21} width="34" height="13" rx="3" fill={(r * 3 + c) % 5 === 1 ? C.sun : C.line} />))}
  </g>
)
const Film = () => (
  <>
    <g className="cover-part" style={move(-9, 0)}><rect x="54" y="38" width="212" height="108" rx="10" fill={C.night} />
      {Array.from({ length: 9 }, (_, i) => <g key={i} fill={C.peach}><rect x={64 + i * 22} y="45" width="11" height="8" rx="2" /><rect x={64 + i * 22} y="131" width="11" height="8" rx="2" /></g>)}
    </g>
    <g className="cover-part" style={{ '--to': 'scale(1.16)' }}><circle cx="160" cy="92" r="30" fill={C.sun} /><path d="M151 76l27 16-27 16z" fill={C.night} /></g>
  </>
)
const Photo = () => (
  <>
    <g className="cover-part" style={move(-12, 3, -6)}><rect x="80" y="36" width="150" height="112" rx="8" fill={C.blue} /></g>
    <g className="cover-part" style={move(7, -5, 3)}><rect x="92" y="28" width="150" height="122" rx="8" fill={C.white} /><rect x="101" y="37" width="132" height="90" rx="4" fill={C.sky} />
      <circle cx="208" cy="60" r="12" fill={C.sun} /><path d="M101 123V104l32-30 30 28 22-18 48 33v6q0 4-4 4H105q-4 0-4-4z" fill={C.leaf} /></g>
  </>
)
const Script = () => (
  <g className="cover-part" style={move(0, -6)}>
    <rect x="62" y="30" width="196" height="124" rx="10" fill={C.pine} />
    {[[0, 40, C.mint, 62, C.sun], [1, 54, C.sky, 34, C.white], [1, 30, C.peach, 70, C.mint], [2, 66, C.sun, 0, C.sun], [0, 26, C.sky, 40, C.white]].map(([d, a, ia, b, ib], i) => (
      <g key={i} className="cover-part" style={move(6 + d * 5, 0)}><rect x={80 + d * 18} y={48 + i * 20} width={a} height="9" rx="4.5" fill={ia} />{b > 0 && <rect x={88 + d * 18 + a} y={48 + i * 20} width={b} height="9" rx="4.5" fill={ib} />}</g>
    ))}
  </g>
)
const Box = () => (
  <>
    <g className="cover-part" style={move(-6, -22, -8)}><rect x="112" y="46" width="42" height="52" rx="6" fill={C.sun} /></g>
    <g className="cover-part" style={move(8, -28, 9)}><rect x="164" y="40" width="42" height="58" rx="6" fill={C.white} /></g>
    <path d="M90 82h140v62q0 9-9 9H99q-9 0-9-9z" fill={C.blue} /><path d="M80 74h160v18H80z" fill={C.night} /><rect x="148" y="86" width="24" height="26" rx="5" fill={C.sun} />
  </>
)
const Sound = () => [28, 58, 90, 116, 74, 104, 50, 84, 34].map((h, i) => <g key={i} className="cover-part" style={{ '--to': `scaleY(${i % 2 ? 0.6 : 1.25})`, transitionDelay: `${i * 25}ms` }}><rect x={74 + i * 20} y={90 - h / 2} width="12" height={h} rx="6" fill={i % 3 === 1 ? C.tomato : C.plum} /></g>)

const FILE = {
  slides: ['Slides', C.sun, Slides], pdf: ['PDF', C.peach, () => <Paper badge="PDF" />], doc: ['Document', C.sky, Paper], sheet: ['Sheet', C.mint, Grid],
  video: ['Video', C.peach, Film], image: ['Picture', C.pink, Photo], code: ['Code', C.mint, Script], sound: ['Sound', C.lilac, Sound], project: ['Project file', C.lilac, Box],
}
const RULES = [['slides', /presentation|powerpoint/], ['sheet', /spreadsheet|excel|csv/], ['video', /^video/], ['image', /^image/], ['sound', /^audio/], ['pdf', /pdf/], ['code', /python|java|script|xml$|json|html/], ['doc', /document|word|^text\/plain/]]
export const fileKind = (mime) => { const key = mime.startsWith('application/vnd.openxml') ? (/presentation/.test(mime) ? 'slides' : /sheet/.test(mime) ? 'sheet' : 'doc') : RULES.find(([, re]) => re.test(mime))?.[0] ?? 'project'; return { key, label: FILE[key][0], ground: FILE[key][1] } }

export function FileArt({ mime, className = '' }) {
  const { key, ground } = fileKind(mime)
  const Art = FILE[key][2]
  return <div aria-hidden="true" className={`overflow-hidden ${className}`} style={{ background: ground }}><svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" className="h-full w-full"><Art /></svg></div>
}

const SHELF = [C.leaf, '#c23a22', C.night, '#1f55c4', C.plum]
const seed = (t) => [...String(t)].reduce((a, ch) => a + ch.charCodeAt(0), 0)
export const shelfGround = (name) => SHELF[seed(name) % SHELF.length]
/** A folder with sheets that slide out of it. */
export function FolderArt({ name, className = '' }) {
  const n = seed(name), inks = [C.sun, C.white, C.sky, C.mint, C.peach]
  const at = (i) => inks[(n + i) % inks.length]
  return (
    <div aria-hidden="true" className={`overflow-hidden ${className}`} style={{ background: shelfGround(name) }}>
      <svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" className="h-full w-full">
        <path d="M76 58q0-9 9-9h46l14 14h90q9 0 9 9v78H76z" fill={C.sun} opacity=".55" />
        <g className="cover-part" style={move(-12, -16, -9)}><Sheet x={92} y={46} w={66} h={90} fill={at(1)}><Lines x={11} y={14} widths={[34, 44, 26]} ink="rgb(0 0 0 / .16)" /></Sheet></g>
        <g className="cover-part" style={move(0, -24)}><Sheet x={128} y={36} w={66} h={96} fill={at(2)}><Lines x={11} y={14} widths={[44, 30, 40]} ink="rgb(0 0 0 / .16)" /></Sheet></g>
        <g className="cover-part" style={move(12, -16, 9)}><Sheet x={164} y={48} w={66} h={90} fill={at(3)}><Lines x={11} y={14} widths={[30, 44, 36]} ink="rgb(0 0 0 / .16)" /></Sheet></g>
        <path d="M64 88h192l-13 66q-2 9-11 9H88q-9 0-11-9z" fill={C.sun} /><rect x="134" y="116" width="52" height="12" rx="6" fill={C.night} opacity=".85" />
      </svg>
    </div>
  )
}
