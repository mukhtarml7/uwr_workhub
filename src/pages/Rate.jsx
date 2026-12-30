// What a parent or a school sees from the link in the email: three questions with stars, no login. After the end of a course the certificate opens.
import { useEffect, useState } from 'react'
import { Printer, Star } from 'lucide-react'
import Letterhead from '../components/Letterhead'
import { SUPABASE_URL, supabase } from '../data/supabase'
import { demoOpenRating, demoAnswerRating } from '../data/ratePage'
import { fmtDay } from '../data/dates'

const WORDS = ['', 'Not good', 'Could be better', 'Okay', 'Good', 'Excellent']
const URL = `${SUPABASE_URL}/functions/v1/wh-rating`
const read = async (r) => { const d = await r.json().catch(() => null); if (!r.ok) throw Object.assign(new Error(d?.error || 'It could not be saved. Please try again.'), { status: r.status }); return d }
const SAMPLE = { kind: 'Class 6', about: 'Robotics Level 1', child: 'Sample', trainers: ['the trainer'], answered: false }
const load = (token) => (token === 'sample' ? Promise.resolve(SAMPLE) : supabase ? fetch(`${URL}?token=${token}`).then(read) : demoOpenRating(token))
const send = (token, a) => (token === 'sample' ? Promise.resolve({ ...SAMPLE, answered: true }) : supabase ? fetch(URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, ...a }) }).then(read) : demoAnswerRating(token, a))

function StarRow({ name, question, value, onChange }) {
  return (
    <fieldset className="border-t border-zinc-800 py-4">
      <legend className="float-left mb-2 w-full text-base font-medium text-zinc-100">{question}</legend>
      <div className="clear-both flex flex-wrap items-center gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className="cursor-pointer rounded-lg p-1.5 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-500">
            <input type="radio" name={name} value={n} required checked={value === n} onChange={() => onChange(n)} className="sr-only" /><span className="sr-only">{n} of 5, {WORDS[n]}</span>
            <Star size={34} aria-hidden="true" className={n <= value ? 'fill-sun text-amber-500' : 'text-zinc-500'} />
          </label>
        ))}
        <span className="ml-2 min-h-5 w-full text-sm text-zinc-400" aria-hidden="true">{WORDS[value]}</span>
      </div>
    </fieldset>
  )
}

const Certificate = ({ c }) => (
  <section aria-label="Certificate" className="mt-6 rounded-xl border-4 border-double border-brand-500 bg-snow px-6 py-10 text-center print:mt-0 [&_*]:text-on-sun">
    <Letterhead />
    <p className="text-sm uppercase tracking-widest">Certificate of completion</p>
    <h2 className="mt-4 font-display text-4xl font-bold tracking-tight">{c.name}</h2>
    <p className="mx-auto mt-4 max-w-md text-base">has completed <strong>{c.course}</strong>{c.classes ? ` with ${c.classes} ${c.classes === 1 ? 'class' : 'classes'}` : ''} at Unique World Robotics.</p>
    {c.date && <p className="mt-6 text-sm">{fmtDay(c.date)}</p>}
  </section>
)

export default function Rate({ token }) {
  const [r, setR] = useState(null), [gone, setGone] = useState(''), [problem, setProblem] = useState(''), [busy, setBusy] = useState(false), [thanks, setThanks] = useState(false)
  const [a, setA] = useState({ enjoy: 0, teach: 0, ready: 0, next: '', comment: '' })
  useEffect(() => { document.title = 'Rate your class | Unique World Robotics'; load(token).then(setR).catch((e) => setGone(e.status === 404 ? 'This link is not valid any more. Please ask Unique World Robotics for a new one.' : 'The page could not be loaded. Please try again in a minute.')) }, [token])
  const child = r?.child || 'your students', course = r && ['Class 6', 'End of course'].includes(r.kind)
  const who = r?.trainers?.join(' and ') || 'the trainer'
  const submit = async (e) => {
    e.preventDefault(); setProblem(''); setBusy(true)
    try { setR(await send(token, a)); setThanks(true); window.scrollTo(0, 0) } catch (x) { setProblem(x.message) }
    setBusy(false)
  }
  return (
    <main className="min-h-full bg-zinc-950 px-4 py-8 print:bg-white print:p-0">
      <div className="mx-auto max-w-xl print:max-w-none">
        <div className="panel p-6 sm:p-8 print:hidden">
          <Letterhead />
          {!r && !gone && <p role="status" className="text-sm text-zinc-500">Loading…</p>}
          {gone && <p role="alert" className="text-base text-zinc-300">{gone}</p>}
          {r?.answered && <>
            <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-100">Thank you</h1>
            <p role="status" className="mt-2 text-base text-zinc-300">{thanks ? 'Your rating is saved. It helps us make the classes better.' : 'This was already rated. Thank you for your answer.'}</p>
            {r.certificate && <button className="btn-primary mt-5" onClick={() => window.print()}><Printer size={16} /> Print or save the certificate</button>}
          </>}
          {r && !r.answered && <form onSubmit={submit}>
            <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-100">{r.kind === 'Program' ? `How was ${r.about}?` : `How is ${r.about} for ${child}?`.replace('How is', r.kind === 'Class 6' ? 'How is' : 'How was')}</h1>
            <p className="mb-4 mt-2 text-base text-zinc-400">With {who.replace(/\.$/, '')}. Three questions, 1 minute. The trainer does not see who wrote it.</p>
            <StarRow name="enjoy" question={`${child[0].toUpperCase() + child.slice(1)} ${r.child ? 'enjoys the classes and takes' : 'enjoyed it and took'} part`} value={a.enjoy} onChange={(enjoy) => setA({ ...a, enjoy })} />
            <StarRow name="teach" question={r.child ? 'The trainer explains well and shows the progress' : 'The trainer explained well'} value={a.teach} onChange={(teach) => setA({ ...a, teach })} />
            <StarRow name="ready" question={r.child ? 'The trainer is on time and prepared' : 'The trainer was on time and prepared'} value={a.ready} onChange={(ready) => setA({ ...a, ready })} />
            <fieldset className="border-t border-zinc-800 py-4"><legend className="float-left mb-2 w-full text-base font-medium text-zinc-100">{course ? `Would you like ${child} to take the next course?` : 'Would you like to work with us again?'}</legend>
              <div className="clear-both flex flex-wrap gap-2">{['Yes', 'Maybe', 'No'].map((n) => <button key={n} type="button" aria-pressed={a.next === n} onClick={() => setA({ ...a, next: a.next === n ? '' : n })} className={`min-h-11 rounded-full border px-5 text-base ${a.next === n ? 'border-transparent bg-sun font-semibold text-on-sun' : 'border-zinc-600 text-zinc-200 hover:bg-white/5'}`}>{n}</button>)}</div></fieldset>
            <div className="border-t border-zinc-800 py-4"><label htmlFor="rt-comment" className="mb-2 block text-base font-medium text-zinc-100">Anything we should know? (optional)</label><textarea id="rt-comment" rows={3} maxLength={1000} className="input text-base" value={a.comment} onChange={(e) => setA({ ...a, comment: e.target.value })} /></div>
            {problem && <p role="alert" className="mb-3 text-sm text-rose-400">{problem}</p>}
            <button type="submit" disabled={busy} className="btn-primary min-h-12 w-full justify-center text-base">{busy ? 'Sending…' : 'Send'}</button>
          </form>}
        </div>
        {r?.certificate && <Certificate c={r.certificate} />}
      </div>
    </main>
  )
}
