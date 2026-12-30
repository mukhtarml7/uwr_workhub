// The email with the rating link. Plain JavaScript, so the app's tests read the same file.
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const first = (s) => String(s ?? '').trim().split(/\s+/)[0] || ''

/** Subject and text for one rating. `sends`: how many times it went out already. */
export function letter({ kind, about, child, trainers, name, sends = 0, link, app }) {
  const kid = first(child)
  const lines = {
    'Class 6': [`How is ${about} going for ${kid}?`, `${kid} has finished 6 classes of ${about} with ${trainers}. Please tell us how it is going, so we can make the next classes better.`],
    'End of course': [`${kid} finished ${about}`, `Congratulations! ${kid} has finished ${about} with ${trainers}. Please rate the course. After that you can open and print ${kid}'s certificate.`],
    Competition: [`How was ${about} for ${kid}?`, `${kid} took part in ${about} with ${trainers}. Please tell us how it was.`],
    Program: [`How was ${about}?`, `${about} with ${trainers} is finished. Please tell us how it was for you and your students.`],
  }[kind]
  lines[1] = lines[1].replace(/\.\./g, '.') // a name such as "Rahul S." at the end of a sentence
  const subject = (sends ? 'Reminder: ' : '') + lines[0].replace(/[\r\n]+/g, ' ')
  const hello = name?.trim() ? `Dear ${name.trim()},` : 'Hello,'
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif;color:#18181b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:12px"><tr><td style="padding:24px">
<table role="presentation" width="100%"><tr><td><img src="${app}/brand/uwr.png" alt="Unique World Robotics" height="56"></td><td align="right"><img src="${app}/brand/first-robotics.png" alt="First Robotics" height="48"></td></tr></table>
<h1 style="font-size:22px;margin:24px 0 12px">${esc(lines[0])}</h1>
<p style="font-size:16px;line-height:24px">${esc(hello)}</p><p style="font-size:16px;line-height:24px">${esc(lines[1])}</p>
<p style="margin:24px 0"><a href="${esc(link)}" style="display:inline-block;background:#0b5cad;color:#ffffff;text-decoration:none;font-size:16px;font-weight:bold;padding:14px 24px;border-radius:8px">Rate in 1 minute</a></p>
<p style="font-size:14px;line-height:20px;color:#52525b">Three questions, no login. The trainer does not see who wrote it.<br>If the button does not open, copy this address: ${esc(link)}</p>
<p style="font-size:14px;line-height:20px;color:#52525b">Unique World Robotics</p></td></tr></table></body></html>`
  const text = `${hello}\n\n${lines[1]}\n\nRate in 1 minute: ${link}\n\nThree questions, no login. The trainer does not see who wrote it.\n\nUnique World Robotics`
  return { subject, html, text }
}

const b64 = (s) => { let out = ''; for (const b of new TextEncoder().encode(s)) out += String.fromCharCode(b); return btoa(out) }
const wrap = (s) => s.replace(/.{76}/g, '$&\r\n')
/** The message the way Gmail wants it: RFC 822, base64url. Addresses with a line break or a comma are refused. */
export function mime({ from, to, subject, html, text }) {
  if ([from, to].some((a) => !/^[^@\s,;<>"]+@[^@\s,;<>"]+$/.test(a))) throw new Error('bad address')
  // An encoded word may hold 75 characters: long subjects take several, cut between letters.
  const words = [...subject].reduce((all, c) => { const last = all.at(-1); if (new TextEncoder().encode(last + c).length > 42) all.push(c); else all[all.length - 1] = last + c; return all }, [''])
  const part = (type, body) => `--wh-part\r\nContent-Type: ${type}; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${wrap(b64(body))}\r\n`
  const message = [`From: "Unique World Robotics" <${from}>`, `To: ${to}`, `Subject: ${words.map((w) => `=?UTF-8?B?${b64(w)}?=`).join('\r\n ')}`, 'MIME-Version: 1.0', 'Content-Type: multipart/alternative; boundary="wh-part"', '', part('text/plain', text) + part('text/html', html) + '--wh-part--'].join('\r\n')
  return b64(message).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
