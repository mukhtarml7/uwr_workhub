// The daily work, clicked through in the demo build: fill in the form, save, reload, and check that it is really there.
// Also opens every page as every person, to see that nobody lands on a broken page.
// Run: npm run test:flows   (ONLY=batch checks just the flows with that word, without the people)
import { build, preview } from 'vite'
import { chromium } from 'playwright'

process.env.VITE_DEMO = '1'
const outDir = 'node_modules/.demo-flows'
await build({ build: { outDir, emptyOutDir: true }, logLevel: 'error' })
const server = await preview({ build: { outDir }, preview: { port: 4196 } })
const BASE = 'http://localhost:4196'
const browser = await chromium.launch()
const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10)
const need = (ok, what) => { if (!ok) throw new Error(what) }

const flows = {
  async 'add a student with a course'({ page, open, dialog, db }) {
    await open('/students', 'Add student')
    await dialog().getByLabel('Student name').fill('Test Child')
    await dialog().getByLabel('Guardian phone').fill('0500000000')
    await dialog().getByLabel(/^Course/).selectOption({ index: 1 })
    await dialog().getByRole('button', { name: 'Add student' }).click()
    await dialog().waitFor({ state: 'detached' })
    const s = (await db()).students.find((x) => x.name === 'Test Child')
    need(s, 'student not saved')
    need((await db()).enrolments.some((e) => e.studentId === s.id), 'course not saved')
    await page.goto(`${BASE}/students/${s.id}`)
    await page.getByRole('heading', { name: 'Test Child' }).first().waitFor()
  },
  async 'book a class, but not while the trainer is on leave'({ page, open, dialog, db }) {
    const before = (await db()).sessions.length
    await open('/sessions', 'Book session')
    const book = dialog().getByRole('button', { name: 'Book session' })
    await dialog().getByLabel('Student and course').selectOption({ index: 1 })
    await dialog().getByLabel('Start').fill('08:00')
    await dialog().getByLabel('Date').fill(day(12)) // the demo trainer's leave
    await dialog().getByRole('radio', { name: /Sara M\./ }).check()
    need(await book.isDisabled(), 'a trainer on leave can be booked')
    await dialog().getByLabel('Date').fill(day(20))
    await book.click()
    await page.getByText('Booked 1 session').waitFor()
    const now = (await db()).sessions
    need(now.length === before + 1 && now.some((s) => s.date === day(20) && s.start === '08:00'), 'class not saved')
  },
  async 'write a class report'({ page, dialog, db }) {
    await page.goto(`${BASE}/sessions`)
    await page.locator('main').getByRole('button', { name: /^Log feedback/ }).first().click()
    await dialog().locator('textarea').first().fill('Tested the robot arm')
    for (const t of await dialog().locator('textarea').all()) if (!await t.inputValue()) await t.fill('Good work today')
    await dialog().getByRole('button', { name: /Save and complete/ }).click()
    await page.waitForTimeout(500)
    need(JSON.stringify((await db()).sessions.filter((s) => s.status === 'Completed')).includes('Tested the robot arm'), 'report not saved')
  },
  async 'make a batch'({ page, open, dialog, db }) {
    await open('/batches', 'New batch')
    await dialog().getByLabel('Batch name').fill('Test batch')
    await dialog().getByLabel('Course').selectOption({ index: 1 })
    await dialog().getByLabel('Sun').check()
    await dialog().getByLabel('Start').fill('08:00')
    await dialog().getByRole('radio', { name: /Sara M\./ }).check()
    await dialog().getByRole('button', { name: /Next/ }).click()
    await page.waitForTimeout(500)
    need((await db()).batches.some((b) => b.name === 'Test batch'), 'batch not saved')
  },
  async 'batch: a course batch with a second trainer, whose schedule shows it too'({ page, dialog, db }) {
    await page.goto(`${BASE}/batches?batch=b1`)
    await dialog().getByRole('button', { name: 'Edit the batch' }).click()
    await dialog().getByRole('checkbox', { name: /Rahul S\./ }).check()
    await dialog().getByRole('button', { name: 'Save', exact: true }).click()
    await dialog().getByText('Saved.').waitFor()
    const d = await db()
    need(d.batches.find((b) => b.id === 'b1').coTrainerIds[0] === 'm3', 'the second trainer was not saved')
    await dialog().getByRole('button', { name: 'Book classes' }).click()
    await dialog().getByRole('button', { name: 'Book the classes' }).click()
    await dialog().getByText(/^Booked/).waitFor()
    const booked = (await db()).sessions.filter((s) => s.batchId === 'b1' && !d.sessions.some((x) => x.id === s.id))
    need(booked.length && booked.every((s) => s.trainerId === 'm6'), 'the classes are not with the main trainer')
    need(booked.some((s) => s.coTrainerIds?.includes('m3')), 'the second trainer is not on any class')
  },
  async 'batch: one for a competition, students, two trainers and its trainings'({ page, open, dialog, db }) {
    await open('/batches', 'New batch')
    await dialog().getByLabel('Batch name').fill('Cup crew')
    await dialog().getByLabel('Course or competition').selectOption({ label: 'FTC UAE Regional, 2026-27' })
    await dialog().getByLabel('Sun').check(); await dialog().getByLabel('Start').fill('08:00')
    await dialog().getByRole('radio', { name: /Rahul S\./ }).check(); await dialog().getByRole('checkbox', { name: /Sara M\./ }).check()
    await dialog().getByRole('button', { name: /Next/ }).click()
    await dialog().getByRole('checkbox', { name: /Omar H\./ }).check()
    await dialog().getByRole('button', { name: 'Add to the batch' }).click(); await dialog().getByText('Added 1 student.').waitFor()
    await dialog().getByRole('button', { name: 'Book trainings' }).click()
    await dialog().getByLabel('For how long').selectOption({ label: '2 weeks' })
    await dialog().getByRole('button', { name: 'Book the trainings' }).click(); await dialog().getByText(/^Booked/).waitFor()
    const d = await db(), b = d.batches.find((x) => x.name === 'Cup crew'), omar = d.students.find((s) => s.name === 'Omar H.')
    need(b.competitionId === 'cp1' && !b.courseId && b.trainerId === 'm3' && b.coTrainerIds[0] === 'm6', 'batch not saved as asked')
    need(d.entries.some((e) => e.studentId === omar.id && e.competitionId === 'cp1' && e.batchId === b.id), 'the student is not in the competition')
    const mine = d.practices.filter((p) => p.batchId === b.id)
    need(mine.length === 2 && mine.every((p) => p.trainerIds.includes('m3')) && mine.some((p) => p.trainerIds.includes('m6')), `trainings: ${JSON.stringify(mine.map((p) => p.trainerIds))}`)
    // In the week of both trainers.
    const free = mine.find((p) => p.trainerIds.includes('m6'))
    for (const who of ['m3', 'm6']) {
      await page.goto(`${BASE}/sessions?practice=${free.id}`); await dialog().waitFor(); await page.keyboard.press('Escape'); await dialog().waitFor({ state: 'detached' })
      await page.locator('main select').first().selectOption(who)
      await page.locator('main').getByRole('button', { name: /FTC UAE Regional.*open the training/ }).first().waitFor()
    }
  },
  async 'competition training: attendance on the spot, and the total of each student'({ page, open, dialog, db }) {
    await open('/sessions', 'Competition training')
    await dialog().getByLabel('Competition').selectOption({ label: 'FTC UAE Regional' })
    await dialog().getByLabel('Students', { exact: true }).selectOption({ label: 'Batch FTC Saturday crew' })
    await dialog().getByLabel('Date').fill(day(-1)); await dialog().getByLabel('Start').fill('07:00')
    await dialog().getByRole('button', { name: /^Save/ }).click(); await dialog().getByText('Mark every student').waitFor()
    await dialog().getByRole('group', { name: 'Attendance of Layla N.' }).getByRole('button', { name: 'Absent' }).click()
    await dialog().getByRole('button', { name: 'Mark the rest present' }).click()
    await dialog().getByRole('button', { name: 'Save attendance' }).click(); await dialog().waitFor({ state: 'detached' })
    const p = (await db()).practices.find((x) => x.start === '07:00')
    need(p?.status === 'Done' && p.attendance.st1 === 'Present' && p.attendance.st2 === 'Absent' && p.date === day(-1), `saved as ${JSON.stringify(p)}`)
    await page.goto(`${BASE}/competitions/cp1`)
    const part = page.getByRole('region', { name: 'Training and attendance' })
    await part.getByText('3 of 3, 100%').waitFor(); await part.getByText('1 of 3, 33%').waitFor()
    await part.getByRole('button', { name: /07:00.*open the training/ }).click()
    await dialog().getByRole('button', { name: 'Edit attendance' }).click()
    await dialog().getByRole('group', { name: 'Attendance of Layla N.' }).getByRole('button', { name: 'Late' }).click()
    await dialog().getByRole('button', { name: 'Save attendance' }).click(); await dialog().getByText('2 of 2 came').waitFor()
    need((await db()).practices.find((x) => x.id === p.id).attendance.st2 === 'Late', 'the correction was not saved')
  },
  async 'report: one course only, kept after a reload'({ page }) {
    await page.goto(`${BASE}/students/st2`)
    await page.locator('main').getByRole('link', { name: /^Report/ }).nth(1).waitFor()
    await page.goto(`${BASE}/students/st2/report`)
    const report = page.locator('article.report')
    need(/Python for Robots/.test(await report.innerText()) && /Robotics Level 1/.test(await report.innerText()), 'the whole report misses a course')
    need(!/0\/5/.test(await report.innerText()), 'a skill of one course shows as 0 in the whole report')
    await page.getByLabel('Report for').selectOption({ label: 'Robotics Level 1' })
    await page.waitForURL(/course=e7/); await report.getByText('Python').first().waitFor({ state: 'detached' })
    const text = await report.innerText()
    need(!/Python/.test(text) && /2\/12/.test(text) && /Motors and gears/.test(text), 'the course report is not about that course alone')
    await page.reload(); await report.waitFor(); need(!/Python/.test(await report.innerText()), 'the choice is lost after a reload')
  },
  async 'find batches and year-long under Programs, also from an old link'({ page }) {
    await page.goto(`${BASE}/sessions?batch=b1`)
    await page.waitForURL(/\/batches\?batch=b1$/); await page.locator('dialog[open]').getByText('Python afternoon').first().waitFor()
    await page.goto(`${BASE}/batches`)
    const menu = page.getByRole('navigation', { name: 'Pages' }).first()
    for (const name of ['Year-long', 'Batches']) await menu.getByRole('link', { name }).waitFor()
    need(!await menu.getByRole('link', { name: 'Issues' }).count(), 'Issues is still in the menu')
    await page.goto(`${BASE}/projects`); await page.locator('main').getByRole('link', { name: 'All tasks' }).click()
    await page.getByRole('heading', { name: 'All tasks', level: 1 }).waitFor()
  },
  async 'create a task'({ open, dialog, db }) {
    await open('/issues', 'Create task')
    await dialog().getByLabel('Summary').fill('Test task')
    await dialog().getByRole('button', { name: 'Create', exact: true }).click()
    await dialog().waitFor({ state: 'detached' })
    need((await db()).tasks.some((t) => t.title === 'Test task'), 'task not saved')
  },
  async 'change status, priority and assignee in the list and in the timeline'({ page, db }) {
    const task = async () => (await db()).tasks.find((t) => t.projectId === 'p1' && t.number === 2)
    const old = await task(), who = old.assigneeId === 'm3' ? 'm2' : 'm3'
    await page.goto(`${BASE}/projects/p1?view=list`)
    await page.getByLabel('Status of GRN-2').selectOption('Review')
    await page.getByLabel('Priority of GRN-2').selectOption('Low')
    await page.getByLabel('Assignee of GRN-2').selectOption(who)
    let now = await task()
    need(now.status === 'Review' && now.priority === 'Low' && now.assigneeId === who, 'the list did not save it')
    need(!page.url().includes('issue='), 'choosing a value also opened the task')
    await page.goto(`${BASE}/timeline`)
    await page.getByRole('button', { name: 'Expand all' }).click()
    need(await page.getByLabel('Status of GRN-2').inputValue() === 'Review', 'the timeline shows something else')
    await page.getByLabel('Status of GRN-2').selectOption('Done')
    await page.getByLabel('Priority of GRN-2').selectOption('Urgent')
    await page.getByLabel('Assignee of GRN-2').selectOption('')
    now = await task()
    need(now.status === 'Done' && now.priority === 'Urgent' && !now.assigneeId, 'the timeline did not save it')
    // A colour for a task's bar and for a project's.
    await page.getByRole('button', { name: /^Bar colour of GRN-2/ }).click()
    await page.getByRole('button', { name: 'Pink' }).click()
    await page.getByRole('button', { name: /^Bar colour of GRN Green/ }).click()
    await page.getByRole('button', { name: 'Teal' }).click()
    need((await task()).color === 'pink' && (await db()).projects.find((p) => p.id === 'p1').color === 'teal', 'the colour is not saved')
    // Folding an epic hides what is inside it.
    await page.goto(`${BASE}/projects/p1?view=list`)
    await page.getByRole('button', { name: 'Show what is inside GRN-1' }).click()
    need(!await page.getByLabel('Status of GRN-2').count(), 'the epic did not fold')
    // Someone who may not change a task sees the values without menus.
    await page.evaluate(() => sessionStorage.setItem('wh-preview', 'm5')); await page.goto(`${BASE}/issues`); await page.waitForTimeout(700)
    const menus = await page.getByLabel(/^Status of/).count(); await page.evaluate(() => sessionStorage.removeItem('wh-preview'))
    need(menus < (await db()).tasks.length, 'everyone can change every task')
  },
  async 'start a project'({ page, open, dialog, db }) {
    await open('/projects', 'New project')
    await dialog().getByLabel('Project name').fill('Test project')
    await dialog().getByRole('button', { name: 'Create project' }).click()
    await page.waitForTimeout(500)
    need((await db()).projects.some((p) => p.name === 'Test project'), 'project not saved')
  },
  async 'add a competition'({ page, open, dialog, db }) {
    await open('/competitions', 'Add competition')
    await dialog().locator('input').first().fill('Test cup')
    await dialog().getByLabel('Register by').fill(day(30))
    await dialog().getByRole('button', { name: 'Add competition' }).click()
    await page.waitForTimeout(500)
    need((await db()).competitions.some((c) => c.name === 'Test cup'), 'competition not saved')
  },
  async 'start meeting minutes'({ page, open, dialog, db }) {
    const before = (await db()).meetings.length
    await open('/meetings', 'New meeting')
    await dialog().getByRole('button', { name: 'Start minutes' }).click()
    await page.waitForTimeout(500)
    need((await db()).meetings.length === before + 1, 'meeting not saved')
  },
  async 'move a lead on'({ page, db }) {
    const count = async () => (await db()).leads.filter((l) => l.status === 'Contacted').length
    await page.goto(`${BASE}/sales`)
    const before = await count()
    await page.locator('main').getByRole('button', { name: 'Contacted' }).first().click()
    await page.waitForTimeout(500)
    need(await count() === before + 1, 'lead did not move')
  },
  async 'performance: points come back when a missing report is sent'({ page, dialog, db }) {
    // As the trainer: Rahul becomes the person of this browser.
    await page.evaluate(() => { const k = 'uwr-workhub-v7', d = JSON.parse(localStorage.getItem(k)); d.members.sort((a, b) => Number(b.id === 'm3') - Number(a.id === 'm3')); d.schoolGroups = []; const s = d.sessions.find((x) => x.id === 'ss4'); Object.assign(s, { status: 'Scheduled', attendance: '', feedback: '', topics: '', ratings: {}, reportedAt: '' }); localStorage.setItem(k, JSON.stringify(d)) })
    await page.goto(`${BASE}/performance`)
    await page.getByRole('heading', { name: 'My performance' }).waitFor()
    need(!await page.getByRole('button', { name: 'Weekly check' }).count() && !await page.getByText('Score of the month').count(), 'a trainer sees what is for managers')
    const month = (await db()).sessions.find((x) => x.id === 'ss4').date.slice(0, 7)
    if (month !== await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` })) await page.getByRole('button', { name: 'Previous month' }).click()
    await page.getByText('1 class report missing').waitFor()
    await page.getByRole('link', { name: /^Send:/ }).first().click()
    await dialog().waitFor()
    if (!await dialog().locator('textarea').count()) await dialog().getByRole('button', { name: /Log feedback/ }).click()
    for (const t of await dialog().locator('textarea').all()) if (!await t.inputValue()) await t.fill('Good work')
    await dialog().getByRole('button', { name: /Save and complete/ }).click(); await page.waitForTimeout(400)
    need((await db()).sessions.find((x) => x.id === 'ss4').reportedAt, 'the time of the report is not kept')
    await page.goto(`${BASE}/performance`); await page.getByText('Points lost').waitFor().catch(() => null)
    if (month !== await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` })) await page.getByRole('button', { name: 'Previous month' }).click()
    await page.getByText(/class reports? after the day of the class/).waitFor()
    need(!await page.getByText('class report missing').count(), 'still counted as missing')
  },
  async 'performance: write the weekly check, a low one needs a reason'({ page, db }) {
    await page.goto(`${BASE}/performance?view=check`)
    await page.getByRole('button', { name: 'Last week' }).click()
    await page.getByRole('button', { name: 'Do it myself' }).click()
    const row = page.locator('li').filter({ hasText: 'Sara M.' }).last(), save = row.getByRole('button', { name: 'Save', exact: true })
    await row.getByRole('button', { name: '2 of 5 for Sara M.' }).click()
    need(await save.isDisabled(), 'a low check goes in without a reason')
    await row.getByLabel('One thing to work on').fill('Send reports the same day'); await save.click()
    await page.getByText('Saved, 2 of 5').waitFor()
    const d = await db(), c = d.checks.find((x) => x.memberId === 'm6' && x.work === 2)
    need(c?.byId === 'm1' && d.notifications.some((n) => n.memberId === 'm6' && n.link.endsWith(c.id)), 'not saved, or the trainer was not told')
    await page.getByText('Every weekly check of this week is in.').waitFor()
  },
  async 'performance: the 6th class asks the parent, the parent rates, the managers hear about a low one'({ page, db }) {
    await page.evaluate(() => { const k = 'uwr-workhub-v7', d = JSON.parse(localStorage.getItem(k)); d.students.find((s) => s.id === 'st1').guardianEmail = 'parent@example.com'; localStorage.setItem(k, JSON.stringify(d)) })
    await page.goto(`${BASE}/sessions?open=ss5`)
    const box = page.locator('dialog[open]'); await box.waitFor()
    if (!await box.locator('textarea').count()) await box.getByRole('button', { name: /Log feedback/ }).click()
    for (const t of await box.locator('textarea').all()) if (!await t.inputValue()) await t.fill('Good work')
    await box.getByRole('button', { name: /Save and complete/ }).click(); await page.waitForTimeout(400)
    const r = (await db()).ratings.find((x) => x.key === 'six:e1')
    need(r?.kind === 'Class 6' && !r.problem && r.trainerIds[0] === 'm3', 'the 6th class did not ask for a rating')
    await page.goto(`${BASE}/rate/${r.token}`)
    await page.getByRole('heading', { name: 'How is Robotics Level 1 for Adam?' }).waitFor()
    await page.getByRole('button', { name: 'Send' }).click(); need(!(await db()).ratings.find((x) => x.id === r.id).answeredAt, 'sent without stars')
    for (const [name, n] of [['enjoy', 2], ['teach', 4], ['ready', 5]]) await page.locator(`input[name=${name}][value="${n}"]`).check({ force: true })
    await page.getByLabel(/Anything we should know/).fill('Too fast for him'); await page.getByRole('button', { name: 'Send' }).click()
    await page.getByRole('heading', { name: 'Thank you' }).waitFor()
    const d = await db(), told = d.notifications.filter((n) => n.title === 'Low rating: Adam R.').map((n) => n.memberId).sort()
    need(String(told) === 'm1,m2', `the alert went to ${told}`)
    await page.goto(`${BASE}/performance?view=ratings&show=${r.id}`); await page.getByText('“Too fast for him”').waitFor()
    await page.goto(`${BASE}/rate/${r.token}`); await page.getByText('This was already rated').waitFor()
    await page.goto(`${BASE}/rate/${'9'.repeat(36)}`); await page.getByText('not valid any more').waitFor()
  },
  async 'performance: a finished course gives a certificate after the rating'({ page }) {
    await page.goto(`${BASE}/rate/${'6'.repeat(36)}`)
    need(!await page.getByText('Certificate of completion').count(), 'the certificate is open before the rating')
    for (const name of ['enjoy', 'teach', 'ready']) await page.locator(`input[name=${name}][value="5"]`).check({ force: true })
    await page.getByRole('button', { name: 'Send' }).click()
    await page.getByText('Certificate of completion').waitFor()
  },
  async 'approve a request'({ page, db }) {
    await page.goto(`${BASE}/requests`)
    await page.locator('main').getByRole('button', { name: /^Approve Export all tasks/ }).click()
    await page.waitForTimeout(400)
    const yes = page.locator('dialog[open]').getByRole('button', { name: /Approve/ })
    if (await yes.count()) await yes.first().click()
    await page.waitForTimeout(400)
    need((await db()).requests.some((r) => /Export all tasks/.test(r.title) && r.status === 'Approved'), 'request not approved')
  },
}

const PAGES = ['/', '/daily', '/performance', '/issues', '/projects', '/timeline', '/meetings', '/calendar', '/sessions', '/batches', '/students', '/year-long', '/availability', '/class-overview', '/workshops', '/competitions', '/schools', '/courses', '/content', '/sales', '/marketing', '/team', '/access', '/requests', '/automations', '/integrations']

async function fresh() {
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 } }), page = await ctx.newPage(), errors = []
  page.setDefaultTimeout(6000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(BASE); await page.waitForSelector('main h1')
  const dialog = () => page.locator('dialog[open]')
  const db = async () => { await page.waitForTimeout(150); return page.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.startsWith('uwr-workhub-'))))) }
  const open = async (path, button) => { await page.goto(BASE + path); await page.locator('main').getByRole('button', { name: button }).first().click(); await dialog().waitFor() }
  return { ctx, page, errors, dialog, db, open }
}

const results = await Promise.all(Object.entries(flows).filter(([n]) => n.includes(process.env.ONLY || '')).map(async ([name, run]) => {
  const t = await fresh()
  try { await run(t); if (t.errors.length) throw new Error(t.errors[0]); return [name, ''] } catch (e) { return [name, e.message.split('\n').slice(0, 3).join(' ')] } finally { await t.ctx.close() }
}))

// Preview each person from the Team page, then walk through the pages with the menu's own links (a reload would end the preview).
const probe = await fresh(), people = process.env.ONLY ? [] : (await probe.db()).members
await probe.ctx.close()
results.push(...await Promise.all(people.map(async (m) => {
  const t = await fresh(), name = `every page as ${m.name}`
  try {
    await t.page.goto(`${BASE}/team`)
    const see = t.page.locator(`[title="See WorkHub as ${m.name}"]`)
    if (await see.count()) { await see.first().click(); await t.page.getByText(`Previewing as ${m.name}`).waitFor() }
    for (const path of PAGES) {
      await t.page.evaluate((p) => { window.history.pushState({}, '', p); window.dispatchEvent(new PopStateEvent('popstate', { state: {} })) }, path)
      await t.page.waitForTimeout(120)
      need((await t.page.locator('main').innerText()).trim().length > 20, `${path} is empty`)
      need(!t.errors.length, `${path}: ${t.errors[0]}`)
    }
    return [name, '']
  } catch (e) { return [name, e.message.split('\n')[0]] } finally { await t.ctx.close() }
})))

await browser.close()
await server.close()
results.forEach(([name, problem]) => console.log(problem ? `FAILED  ${name}: ${problem}` : `ok      ${name}`))
process.exit(results.some(([, p]) => p) ? 1 : 0)
