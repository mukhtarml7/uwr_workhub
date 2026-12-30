// The banner picture for each page, drawn from what happens there: ticked cards for Issues, a class for Students, a rising line for Sales.
// Parts move when the banner is hovered (.cover-host / .cover-part in index.css), the same way the course covers do.
import Robot from './Robot'

const C = { sun: 'var(--art-sun)', tomato: 'var(--art-tomato)', blue: 'var(--art-blue)', sky: 'var(--art-sky)', leaf: 'var(--art-leaf)', mint: 'var(--art-mint)', night: 'var(--art-night)', pine: 'var(--art-pine)', lilac: 'var(--art-lilac)', plum: 'var(--art-plum)', peach: 'var(--art-peach)', white: '#ffffff', brick: 'var(--art-brick)' }
const DARK = new Set([C.blue, C.leaf, C.night, C.pine, C.plum, C.brick])
const move = (x, y, r = 0, delay = 0) => ({ '--to': `translate(${x}px, ${y}px) rotate(${r}deg)`, transitionDelay: `${delay}ms` })
const Part = ({ x = 0, y = 0, r = 0, delay = 0, children }) => <g className="cover-part" style={move(x, y, r, delay)}>{children}</g>

const Bot = ({ x, y, size, head, ink = C.pine, to = [0, -8, 0], delay = 0, hat, happy = true }) => (
  <Part x={to[0]} y={to[1]} r={to[2]} delay={delay}>
    <g transform={`translate(${x} ${y})`}>
      <Robot size={size} head={head} ink={ink} happy={happy} />
      {hat && <path transform={`scale(${size / 48})`} d="M14 9.500v6q10 5 20 0v-6zM6 8.500 24 1.500 42 8.500 24 15.500z" fill={hat} />}
    </g>
  </Part>
)
const Tick = ({ x, y, ink = C.white }) => <path d={`M${x} ${y}l5 5 9-11`} fill="none" stroke={ink} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
const gear = (r, teeth, w) => <circle r={r} fill="none" strokeWidth={w} strokeDasharray={`${(Math.PI * r) / teeth * 1.15} ${(Math.PI * r) / teeth * 0.85}`} />
const Gear = ({ x, y, r, ink, hole, teeth = 10 }) => (
  <g transform={`translate(${x} ${y})`}><g className="cover-spin" stroke={ink}>{gear(r, teeth, r * 0.36)}<circle r={r * 0.9} fill={ink} stroke="none" /><circle r={r * 0.34} fill={hole} stroke="none" /></g></g>
)

const Issues = () => [[70, 46, C.white, C.blue, true], [196, 28, C.sun, C.tomato, true], [196, 114, C.white, C.leaf, true], [322, 52, C.mint, C.pine, false], [70, 126, C.peach, C.brick, false]].map(([x, y, bg, dot, done], i) => (
  <Part key={i} x={done ? 10 : 0} y={i % 2 ? -8 : -4} r={i % 2 ? 2 : -2} delay={i * 40}>
    <rect x={x} y={y} width="112" height="68" rx="12" fill={bg} />
    <rect x={x + 13} y={y + 14} width="24" height="24" rx="7" fill={dot} />{done && <Tick x={x + 18} y={y + 27} />}
    <rect x={x + 46} y={y + 16} width="52" height="8" rx="4" fill={C.pine} opacity=".8" /><rect x={x + 46} y={y + 30} width="34" height="7" rx="3.5" fill={C.pine} opacity=".3" />
    <rect x={x + 13} y={y + 49} width="66" height="7" rx="3.5" fill={C.pine} opacity=".18" />
  </Part>
))

const Meetings = () => (<>
  <Bot x={104} y={92} size={104} head={C.tomato} ink={C.white} to={[-4, 2, -4]} /><Bot x={276} y={92} size={104} head={C.sun} to={[4, 2, 4]} />
  <Part y={-8} r={-3}><path d="M112 22h104q14 0 14 14v30q0 14-14 14h-46l-14 14-2-14h-42q-14 0-14-14V36q0-14 14-14z" fill={C.white} /><rect x="116" y="38" width="80" height="8" rx="4" fill={C.plum} /><rect x="116" y="54" width="52" height="8" rx="4" fill={C.plum} opacity=".35" /></Part>
  <Part y={-10} r={3} delay={80}><path d="M286 10h84q14 0 14 14v26q0 14-14 14h-20l-6 14-12-14h-46q-14 0-14-14V24q0-14 14-14z" fill={C.plum} /><Tick x={300} y={36} ink={C.sun} /><rect x="326" y="32" width="42" height="8" rx="4" fill={C.white} /></Part>
</>)

const Sessions = () => (<>
  <rect x="96" y="30" width="270" height="190" rx="16" fill={C.white} /><path d="M96 66V46q0-16 16-16h238q16 0 16 16v20z" fill={C.pine} />
  {[0, 1, 2, 3, 4].map((i) => <rect key={i} x={112 + i * 49} y="44" width="26" height="7" rx="3.5" fill={C.white} opacity=".75" />)}
  {[[0, 78, 40, C.tomato], [1, 104, 58, C.blue], [2, 78, 32, C.leaf], [2, 122, 52, C.sun], [3, 92, 46, C.lilac], [4, 78, 66, C.sky], [0, 130, 44, C.mint], [3, 150, 40, C.tomato]].map(([c, y, h, ink], i) => <Part key={i} y={i % 2 ? 9 : -5} delay={i * 30}><rect x={106 + c * 49} y={y} width="42" height={h} rx="8" fill={ink} /></Part>)}
  <Part x={6} y={-6} r={16}><g transform="translate(388 82)"><circle r="42" fill={C.tomato} /><circle r="32" fill={C.white} /><path d="M0-20V0l13 9" stroke={C.pine} strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" /></g></Part>
</>)

const Students = () => (<>
  <Bot x={40} y={84} size={118} head={C.sun} to={[0, -12, -4]} /><Bot x={332} y={84} size={118} head={C.blue} ink={C.white} to={[0, -12, 4]} delay={120} />
  <Bot x={176} y={42} size={150} head={C.tomato} ink={C.white} hat={C.pine} to={[0, -10, 0]} delay={60} />
  <Bot x={118} y={118} size={96} head={C.white} to={[0, -16, 3]} delay={180} /><Bot x={284} y={122} size={92} head={C.leaf} ink={C.white} to={[0, -16, -3]} delay={220} />
</>)

const Team = () => (<>
  <Bot x={64} y={58} size={128} head={C.white} to={[-8, -6, -5]} /><Bot x={300} y={58} size={128} head={C.plum} ink={C.white} to={[8, -6, 5]} delay={60} />
  <Bot x={172} y={28} size={164} head={C.tomato} ink={C.white} to={[0, -9, 0]} delay={120} />
</>)

const Projects = () => (<>
  <g stroke={C.sky} strokeWidth="1" opacity=".28">{Array.from({ length: 17 }, (_, i) => <path key={i} d={`M${i * 30} 0V200`} />)}{Array.from({ length: 7 }, (_, i) => <path key={-i - 1} d={`M0 ${i * 30 + 10}H480`} />)}</g>
  <Part y={-4}><path d="M130 190V44h34v146" fill="none" stroke={C.sun} strokeWidth="7" /><path d="M130 72l34 28-34 28 34 28-34 28M112 44h210M147 44V18l120 26M147 18l-36 26" fill="none" stroke={C.sun} strokeWidth="5" strokeLinejoin="round" /><rect x="104" y="40" width="24" height="26" rx="4" fill={C.tomato} /></Part>
  <Part y={26}><path d="M292 44v40" stroke={C.white} strokeWidth="4" /><rect x="262" y="82" width="60" height="38" rx="6" fill={C.tomato} /></Part>
  {[[232, 156, C.mint], [298, 156, C.sky], [364, 156, C.sun], [364, 114, C.white]].map(([x, y, ink], i) => <rect key={i} x={x} y={y} width="60" height="38" rx="6" fill={ink} />)}
</>)

const Sales = () => (<>
  {[[92, 44, C.mint], [150, 72, C.mint], [208, 62, C.mint], [266, 104, C.mint], [324, 140, C.sun]].map(([x, h, ink], i) => <Part key={i} y={-10 - i * 4} delay={i * 45}><rect x={x} y={200 - h} width="44" height={h + 60} rx="9" fill={ink} opacity={i === 4 ? 1 : 0.35 + i * 0.12} /></Part>)}
  <path d="M86 138 150 108l58 14 62-52 72-40" fill="none" stroke={C.white} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" /><path d="M314 26h32v32" fill="none" stroke={C.white} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
  <path d="M86 138 150 108l58 14 62-52 72-40" fill="none" stroke={C.sun} strokeWidth="6" strokeLinecap="round" pathLength="100" className="circuit-pulse" />
  <Part x={4} y={-14} r={20}><g transform="translate(414 88)"><circle r="30" fill={C.sun} /><circle r="21" fill="none" stroke={C.pine} strokeWidth="4" /><path d="M-7 0l5 6L9-7" fill="none" stroke={C.pine} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /></g></Part>
</>)

const Marketing = () => (<>
  <Part x={-4} r={-5}><path d="M150 80h42l98-50v140l-98-50h-42q-14 0-14-14V94q0-14 14-14z" fill={C.white} /><path d="M166 120h34l12 54h-34z" fill={C.sun} /><path d="M136 80h40v40h-40z" fill={C.sun} /><rect x="286" y="24" width="16" height="152" rx="8" fill={C.pine} /></Part>
  {[[0, 330, 62, 400, 34], [1, 338, 100, 422, 100], [2, 330, 138, 400, 166]].map(([i, x1, y1, x2, y2]) => <Part key={i} x={14} y={(i - 1) * 7} delay={i * 50}><path d={`M${x1} ${y1}L${x2} ${y2}`} stroke={C.sun} strokeWidth="12" strokeLinecap="round" /></Part>)}
</>)

const Training = () => (<>
  <rect x="206" y="24" width="224" height="138" rx="14" fill={C.white} /><rect x="206" y="150" width="224" height="14" rx="7" fill={C.sun} />
  <g fill="none" stroke={C.leaf} strokeWidth="5" strokeLinecap="round"><path d="M230 126h42l24-46h34l20 26h56" /><path d="M230 126h42l24-46h34l20 26h56" stroke={C.sun} pathLength="100" className="circuit-pulse" /></g>
  <Part y={-6}><rect x="230" y="44" width="46" height="26" rx="7" fill={C.tomato} /></Part><Part y={6} delay={60}><rect x="356" y="50" width="50" height="34" rx="7" fill={C.blue} /></Part>
  <Bot x={84} y={62} size={142} head={C.sun} ink={C.plum} to={[6, -4, 4]} />
</>)

const Content = () => (<>
  <Part x={-16} r={-9}><rect x="120" y="34" width="120" height="150" rx="12" fill={C.sky} /></Part>
  <Part r={-2}><rect x="164" y="24" width="128" height="164" rx="12" fill={C.white} /><rect x="182" y="44" width="92" height="46" rx="7" fill={C.leaf} /><path d="M196 80l18-20 13 13 9-8 22 15z" fill={C.mint} />{[104, 120, 136, 152].map((y, i) => <rect key={y} x="182" y={y} width={[92, 76, 84, 48][i]} height="8" rx="4" fill={C.pine} opacity={i ? 0.22 : 0.75} />)}</Part>
  <Part x={-22} y={12} r={-8}><g transform="translate(352 92) rotate(38)"><rect x="-13" y="-76" width="26" height="112" fill={C.sun} /><rect x="-13" y="-90" width="26" height="18" rx="5" fill={C.tomato} /><path d="M-13 36h26L0 64z" fill={C.white} /><path d="M-5 53h10L0 64z" fill={C.pine} /></g></Part>
</>)

const Daily = () => (<>
  <g transform="translate(366 78)"><g className="cover-spin">{Array.from({ length: 10 }, (_, i) => <rect key={i} x="-6" y="-72" width="12" height="22" rx="6" fill={C.white} transform={`rotate(${i * 36})`} />)}</g><circle r="38" fill={C.tomato} /></g>
  <Part r={-2}><rect x="118" y="26" width="176" height="200" rx="16" fill={C.white} /></Part>
  {[0, 1, 2].map((i) => <Part key={i} x={8} delay={i * 70}><rect x="138" y={50 + i * 48} width="30" height="30" rx="9" fill={[C.leaf, C.leaf, '#d9e4dc'][i]} />{i < 2 && <Tick x={146} y={65 + i * 48} />}<rect x="182" y={54 + i * 48} width={[88, 66, 78][i]} height="9" rx="4.5" fill={C.pine} opacity={i < 2 ? 0.3 : 0.85} /><rect x="182" y={69 + i * 48} width={[46, 52, 38][i]} height="7" rx="3.5" fill={C.pine} opacity=".16" /></Part>)}
</>)

const Timeline = () => (<>
  <g stroke={C.night} strokeWidth="1.5" opacity=".16">{Array.from({ length: 10 }, (_, i) => <path key={i} d={`M${40 + i * 46} 0V200`} />)}</g>
  {[[64, 24, 150, C.night], [132, 58, 190, C.tomato], [206, 92, 120, C.white], [242, 126, 178, C.leaf], [340, 160, 110, C.sun]].map(([x, y, w, ink], i) => <Part key={i} x={i % 2 ? 22 : -18} delay={i * 40}><rect x={x} y={y} width={w} height="24" rx="12" fill={ink} /></Part>)}
  <path d="M270 0V200" stroke={C.brick} strokeWidth="4" /><circle cx="270" cy="12" r="8" fill={C.brick} />
</>)

const Calendar = () => (<>
  <rect x="112" y="20" width="258" height="200" rx="18" fill={C.white} /><path d="M112 62V38q0-18 18-18h222q18 0 18 18v24z" fill={C.tomato} />
  {[166, 316].map((x) => <rect key={x} x={x - 6} y="6" width="12" height="30" rx="6" fill={C.pine} />)}
  {Array.from({ length: 18 }, (_, i) => { const hot = { 4: C.sun, 9: C.leaf, 14: C.blue }[i]; const x = 130 + (i % 6) * 38, y = 78 + Math.floor(i / 6) * 40; return hot ? <Part key={i} y={-6} r={8} delay={i * 12}><rect x={x} y={y} width="28" height="28" rx="8" fill={hot} /></Part> : <rect key={i} x={x} y={y} width="28" height="28" rx="8" fill="#dfeae2" /> })}
</>)

const Availability = () => Array.from({ length: 28 }, (_, i) => {
  const c = i % 7, r = Math.floor(i / 7); const on = [1, 2, 4, 8, 9, 11, 13, 16, 18, 20, 23, 25].includes(i)
  return <Part key={i} y={on ? -5 : 0} delay={(c + r) * 25}><rect x={86 + c * 47} y={16 + r * 44} width="40" height="37" rx="9" fill={on ? [C.leaf, C.sun, C.white][(c + r) % 3] : C.plum} opacity={on ? 1 : 0.16} /></Part>
})

const Automations = () => (<>
  <Gear x={150} y={118} r={56} ink={C.sun} hole={C.night} teeth={12} /><Gear x={246} y={58} r={34} ink={C.mint} hole={C.night} teeth={9} /><Gear x={252} y={158} r={28} ink={C.tomato} hole={C.night} teeth={8} />
  <path d="M286 58h46l22 40" stroke={C.sky} strokeWidth="4" fill="none" strokeLinejoin="round" /><path d="M286 58h46l22 40" stroke={C.white} strokeWidth="5" fill="none" pathLength="100" className="circuit-pulse" />
  <Part y={-8} r={-4}><circle cx="376" cy="124" r="46" fill={C.white} /><path d="M384 90l-28 38h18l-6 32 30-42h-20z" fill={C.tomato} /></Part>
</>)

const Integrations = () => (<>
  <Part x={18}><path d="M0 100h108" stroke={C.pine} strokeWidth="12" /><rect x="104" y="60" width="82" height="80" rx="20" fill={C.pine} /><path d="M186 82h28M186 118h28" stroke={C.pine} strokeWidth="12" strokeLinecap="round" /></Part>
  <Part x={-18}><path d="M480 100H362" stroke={C.tomato} strokeWidth="12" /><path d="M282 60h64q20 0 20 20v40q0 20-20 20h-64z" fill={C.tomato} /><path d="M282 82h22M282 118h22" stroke={C.white} strokeWidth="14" strokeLinecap="round" /></Part>
  {[[238, 36, -20], [252, 24, 8], [238, 164, 20], [252, 176, -8]].map(([x, y, r], i) => <Part key={i} y={i < 2 ? -9 : 9}><rect x={x - 4} y={y - 11} width="8" height="22" rx="4" fill={C.sun} transform={`rotate(${r} ${x} ${y})`} /></Part>)}
</>)

const Insights = () => (<>
  <rect x="80" y="30" width="146" height="142" rx="16" fill={C.white} /><circle cx="153" cy="101" r="42" fill="none" stroke="#dfeae2" strokeWidth="17" /><circle cx="153" cy="101" r="42" fill="none" stroke={C.leaf} strokeWidth="17" pathLength="100" strokeDasharray="68 100" strokeLinecap="round" transform="rotate(-90 153 101)" />
  <rect x="242" y="30" width="166" height="142" rx="16" fill={C.pine} />{[46, 74, 58, 98, 84].map((h, i) => <Part key={i} y={-8} delay={i * 45}><rect x={259 + i * 27} y={156 - h} width="19" height={h} rx="6" fill={i === 3 ? C.sun : C.mint} /></Part>)}
</>)

const Courses = () => (<>
  <Gear x={112} y={76} r={44} ink={C.sun} hole={C.pine} teeth={10} />
  <Part y={-8} r={-4}><rect x="176" y="96" width="120" height="58" rx="8" fill={C.tomato} />{[0, 1, 2, 3].map((i) => <rect key={i} x={186 + i * 27} y="86" width="19" height="14" rx="4" fill={C.tomato} />)}</Part>
  <Part y={-6} delay={60}><rect x="76" y="140" width="120" height="58" rx="8" fill={C.sky} />{[0, 1, 2, 3].map((i) => <rect key={i} x={86 + i * 27} y="130" width="19" height="14" rx="4" fill={C.sky} />)}</Part>
  <Part x={8} y={-6} delay={90}><path d="M202 26h34l6 7h16l6-7h36q9 0 9 9v26q0 9-9 9h-36l-6 7h-16l-6-7h-34q-9 0-9-9V35q0-9 9-9z" fill={C.lilac} /><rect x="218" y="42" width="66" height="11" rx="5.5" fill={C.white} /></Part>
  <Bot x={312} y={66} size={134} head={C.white} to={[0, -8, 4]} delay={40} />
</>)

const YearLong = () => (<>
  <path d="M60 156h96q24 0 24-24v-14q0-24 24-24h60q24 0 24-24V56q0-24 24-24h84" fill="none" stroke={C.white} strokeWidth="12" strokeLinecap="round" /><path d="M60 156h96q24 0 24-24v-14q0-24 24-24h60q24 0 24-24V56q0-24 24-24h84" fill="none" stroke={C.pine} strokeWidth="4" pathLength="100" className="circuit-pulse" />
  {[[70, 156, C.leaf, true], [180, 112, C.leaf, true], [288, 64, C.sun, false], [398, 32, C.white, false]].map(([x, y, ink, done], i) => <Part key={i} y={-8} delay={i * 60}><circle cx={x} cy={y} r="25" fill={ink} />{done ? <Tick x={x - 6} y={y} /> : <circle cx={x} cy={y} r="8" fill={C.pine} />}</Part>)}
  <Bot x={318} y={104} size={104} head={C.tomato} ink={C.white} hat={C.pine} to={[0, -10, 4]} />
</>)

const Competitions = () => (<>
  <rect x="86" y="128" width="92" height="90" rx="10" fill={C.sky} /><rect x="184" y="98" width="100" height="120" rx="10" fill={C.sun} /><rect x="290" y="146" width="92" height="72" rx="10" fill={C.peach} />
  <Bot x={90} y={42} size={84} head={C.white} to={[0, -10, -4]} /><Bot x={294} y={60} size={84} head={C.mint} to={[0, -10, 4]} delay={60} />
  <Part y={-12} delay={30}><path d="M206 20h56v26q0 26-28 28-28-2-28-28z" fill={C.sun} /><path d="M206 28h-14q0 24 18 26M262 28h14q0 24-18 26" fill="none" stroke={C.sun} strokeWidth="7" /><path d="M228 72h12v14h14v8h-40v-8h14z" fill={C.white} /></Part>
</>)

const Access = () => (<>
  <rect x="84" y="112" width="312" height="12" rx="6" fill={C.white} opacity="0.25" />
  {[[104, C.sun, C.tomato, -5], [204, C.mint, C.pine, 4], [304, C.sky, C.blue, -4]].map(([x, tag, key, r], i) => <Part key={x} y={-10} r={r} delay={i * 50}>
    <path d={`M${x + 36} 118v-26`} stroke={C.white} strokeWidth="6" strokeLinecap="round" /><rect x={x} y="118" width="72" height="86" rx="14" fill={tag} />
    <circle cx={x + 36} cy="146" r="14" fill="none" stroke={key} strokeWidth="8" /><path d={`M${x + 36} 160v30M${x + 36} 174h12M${x + 36} 187h9`} stroke={key} strokeWidth="8" strokeLinecap="round" /></Part>)}
  <Bot x={196} y={14} size={88} head={C.white} ink={C.plum} to={[0, -8, 3]} delay={30} />
</>)

const Schools = () => (<>
  <Part y={-6}><path d="M240 18v40" stroke={C.pine} strokeWidth="5" strokeLinecap="round" /><path d="M243 20h44l-10 11 10 11h-44z" fill={C.tomato} /></Part>
  <path d="M166 96 240 50l74 46v110H166z" fill={C.white} /><path d="M156 100 240 46l84 54" fill="none" stroke={C.brick} strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" />
  <rect x="82" y="112" width="86" height="94" fill={C.sun} /><rect x="312" y="112" width="86" height="94" fill={C.sun} />
  <circle cx="240" cy="104" r="17" fill={C.night} /><path d="M240 94v10l7 5" stroke={C.white} strokeWidth="3.500" fill="none" strokeLinecap="round" />
    <path d="M220 206v-42q0-20 20-20t20 20v42z" fill={C.night} />
  <Bot x={92} y={128} size={66} head={C.tomato} ink={C.white} to={[4, -10, -4]} hat={C.pine} /><Bot x={322} y={128} size={66} head={C.leaf} ink={C.white} to={[-4, -10, 4]} delay={60} hat={C.pine} />
</>)

const Requests = () => (<>
  <Part x={-8} y={-6} r={-3}><rect x="70" y="34" width="150" height="82" rx="18" fill={C.white} /><path d="M100 112v28l30-28z" fill={C.white} /><path d="M145 56v38M126 75h38" stroke={C.leaf} strokeWidth="9" strokeLinecap="round" /></Part>
  <Part x={8} y={-8} r={3} delay={60}><rect x="262" y="24" width="140" height="78" rx="18" fill={C.sun} /><path d="M372 98v26l-30-26z" fill={C.sun} /><path d="M310 64l16 16 30-34" fill="none" stroke={C.pine} strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" /></Part>
  <Bot x={172} y={102} size={104} head={C.tomato} ink={C.white} to={[0, -8, -3]} /><Bot x={296} y={122} size={84} head={C.pine} ink={C.sun} to={[0, -8, 4]} delay={50} />
</>)

const Performance = () => (<>
  {[[70, 58, C.sky], [142, 88, C.sun], [214, 122, C.mint], [286, 156, C.tomato]].map(([x, h, ink], i) => <Part key={x} y={-6 - i * 3} delay={i * 40}><rect x={x} y={206 - h} width="56" height={h + 20} rx="10" fill={ink} /></Part>)}
  <Part x={6} y={-10} r={14} delay={120}><path transform="translate(396 58)" d="M0-34l10 22 24 3-18 17 5 24L0 20l-21 12 5-24-18-17 24-3z" fill={C.sun} /></Part>
  <Bot x={150} y={26} size={92} head={C.white} to={[0, -12, 3]} delay={80} />
</>)

const ART = {
  '/performance': [C.blue, Performance],
  '/requests': [C.peach, Requests],
  '/access': [C.plum, Access],
  '/issues': [C.sky, Issues], '/meetings': [C.lilac, Meetings], '/sessions': [C.sun, Sessions], '/students': [C.mint, Students], '/courses': [C.pine, Courses],
  '/projects': [C.night, Projects], '/sales': [C.leaf, Sales], '/marketing': [C.brick, Marketing], '/team': [C.sun, Team], '/workshops': [C.plum, Training], '/year-long': [C.sky, YearLong], '/batches': [C.lilac, Students], '/schools': [C.sky, Schools], '/competitions': [C.brick, Competitions],
  '/content': [C.peach, Content], '/daily': [C.sun, Daily], '/timeline': [C.sky, Timeline], '/calendar': [C.mint, Calendar], '/availability': [C.lilac, Availability],
  '/automations': [C.night, Automations], '/integrations': [C.mint, Integrations], '/class-overview': [C.peach, Insights],
}

/** { ground, ink, Art } for a page, or null when it has no banner. */
// eslint-disable-next-line react-refresh/only-export-components
export const pageArt = (path) => {
  const hit = ART[path]
  return hit && { ground: hit[0], ink: DARK.has(hit[0]) ? C.white : '#10231b', Art: hit[1] }
}
