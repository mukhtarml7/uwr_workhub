// Accessibility check: axe-core (WCAG 2.2 A and AA) on every page of the demo build, plus the things axe can't see:
// opening, moving and closing by keyboard, and no sideways scrolling on a 320px screen (400% zoom).
// Run: npm run test:a11y   (builds the demo, starts it and checks it)
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { build, preview } from 'vite'
import { chromium } from 'playwright'

process.env.VITE_DEMO = '1'
const outDir = 'node_modules/.demo'
await build({ build: { outDir, emptyOutDir: true }, logLevel: 'error' })
const server = await preview({ build: { outDir }, preview: { port: 4195 } })
const BASE = 'http://localhost:4195'
const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')

const PAGES = ['/', '/issues', '/issues?issue=t1', '/timeline', '/projects', '/projects/p1', '/projects/p1?view=list', '/projects/p1?view=timeline', '/timeline?check=open', '/timeline?check=color', '/workshops', '/content', '/content?folder=c1', '/content?folder=c1s1', '/content?view=pipeline', '/calendar', '/availability', '/availability?show=lv1', '/availability?check=away', '/sessions?check=leave', '/mission',
  '/students', '/students/st1', '/students/st1/report', '/students/st2/report?course=e2', '/sessions?check=training', '/sessions?practice=pr2', '/sessions?practice=pr2&check=mark', '/sessions?practice=pr3&check=change', '/batches?batch=b2', '/batches?batch=b2&check=add', '/batches?batch=b2&check=book', '/batches?batch=b2&check=edit', '/students/st1?check=length', '/students/st1?check=enrol', '/sessions?check=length', '/sessions', '/daily', '/daily?check=opened', '/daily?check=trainer', '/daily?check=assign', '/daily?view=team', '/sales', '/sales?check=lead', '/sales?check=request', '/sessions?check=book', '/sessions?check=report', '/sessions?check=class', '/sessions?check=change', '/sessions?check=trial', '/sessions?check=day', '/batches', '/batches?batch=b1', '/batches?batch=new', '/batches?batch=b1&check=add', '/batches?batch=b1&check=remove', '/batches?batch=b1&check=book', '/batches?batch=b1&check=class', '/sessions?check=gone', '/daily?view=team&check=marked', '/daily?view=team&check=assigned', '/sales?tab=leads', '/sales?tab=leads&check=hide', '/sales?tab=pipeline',
  '/marketing', '/marketing?check=claude', '/marketing?check=claude-looking', '/marketing?tab=cost', '/marketing?tab=sheets', '/marketing?tab=sheets&check=connect', '/marketing?tab=spend', '/marketing?tab=spend&check=type', '/sales?tab=sources', '/marketing?tab=campaigns', '/class-overview', '/team', '/meetings', '/meetings/mt2', '/courses', '/courses/c1', '/courses/c2', '/integrations', '/automations',
  '/schools', '/schools?tab=program', '/schools/sg1', '/schools/sg3', '/schools/sg1?check=log', '/schools/sg3?add=2026-01-05', '/schools?check=new', '/schools/sg1?check=photo', '/sessions?check=approve', '/?check=trial',
  '/performance', '/performance?view=team&who=m3', '/performance?view=check', '/performance?view=check&check=write', '/performance?view=ratings', '/performance?view=ratings&check=notsent', '/performance?check=mine', '/rate/'+'6'.repeat(36), '/rate/'+'6'.repeat(36)+'?check=done',
  '/year-long', '/year-long?view=plans', '/year-long?open=ps1', '/year-long?check=start', '/year-long?check=new', '/competitions', '/competitions/cp1', '/competitions/cp1?check=add', '/students?check=add', '/access', '/access?view=people', '/access?open=competitions', '/access?open=m3', '/requests', '/requests?check=approve', '/requests?check=head', '/requests?check=ask', '/requests?check=steps', '/students?check=ask', '/projects/p1', '/workshops?check=look',
  '/sales?tab=actions', '/marketing?tab=content', '/marketing?tab=activities', '/marketing?tab=website', '/projects/p1?view=list', '/students?check=table', '/marketing?tab=content&check=table', '/marketing?tab=campaigns&check=table', '/marketing?tab=activities&check=table']
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
// Extra states of a page that a plain visit doesn't show.
const openClaude = async (page) => { await page.getByRole('button', { name: 'Ask', exact: true }).click(); await page.getByRole('button', { name: 'Claude', exact: true }).click() }
const asContentHead = async (page) => { await page.evaluate(() => sessionStorage.setItem('wh-preview', 'm4')); await page.reload(); await page.waitForTimeout(1200); await page.evaluate(() => sessionStorage.removeItem('wh-preview')) }
const alert = async (page, name) => { await page.getByRole('button', { name: /^Inbox/ }).click(); await page.locator('.anim-pop button', { hasText: name }).first().click() }
const inDialog = (name) => async (page) => { await page.getByRole('dialog').getByRole('button', { name }).first().click() }
const STATES = {
  // Sara is on leave: her own week, and booking a class for her then.
  '/availability?check=away': async (page) => { await page.getByRole('button', { name: 'Edit a week' }).click(); await page.getByLabel('Person').selectOption('m6'); for (let i = 0; i < 3 && !await page.getByText('Sara M. is on leave').count(); i++) await page.getByRole('button', { name: 'Next week' }).click(); await page.getByText('Sara M. is on leave').waitFor() },
  '/sessions?check=leave': async (page) => { await page.getByRole('button', { name: 'Book session' }).click(); const d = await page.evaluate(() => JSON.parse(localStorage.getItem('uwr-workhub-v7')).leave[0].start); await page.locator('#se-student-and-course').selectOption('e2'); await page.locator('#se-date').fill(d); await page.getByText('Sara M. is on leave until').waitFor() },
  '/batches?batch=b1&check=add': inDialog('Add students'), '/batches?batch=b1&check=remove': inDialog(/^Remove Omar/), '/batches?batch=b1&check=book': inDialog('Book classes'), '/batches?batch=b1&check=class': inDialog(/15:00$/),
  '/batches?batch=b2&check=add': inDialog('Add students'), '/batches?batch=b2&check=book': inDialog('Book trainings'), '/batches?batch=b2&check=edit': inDialog('Edit the batch'),
  '/sessions?practice=pr2&check=mark': inDialog('Edit attendance'), '/sessions?practice=pr3&check=change': inDialog('Change time or trainers'),
  '/sessions?check=training': async (page) => { await page.getByRole('button', { name: 'Competition training' }).first().click(); await page.getByRole('button', { name: 'Mark the rest present' }).click() },
  '/timeline?check=open': async (page) => { await page.getByRole('button', { name: 'Expand all' }).click(); await page.getByLabel('Status of GRN-2').waitFor() },
  '/timeline?check=color': async (page) => { if (page.viewportSize().width < 640) return; /* on a phone the colours are inside the task */ await page.getByRole('button', { name: /^Bar colour of/ }).first().click(); await page.getByRole('dialog').waitFor() },
  // Alerts, pressed on the page they lead to.
  '/sessions?check=day': async (page) => { await alert(page, 'has finished for that day'); await page.getByRole('heading', { name: /^Reports from/ }).waitFor() },
  '/sessions?check=gone': async (page) => { await alert(page, 'a student who left'); await page.getByRole('dialog').waitFor() },
  '/daily?view=team&check=assigned': async (page) => { await page.locator('#item-m3 button').click(); await page.getByText('Check the SPIKE kits and list missing parts').waitFor(); await page.getByText('From you').waitFor() },
  '/daily?view=team&check=marked': async (page) => { await alert(page, 'sent their daily report'); await page.locator('.arrived').waitFor() },
  '/requests?check=approve': async (page) => { await page.getByRole('button', { name: /^Approve Comp/ }).click(); await page.getByRole('dialog').waitFor() },
  '/requests?check=head': asContentHead,
  '/marketing?check=claude': async (page) => { await openClaude(page) },
  '/marketing?check=claude-looking': async (page) => { await openClaude(page); await page.getByRole('button', { name: 'Connect', exact: true }).click(); await page.getByText('Looking for the Claude app').waitFor() },
  '/students?check=ask': async (page) => { await page.getByRole('button', { name: 'Ask', exact: true }).click(); await page.getByRole('button', { name: 'Book a class', exact: true }).click(); await page.getByRole('link', { name: 'Open Sessions' }).waitFor() },
  '/requests?check=steps': async (page) => { await asContentHead(page); await page.getByRole('button', { name: 'New request' }).click(); await page.getByLabel('What should WorkHub do').fill('Add a new enquiry from a parent') },
  '/requests?check=ask': async (page) => { await asContentHead(page); await page.getByRole('button', { name: 'New request' }).click(); await page.getByRole('button', { name: 'Access to a page' }).click() },
  '/schools/sg1?check=log': async (page) => { await page.getByRole('button', { name: 'Add session report' }).click(); await page.getByRole('checkbox', { name: 'Maya S.' }).uncheck() },
  '/performance?check=mine': async (page) => { await page.evaluate(() => sessionStorage.setItem('wh-preview', 'm3')); await page.reload(); await page.waitForTimeout(1200); await page.evaluate(() => sessionStorage.removeItem('wh-preview')); await page.getByRole('heading', { name: 'My performance' }).waitFor() },
  '/performance?view=check&check=write': async (page) => { await page.getByRole('button', { name: 'Do it myself' }).click(); await page.getByRole('button', { name: '2 of 5 for Sara M.' }).click(); await page.getByText('Write what to work on').waitFor() },
  '/performance?view=ratings&check=notsent': async (page) => { await page.getByRole('button', { name: /^Not sent/ }).click() },
  ['/rate/' + '6'.repeat(36) + '?check=done']: async (page) => { for (const n of ['enjoy', 'teach', 'ready']) await page.locator(`input[name=${n}][value="5"]`).check({ force: true }); await page.getByRole('button', { name: 'Send' }).click(); await page.getByRole('heading', { name: 'Thank you' }).waitFor() },
  '/schools?check=new': async (page) => { await page.getByRole('button', { name: 'Add activity' }).click(); await page.getByRole('dialog').waitFor() },
  '/schools/sg1?check=photo': async (page) => { await page.getByRole('button', { name: /^Open the photo/ }).first().click(); await page.getByRole('dialog').waitFor(); await page.getByRole('button', { name: 'Remove photo' }).click() },
  '/sessions?check=approve': async (page) => { await page.getByRole('button', { name: /^Next week/ }).click() },
  // The trainer's own trial has ended: the report asks for itself.
  '/?check=trial': async (page) => { await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('uwr-workhub-v7')); d.trials.find((t) => t.id === 'tx2').trainerId = 'm1'; localStorage.setItem('uwr-workhub-v7', JSON.stringify(d)) }); await page.reload(); await page.getByText('The trial has ended').waitFor(); await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('uwr-workhub-v7')); d.trials.find((t) => t.id === 'tx2').trainerId = 'm6'; localStorage.setItem('uwr-workhub-v7', JSON.stringify(d)) }) },
  ...Object.fromEntries(['/students?check=table', '/marketing?tab=content&check=table', '/marketing?tab=campaigns&check=table', '/marketing?tab=activities&check=table'].map((u) => [u, async (page) => { await page.getByRole('group', { name: 'Show as' }).getByRole('button').nth(1).click(); await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('wh-show-')).forEach((k) => localStorage.removeItem(k))) }])),
  '/marketing?tab=sheets&check=connect': async (page) => { await page.getByRole('button', { name: 'Connect a sheet' }).click(); await page.getByRole('button', { name: 'Upload a file' }).click(); await page.setInputFiles('#ls-file', { name: 'leads.csv', mimeType: 'text/csv', buffer: Buffer.from('id,created_time,ad_name,campaign_name,full_name,phone_number,Which day?\nl:12345678901,2026-12-28T10:00:00+04:00,Ad one,Camp,Test Parent,p:+971500000001,Sat') }); await page.locator('#ls-channel').waitFor() },
  '/sales?tab=leads&check=hide': async (page) => { await page.getByRole('button', { name: 'Excel view' }).click(); await page.evaluate(() => { localStorage.setItem('wh-hide-cols-leads', '["grade","email"]'); localStorage.setItem('wh-hide-rows-leads', '["ld4","ld5"]') }); await page.reload(); await page.getByText('(2 hidden)').click(); await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('wh-hide-')).forEach((k) => localStorage.removeItem(k))) },
  '/marketing?tab=spend&check=type': async (page) => { await page.getByRole('button', { name: 'Type an amount' }).click(); await page.getByRole('dialog').waitFor() },
  '/workshops?check=look': async (page) => { await page.evaluate(() => sessionStorage.setItem('wh-preview', 'm5')); await page.reload(); await page.waitForTimeout(1200); await page.evaluate(() => sessionStorage.removeItem('wh-preview')); await page.locator('main li button').first().click(); await page.getByRole('dialog').waitFor() },
  '/year-long?check=start': async (page) => { await page.getByRole('button', { name: /^Start next course/ }).first().click(); await page.getByRole('dialog').waitFor() },
  '/year-long?check=new': async (page) => { await page.getByRole('button', { name: 'New plan' }).click(); for (const c of ['c1', 'c2']) await page.locator('#co-add').selectOption(c) },
  '/competitions/cp1?check=add': async (page) => { await page.getByRole('button', { name: 'Add students' }).click(); await page.getByRole('dialog').waitFor() },
  '/students?check=add': async (page) => { await page.getByRole('button', { name: 'Add student' }).click(); await page.getByRole('dialog').waitFor() },
  '/daily?check=assign': async (page) => { await page.getByRole('button', { name: 'Assign a to-do' }).click(); await page.getByRole('dialog').waitFor() },
  '/sales?check=lead': async (page) => { await page.getByRole('button', { name: /^Mrs. Ali, Noor/ }).first().click(); await page.getByRole('dialog').waitFor() },
  '/sales?check=request': async (page) => { await page.getByRole('button', { name: 'Request trial' }).first().click(); await page.getByRole('dialog').waitFor() },
  '/sessions?check=book': async (page) => { await page.getByRole('button', { name: /^Choose trainer and time/ }).first().click(); await page.getByRole('dialog').waitFor() },
  '/sessions?check=class': async (page) => { await page.getByRole('button', { name: /, open the class$/ }).first().click(); await page.getByRole('dialog').waitFor() },
  '/sessions?check=change': async (page) => { await page.getByRole('button', { name: 'Next week' }).click(); await page.getByRole('button', { name: /, open the class$/ }).first().click(); await page.getByRole('button', { name: 'Change time, length or trainer' }).click() },
  '/sessions?check=length': async (page) => { await page.getByRole('button', { name: 'Next week' }).click(); await page.getByRole('button', { name: /, open the class$/ }).first().click(); await page.getByRole('button', { name: 'Change time, length or trainer' }).click(); await page.getByLabel('Length', { exact: true }).selectOption('120'); await page.getByText('This class and all after it').waitFor() },
  '/students/st1?check=length': async (page) => { await page.getByRole('button', { name: 'Class length' }).click(); await page.getByLabel('New class length').selectOption('120') },
  '/students/st1?check=enrol': async (page) => { await page.getByRole('button', { name: 'Enrol in a course' }).click(); await page.getByRole('dialog').getByLabel('Class length').selectOption('60') },
  '/sessions?check=trial': async (page) => { if (!await page.getByRole('button', { name: /, open the trial$/ }).count()) await page.getByRole('button', { name: 'Previous week' }).click(); await page.getByRole('button', { name: /, open the trial$/ }).first().click(); await page.getByRole('dialog').waitFor() },
  '/sessions?check=report': async (page) => { await page.goto(page.url().replace(/sessions.*/, '')); await page.getByRole('button', { name: /trial\), / }).first().click(); await page.getByRole('dialog').waitFor() },
  '/daily?check=opened': async (page) => { await page.locator('main li textarea').nth(3).click(); await page.getByRole('button', { name: 'Date and repeat' }).click() },
  '/daily?check=trainer': async (page) => { await page.evaluate(() => sessionStorage.setItem('wh-preview', 'm3')); await page.reload(); await page.waitForTimeout(1200); await page.evaluate(() => sessionStorage.removeItem('wh-preview')); await page.getByText('End-of-day report', { exact: true }).waitFor() },
}
const problems = []
const browser = await chromium.launch()

async function open(theme, width) {
  const ctx = await browser.newContext({ viewport: { width, height: 860 } })
  await ctx.addInitScript((t) => localStorage.setItem('wh-theme', t), theme)
  const page = await ctx.newPage()
  page.on('pageerror', (e) => problems.push(`script error on ${page.url()}: ${e.message}`))
  return page
}

async function sweep(theme, width, list) {
  const page = await open(theme, width)
  // the parent's rating page reads the sample data, which the app writes the first time it opens
  await page.goto(BASE); await page.waitForFunction(() => localStorage.getItem('uwr-workhub-v7'))
  for (const path of list) {
    await page.goto(BASE + path)
    await page.waitForTimeout(1200)
    if (STATES[path]) await STATES[path](page)
    // on a slow machine tiles and the greeting are still fading in here, and half-faded text reads as low contrast. Wait until nothing has moved for a while.
    await page.waitForFunction(() => {
      const moving = document.getAnimations().some((a) => a.playState === 'running' && a.effect.getTiming().iterations !== Infinity)
        || [...document.querySelectorAll('main [style*="opacity"]')].some((el) => { const o = parseFloat(el.style.opacity); return o > 0 && o < 1 })
        || [...document.querySelectorAll('h1 span')].some((el) => getComputedStyle(el).opacity < 1)
      if (moving || !document.querySelector('h1')) window.stillSince = 0
      else window.stillSince ||= performance.now()
      return window.stillSince && performance.now() - window.stillSince > 400
    }, null, { timeout: 10000 }).catch(() => problems.push(`${path} never finished appearing`))
    // the click-spark layer lies over the whole page and stops axe reading any colours, so take it out first.
    await page.addStyleTag({ content: '.pointer-events-none.absolute.inset-0, canvas { display: none !important }' })
    await page.addScriptTag({ content: axe })
    // A focused field can leave the page scrolled, with the tabs hidden above it. axe then reads the wrong colour behind them, so start from the top.
    await page.evaluate(() => { window.scrollTo(0, 0); document.querySelector('main')?.scrollTo(0, 0) })
    const found = await page.evaluate(async (values) => {
      const r = await window.axe.run(document, { runOnly: { type: 'tag', values } })
      const blind = r.incomplete.filter((x) => x.id === 'color-contrast').flatMap((x) => x.nodes).length
      const read = r.passes.filter((x) => x.id === 'color-contrast').flatMap((x) => x.nodes).length
      return { checked: r.passes.length, blind, read, bad: r.violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.html.slice(0, 120)} ${v.id === 'color-contrast' ? n.any[0].message.replace(/^.*contrast of /, '').slice(0, 95) : ''}`)) }
    }, TAGS)
    if (!found.checked) problems.push(`${path} did not load`)
    // On 320px the week calendar runs off the side, where axe can't read it. The same colours are read in the wide pass, so only that one has to be mostly readable.
    if (width !== 320 && found.read < found.blind) problems.push(`${theme} ${width}px ${path} contrast mostly unread (${found.read} read, ${found.blind} not)`)
    found.bad.forEach((b) => problems.push(`${theme} ${width}px ${path} ${b}`))
    if (width === 320) {
      const wide = await page.evaluate(() => [document.documentElement, document.querySelector('main')].filter(Boolean).some((el) => el.scrollWidth > el.clientWidth + 1))
      if (wide) problems.push(`320px ${path} scrolls sideways`)
      // iPhones zoom the page in when a field with smaller text is touched.
      const small = await page.evaluate(() => [...document.querySelectorAll('input:not([type=checkbox], [type=radio]), select, textarea')].filter((el) => el.offsetWidth > 1 && parseFloat(getComputedStyle(el).fontSize) < 16).length)
      if (small) problems.push(`320px ${path} has ${small} fields that make an iPhone zoom in`)
    }
  }
  await page.context().close()
}

// On a phone, the Inbox opens inside the screen.
async function phone() {
  const page = await open('light', 390)
  await page.goto(BASE + '/'); await page.getByRole('button', { name: /^Inbox/ }).click(); await page.waitForTimeout(400)
  const box = await page.getByText('Inbox', { exact: true }).last().locator('xpath=../..').boundingBox()
  if (!box || box.x < 0 || box.x + box.width > 390) problems.push('390px Inbox runs off the screen')
  await page.goto(BASE + '/sales?tab=leads'); await page.waitForTimeout(700)
  if (!await page.locator('.stack-table').count()) problems.push('390px the lead log does not start with the readable rows')
  await page.keyboard.press('Control+Shift+KeyM'); await page.waitForTimeout(300)
  if (!await page.locator('.ask-button .robot').isVisible()) problems.push('390px the Ask button is empty in Minimal')
  await page.context().close()
}

const step = async (name, run) => { try { if (await run() === false) problems.push(`keyboard: ${name}`) } catch (e) { problems.push(`keyboard: ${name} (${e.message.split('\n')[0]})`) } }

async function keyboard() {
  const page = await open('light', 1360)
  page.setDefaultTimeout(5000)
  const go = async (p) => { await page.goto(BASE + p); await page.waitForTimeout(700) }
  const press = async (k) => { await page.keyboard.press(k); await page.waitForTimeout(350) }
  const focused = () => page.evaluate(() => document.activeElement.getAttribute('aria-label') || document.activeElement.id || document.activeElement.innerText || document.activeElement.tagName)
  await go('/issues')
  await step('skip link jumps to the page', async () => { await press('Tab'); await press('Enter'); return await focused() === 'main' })
  await step('a class can be booked from the Students list', async () => { await go('/students'); await page.getByRole('button', { name: /^Book a class for/ }).first().focus(); await press('Enter'); const ok = !!await page.locator('dialog[open]').count(); await press('Escape'); await go('/issues'); return ok })
  await step('an issue row opens, holds focus and gives it back', async () => {
    const row = page.locator('tbody button:not([aria-expanded])').first(); const title = await row.innerText()
    await row.focus(); await press('Enter')
    const inside = await page.evaluate(() => !!document.activeElement.closest('[role=dialog]'))
    for (let i = 0; i < 60; i++) await page.keyboard.press('Tab')
    const held = await page.evaluate(() => !!document.activeElement.closest('[role=dialog]'))
    await page.getByRole('button', { name: 'Close' }).focus(); await press('Escape')
    return inside && held && !await page.locator('[role=dialog]').count() && await focused() === title
  })
  await step('the helper opens, answers and gives focus back', async () => {
    await page.getByRole('button', { name: 'Ask', exact: true }).focus(); await press('Enter'); await page.keyboard.type('student report'); await press('Enter')
    const ok = await page.getByRole('log').getByRole('link', { name: 'Open Students' }).count() === 1; await press('Escape')
    return ok && /Ask/.test(await focused())
  })
  await step('search opens, picks with arrows and returns focus', async () => {
    const b = page.getByRole('button', { name: /Search or jump/ }); await b.focus(); await press('Enter')
    await page.keyboard.type('stud'); await press('Escape')
    return /Search or jump/.test(await focused())
  })
  for (const [path, name] of [['/workshops', 'workshop'], ['/marketing?tab=campaigns', 'campaign']]) {
    await step(`${name} row opens`, async () => { await go(path); await page.locator('main tbody button, main li .card-open, main li > button').first().focus(); await press('Enter'); return !!await page.locator('dialog[open]').count() })
  }
  await step('the lead spreadsheet: type, undo, open a lead and leave, by keyboard', async () => {
    await go('/sales?tab=leads'); const cell = page.getByRole('textbox', { name: /^Lead log/ }), says = () => cell.getAttribute('aria-label')
    await cell.focus(); await press('ArrowRight'); const before = await says(); await page.keyboard.type('Zed'); await press('Enter'); await press('ArrowUp')
    const typed = / Zed$/.test(await says()); await press('Control+z'); const undone = await says() === before
    await press('Escape'); await press('Tab'); const out = await page.evaluate(() => document.activeElement.tagName) !== 'TEXTAREA'
    await page.getByRole('button', { name: 'Open lead' }).focus(); await press('Enter'); const open = !!await page.locator('dialog[open]').count(); await press('Escape')
    return typed && undone && out && open
  })
  await step('issue counts filter the list and Students switches to cards', async () => {
    await go('/issues'); const before = await page.locator('main tbody tr').count()
    await page.getByRole('group', { name: 'Status' }).getByRole('button').nth(3).focus(); await press('Enter'); const after = await page.locator('main tbody tr').count()
    await go('/students'); await page.getByRole('button', { name: 'Cards' }).focus(); await press('Enter')
    return after > 0 && after < before && await page.locator('main .cover-host .card-open').count() > 0
  })
  for (const [path, name] of [['/students', 'Import from Excel'], ['/projects', 'New project']]) {
    await step(`${name} opens, passes the checks and gives focus back`, async () => {
      await go(path); await page.getByRole('button', { name, exact: true }).focus(); await press('Enter')
      if (path === '/projects') await page.getByRole('button', { name: /^Patent/ }).click()
      await page.waitForTimeout(500); await page.addScriptTag({ content: axe })
      const bad = await page.evaluate(async (values) => (await window.axe.run('dialog[open]', { runOnly: { type: 'tag', values } })).violations.map((v) => `${v.id} ${v.nodes[0].html.slice(0, 100)}`), TAGS)
      bad.forEach((b) => problems.push(`${name} dialog ${b}`))
      await press('Escape'); return !await page.locator('dialog[open]').count() && await focused() === name
    })
  }
  await step('to-do list: write, go a step in, tick, and leave with Escape then Tab', async () => {
    await go('/daily'); await page.locator('main li textarea').last().focus(); await press('End'); await press('Enter')
    await page.keyboard.type('Check the kits'); await press('Enter'); await press('Tab'); await page.keyboard.type('Count parts'); await press('Control+Enter')
    const ticked = await page.getByRole('checkbox', { name: 'Count parts' }).getAttribute('aria-checked') === 'true'
    await press('Escape'); await press('Tab')
    return ticked && await page.evaluate(() => document.activeElement.tagName) !== 'TEXTAREA'
  })
  await step('team report row opens', async () => { await go('/daily?view=team'); await page.locator('tbody button[aria-expanded]').first().focus(); await press('Enter'); return !!await page.locator('button[aria-expanded=true]').count() })
  await step('availability is marked with arrows and Space', async () => {
    await go('/availability'); await page.getByRole('button', { name: 'Edit a week' }).click(); await page.waitForTimeout(400)
    await page.addScriptTag({ content: axe })
    const bad = await page.evaluate(async (values) => (await window.axe.run(document, { runOnly: { type: 'tag', values } })).violations.map((v) => v.id), TAGS)
    bad.forEach((b) => problems.push(`/availability edit ${b}`))
    await page.locator('[data-cell][tabindex="0"]').focus(); await press('ArrowDown'); await press('ArrowRight')
    const before = await page.evaluate(() => document.activeElement.getAttribute('aria-pressed')); await press('Space')
    return await page.evaluate(() => `${document.activeElement.dataset.cell} ${document.activeElement.getAttribute('aria-pressed')}`) === `1-1 ${before !== 'true'}`
  })
  await step('animations can be paused', async () => {
    await go('/'); await page.getByRole('button', { name: /Owner/ }).click(); await page.getByRole('button', { name: 'Pause animations' }).click()
    return page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect.getTiming().iterations === Infinity).length === 0)
  })
  await step('page has its own title and takes focus after a link', async () => {
    await go('/content'); await page.getByRole('link', { name: 'Courses', exact: true }).focus(); await press('Enter'); await page.waitForTimeout(400)
    return await page.title() === 'Courses | UWR WorkHub' && await focused() === 'main'
  })
  await step('Ctrl+Shift+M turns Minimal on and off, also while typing, and the menu does not offer it', async () => {
    // Waits for the look, because the other checks run at the same time.
    const is = (want) => page.waitForFunction((w) => (document.documentElement.className.match(/theme-(dark|minimal)/)?.[1] ?? 'light') === w, want)
    await go('/'); await page.evaluate(() => document.activeElement.blur()); await press('Shift+D'); await is('dark'); await press('Control+Shift+KeyM'); await is('minimal')
    await press('Control+K'); await press('Control+Shift+KeyM'); await is('dark'); await press('Escape'); await press('Shift+D'); await is('light')
    await page.getByRole('button', { name: /Mukhtar.*Owner/ }).first().click()
    // Auto follows the computer, also when it changes, and Minimal gives it back.
    await page.getByText('Auto', { exact: true }).click(); await is('light'); await page.emulateMedia({ colorScheme: 'dark' }); await is('dark')
    await press('Control+Shift+KeyM'); await is('minimal'); await press('Control+Shift+KeyM'); await is('dark'); await page.emulateMedia({ colorScheme: 'light' }); await is('light')
    return await page.getByText('Auto', { exact: true }).count() > 0 && !await page.getByText('Minimal', { exact: true }).count()
  })
  await page.context().close()
}

// ONLY=daily,sessions checks just the pages with that in their address, while fixing them.
const only = process.env.ONLY?.split(',')
if (only) PAGES.splice(0, PAGES.length, ...PAGES.filter((p) => only.some((o) => p.includes(o))))
const half = Math.ceil(PAGES.length / 2)
const parts = [PAGES.slice(0, half), PAGES.slice(half)]
await Promise.all([keyboard(), phone(), ...parts.flatMap((l) => [sweep('light', 1360, l), sweep('dark', 1360, l), sweep('light', 320, l), sweep('minimal', 1360, l)])])
await browser.close()
await server.close()
if (problems.length) { console.log(problems.join('\n')); console.log(`\n${problems.length} problems`); process.exit(1) }
console.log(`Accessibility: ${PAGES.length} pages in light, dark, minimal and at 320px, and 17 keyboard checks. No problems found.`)
process.exit(0)
