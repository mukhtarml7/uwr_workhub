import { weekTitle } from './todos'
import { PRESETS } from './automations'
// Sample data so the app is usable on first open. Names are placeholders.
const day = (offset) => {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function seedData() {
  const members = [
    { id: 'm1', name: 'Mukhtar', role: 'Head of Technical & Operations', team: 'Operations', email: '', access: 'admin', isOwner: true },
    { id: 'm2', name: 'Ayesha K.', role: 'Operations Coordinator', team: 'Operations', email: '', access: 'ops' },
    { id: 'm3', name: 'Rahul S.', role: 'Robotics Trainer', team: 'Technical', email: '', access: 'trainer', managerId: 'm2' },
    { id: 'm6', alsoTeams: ['Marketing', 'Competitions'], name: 'Sara M.', role: 'Coding Trainer', team: 'Technical', email: '', access: 'trainer', managerId: 'm2' },
    { id: 'm4', name: 'Fatima Z.', role: 'Head of Content', team: 'Technical', email: '', contentLead: true },
    { id: 'm5', name: 'Omar H.', role: 'Hardware Engineer', team: 'Technical', email: '' },
    { id: 'm7', name: 'Noor A.', role: 'Sales Executive', team: 'Sales', email: '' },
    { id: 'm8', name: 'Hana B.', role: 'Marketing Executive', team: 'Marketing', email: '' },
  ]
  const projects = [
    { id: 'p1', key: 'GRN', seq: 7, name: 'Greenfield School STEM Lab setup', client: 'Greenfield School', team: 'Technical', status: 'Active', ownerId: 'm5', start: day(-20), due: day(25), description: 'Install 20 robotics kits and train 4 teachers.' },
    { id: 'p2', key: 'CAMP', seq: 6, name: 'Winter Robotics Camp 2026', client: 'Internal', team: 'Operations', status: 'Planning', ownerId: 'm2', start: day(-5), due: day(18), description: 'Two-week holiday camp for grades 4 to 8.' },
    { id: 'p3', key: 'INV', seq: 2, name: 'Kit inventory system', client: 'Internal', team: 'Operations', status: 'Active', ownerId: 'm1', start: day(-30), due: day(10), description: 'Track kits, spares and school allocations.' },
  ]
  const T = (id, number, projectId, title, type, status, priority, assigneeId, start, due, extra = {}) =>
    ({ id, number, projectId, title, type, status, priority, assigneeId, reporterId: 'm1', start: day(start), due: day(due), description: '', estimate: '', labels: [], parentId: '', ...extra })
  const tasks = [
    T('t9', 1, 'p1', 'Lab installation', 'Epic', 'In progress', 'High', 'm5', -20, 25, { description: 'Everything needed to hand over a working STEM lab.' }),
    T('t1', 2, 'p1', 'Finalize lab floor plan', 'Task', 'Done', 'High', 'm5', -18, -6, { parentId: 't9', labels: ['design'] }),
    T('t2', 3, 'p1', 'Ship 20 kits to school', 'Task', 'In progress', 'Urgent', 'm2', -3, 2, { parentId: 't9', labels: ['logistics'], estimate: 6 }),
    T('t3', 4, 'p1', 'Teacher training plan', 'Story', 'To do', 'Medium', 'm3', 3, 9, { description: 'Four teachers, two sessions each. Cover kit setup, safety and the first three lessons.', estimate: 8 }),
    T('t4', 1, 'p2', 'Book venue and transport', 'Task', 'In progress', 'High', 'm2', -2, 4, { labels: ['logistics'] }),
    T('t5', 2, 'p2', 'Camp curriculum outline', 'Story', 'Review', 'High', 'm4', -6, 1, { estimate: 12 }),
    T('t6', 3, 'p2', 'Registration form and payments', 'Task', 'To do', 'Medium', 'm1', 2, 6),
    T('t10', 4, 'p2', 'Payment page shows wrong fee for siblings', 'Bug', 'To do', 'High', 'm1', 0, 3, { labels: ['website'] }),
    T('s1', 5, 'p1', 'Pack and label kits', 'Subtask', 'Done', 'Urgent', 'm2', -3, -1, { parentId: 't2' }),
    T('s2', 6, 'p1', 'Book courier', 'Subtask', 'Done', 'Urgent', 'm2', -1, 0, { parentId: 't2' }),
    T('s3', 7, 'p1', 'Confirm delivery with school office', 'Subtask', 'To do', 'High', 'm2', 1, 2, { parentId: 't2' }),
    T('s4', 5, 'p2', 'Shortlist 3 venues', 'Subtask', 'Done', 'High', 'm2', -2, 0, { parentId: 't4' }),
    T('s5', 6, 'p2', 'Book bus for 40 students', 'Subtask', 'To do', 'High', 'm2', 1, 4, { parentId: 't4' }),
    T('t7', 1, 'p3', 'Count spares in warehouse', 'Task', 'To do', 'Low', 'm5', -4, -1),
    T('t8', 2, 'p3', 'Design inventory sheet', 'Task', 'Done', 'Medium', 'm1', -10, -3),
  ]
  const comments = [
    { id: 'cm1', taskId: 't2', authorId: 'm2', body: 'Courier booked for Monday morning. 12 kits packed so far.', createdAt: new Date(Date.now() - 3 * 3600e3).toISOString() },
    { id: 'cm2', taskId: 't2', authorId: 'm5', body: 'Spare batteries are in the blue crates, please add 2 per kit.', createdAt: new Date(Date.now() - 2 * 3600e3).toISOString() },
  ]
  const activity = []
  const trainings = [
    { id: 'tr1', title: 'Arduino basics, Grade 6', location: 'Greenfield School', mode: 'On-site', trainerId: 'm3', date: day(1), time: '10:00', durationHrs: 2, participants: 28, status: 'Confirmed', notes: '' },
    { id: 'tr2', title: 'Teacher onboarding: LEGO Spike', location: 'Online (Google Meet)', mode: 'Online', trainerId: 'm3', date: day(3), time: '15:00', durationHrs: 1.5, participants: 6, status: 'Scheduled', notes: '' },
    { id: 'tr3', title: 'Drone workshop', location: 'HQ Lab', mode: 'On-site', trainerId: 'm5', date: day(-4), time: '11:00', durationHrs: 3, participants: 18, status: 'Delivered', notes: 'Great feedback, repeat in Feb.' },
    { id: 'tr4', title: 'Python for robotics, Grade 9', location: 'City Academy', mode: 'Hybrid', trainerId: 'm3', date: day(8), time: '09:30', durationHrs: 2, participants: 30, status: 'Scheduled', notes: '' },
  ]
  const content = [
    { id: 'c1', title: 'Grade 4 Robotics Curriculum v2', type: 'Curriculum', stage: 'Review', ownerId: 'm4', reviewerId: 'm1', due: day(5), link: '' },
    { id: 'c2', title: 'Line follower robot lesson', type: 'Lesson plan', stage: 'Draft', ownerId: 'm4', reviewerId: 'm3', due: day(7), link: '' },
    { id: 'c3', title: 'Intro to sensors (video)', type: 'Video', stage: 'Idea', ownerId: 'm3', reviewerId: 'm4', due: day(15), link: '' },
    { id: 'c4', title: 'Starter kit assembly guide', type: 'Kit guide', stage: 'Published', ownerId: 'm5', reviewerId: 'm1', due: day(-10), link: '' },
    { id: 'c5', title: 'Term 1 assessment', type: 'Assessment', stage: 'Approved', ownerId: 'm4', reviewerId: 'm1', due: day(3), link: '' },
  ]
  const attachments = [
    { id: 'a1', taskId: 't2', kind: 'link', name: 'Lesson plan (Google Doc)', url: 'https://docs.google.com/document/d/example', size: 0, authorId: members[0].id, createdAt: new Date().toISOString() },
  ]
  const monday = (() => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })()
  const slot = (id, memberId, dayNo, start, end) => ({ id, memberId, weekStart: monday, day: dayNo, start, end, note: '' })
  const availability = [
    slot('v1', 'm3', 0, '09:00', '13:00'), slot('v2', 'm3', 1, '14:00', '18:00'), slot('v3', 'm3', 3, '09:00', '17:00'), slot('v4', 'm3', 5, '10:00', '14:00'),
    slot('v5', 'm6', 0, '10:00', '12:00'), slot('v6', 'm6', 2, '09:00', '15:00'), slot('v7', 'm6', 3, '13:00', '19:00'),
  ]
  // Comes from UWR Leave on the live site. Sara's is on a class of the batch.
  const leave = [
    { id: 'lv1', memberId: 'm6', start: day(9), end: day(13), from: '00:00', to: '24:00' },
    { id: 'lv2', memberId: 'm3', start: day(24), end: day(24), from: '15:00', to: '24:00' },
  ]
  const courses = [
    { id: 'c1', name: 'Robotics Level 1', level: 'Beginner', sessionsPlanned: 12, skills: ['Building', 'Coding', 'Problem solving', 'Teamwork'], description: 'Children build their first robots with motors and sensors and program them with blocks. No experience needed.',
      programId: 'pg3', audience: 'Ages 8 to 11, no experience needed', duration: '12 weeks, one 90 minute class a week', format: 'Weekend class at our centre, groups of up to 8', price: 'AED 1,450, kit use included',
      outcomes: 'How motors, gears and sensors work\nBlock coding: loops, conditions and events\nPlanning a build and testing it\nWorking in a team of two', builds: 'A line-following robot\nA robot that avoids obstacles\nA final project they present to parents',
      pitch: 'Small groups, every child gets hands-on time\nA progress report after every class, shared with parents\nLeads into Python for Robots and FTC teams', faq: 'Q: Does my child need a laptop?\nNo, we provide kits and computers in class.\nQ: What if we miss a class?\nThe trainer shares the lesson and homework, and they can join a make-up slot.',
      brochureUrl: '', sampleUrl: '', published: true },
    { id: 'c2', name: 'Python for Robots', level: 'Level 2', sessionsPlanned: 10, skills: ['Coding', 'Logic', 'Debugging', 'Creativity'], description: 'Text coding on microcontrollers for children who finished Level 1 or already code in blocks.',
      programId: 'pg3', audience: 'Ages 11 to 14, block coding experience', duration: '10 weeks, one 2 hour class a week', format: 'Weekend class, groups of up to 8', price: 'AED 1,650',
      outcomes: 'Python basics: variables, loops, functions\nReading sensors and driving motors from code\nDebugging step by step', builds: 'A robot that maps a room\nA game controller project', pitch: 'The bridge from blocks to real code\nGood preparation for competition teams', faq: '', brochureUrl: '', sampleUrl: '', published: true },
    { id: 'c3', name: 'FTC team coaching', level: 'Competition', sessionsPlanned: 30, skills: ['Engineering', 'Coding', 'Teamwork', 'Presenting'], description: 'Season-long coaching for a school or club FIRST Tech Challenge team.',
      programId: 'pg1', audience: 'Grades 7 to 12, teams of 5 to 10', duration: 'One season, September to February', format: 'At the school or our centre, twice a week', price: 'From AED 18,000 per team per season', outcomes: '', builds: '', pitch: '', faq: '', brochureUrl: '', sampleUrl: '', published: false },
  ]
  const students = [
    { id: 'st1', name: 'Adam R.', school: 'Greenfield School', grade: 'Grade 5', className: '', guardianName: 'Rana R.', guardianPhone: '+971 50 000 0001', guardianEmail: '', status: 'Active', notes: 'Loves building; shy in groups.' },
    { id: 'st2', name: 'Layla N.', school: 'Al Noor Academy', grade: 'Grade 7', className: '', guardianName: 'Nadia N.', guardianPhone: '', guardianEmail: '', status: 'Active', notes: '' },
    { id: 'st3', name: 'Yusuf T.', school: 'Home', grade: 'Age 10', className: '', guardianName: '', guardianPhone: '', guardianEmail: '', status: 'Active', notes: '' },
    ...['Sara M.', 'Omar H.', 'Zayn K.'].map((name, i) => ({ id: `st${4 + i}`, name, school: 'City Academy', grade: 'Grade 8', className: '', guardianName: '', guardianPhone: '', guardianEmail: '', status: 'Active', notes: '' })),
  ]
  const enrolments = [
    { id: 'e1', studentId: 'st1', courseId: 'c1', trainerId: 'm3', sessionsPlanned: 12, startDate: day(-35), status: 'Active' },
    { id: 'e2', studentId: 'st2', courseId: 'c2', trainerId: 'm6', sessionsPlanned: 10, startDate: day(-21), status: 'Active' },
    { id: 'e3', studentId: 'st3', courseId: 'c1', trainerId: 'm3', sessionsPlanned: 12, startDate: day(-7), status: 'Active' },
    { id: 'e7', studentId: 'st2', courseId: 'c1', trainerId: 'm3', sessionsPlanned: 12, startDate: day(-12), status: 'Active' },
    ...['4', '5', '6'].map((n) => ({ id: `e${n}`, studentId: `st${n}`, courseId: 'c2', trainerId: 'm6', sessionsPlanned: 10, startDate: day(-2), status: 'Active', classMinutes: 90, courseHours: 15, batchId: 'b1' })),
  ]
  const fb = ['Built the gear train quickly and explained it well.', 'Needed help with loops, got there by the end.', 'Great teamwork, helped a classmate debug.', 'Very focused today; sensor project done.', 'Struggled with the ultrasonic sensor, will revisit.']
  const sess = (id, e, st, tr, d, start, end, extra = {}) => ({ id, enrolmentId: e, studentId: st, trainerId: tr, date: day(d), start, end, location: 'UWR Centre', status: d < 0 ? 'Completed' : 'Scheduled', attendance: d < 0 ? 'Present' : '', topics: '', ratings: {}, feedback: '', homework: '', ...extra })
  const sessions = [
    ...[-35, -28, -21, -14, -7].map((d, i) => sess(`ss${i}`, 'e1', 'st1', 'm3', d, '16:00', '17:00', { topics: ['Intro and first build', 'Motors and gears', 'Loops', 'Touch sensor', 'Ultrasonic sensor'][i], feedback: fb[i], ...(i === 4 && { reportedAt: `${day(-6)}T08:00:00.000Z` }), ratings: { Building: 3 + (i > 1), Coding: 2 + Math.min(i, 2), 'Problem solving': 3 + (i > 2), Teamwork: 3 + (i % 2) } })),
    sess('ss5', 'e1', 'st1', 'm3', 0, '16:00', '17:00', { bookingAlert: 'Trainer: email and WhatsApp. Parent: email and WhatsApp' }),
    sess('ss6', 'e1', 'st1', 'm3', 7, '16:00', '17:00', { bookingAlert: 'Trainer: email and WhatsApp. Parent: email and WhatsApp' }),
    ...[-21, -14].map((d, i) => sess(`ss${7 + i}`, 'e2', 'st2', 'm6', d, '10:00', '11:30', { topics: ['Variables', 'If statements'][i], feedback: ['Quick learner.', 'Finished the extension task.'][i], ratings: { Coding: 4, Logic: 3 + i, Debugging: 3, Creativity: 4 } })),
    sess('ss9', 'e2', 'st2', 'm6', -7, '10:00', '11:30', { status: 'Missed', attendance: 'Absent', feedback: 'Sick.' }),
    sess('ss10', 'e2', 'st2', 'm6', -1, '10:00', '11:30', { status: 'Scheduled', attendance: '' }),
    ...[-11, -4].map((d, i) => sess(`ss${20 + i}`, 'e7', 'st2', 'm3', d, '12:00', '13:00', { topics: ['First build with SPIKE', 'Motors and gears'][i], feedback: ['Built the first model alone.', 'Explained gear ratios to the class.'][i], ratings: { Building: 4 + i, Coding: 3, 'Problem solving': 4, Teamwork: 5 } })),
    sess('ss11', 'e3', 'st3', 'm3', 2, '17:30', '18:30'),
    ...[3, 10, 17].flatMap((d, i) => ['4', '5', '6'].map((n) => sess(`sb${i}${n}`, `e${n}`, `st${n}`, 'm6', d, '15:00', '16:30', { batchId: 'b1' }))),
  ]
  const batches = [{ id: 'b1', name: 'Python afternoon', courseId: 'c2', trainerId: 'm6', days: [(new Date(`${day(3)}T00:00:00`).getDay() + 6) % 7], start: '15:00', end: '16:30', location: 'UWR Centre', status: 'Active', note: '' },
    { id: 'b2', name: 'FTC Saturday crew', courseId: '', competitionId: 'cp1', trainerId: 'm3', coTrainerIds: ['m6'], days: [(new Date(`${day(5)}T00:00:00`).getDay() + 6) % 7], start: '10:00', end: '12:00', location: 'UWR Centre', status: 'Active', note: '' }]
  // Daily plans and reports for the last two weeks (trainers and a coordinator).
  const PLAN = ['Prepare lesson kit', 'Run session', 'Log session feedback', 'Charge and test robots', 'Update lesson slides', 'Call a parent', 'Plan next week', 'Tidy lab', 'Review student projects']
  const dailyReports = [], todoLists = []
  const L = (id, level, text, extra = {}) => ({ id, text, level, doneAt: '', due: '', repeat: '', mark: false, ...extra })
  ;[['m3', 0.85], ['m6', 0.6], ['m2', 0.75]].forEach(([memberId, rate], k) => {
    const items = []
    for (let d = -13; d <= 0; d++) {
      const date = day(d), dow = new Date(date + 'T00:00:00').getDay()
      if (dow === 6 || (dow === 0 && d !== 0)) continue
      if ((d + k * 3) % 7 === 3 && d !== 0) continue // a missed day now and then
      const n = 3 + ((d * 7 + k) & 3)
      Array.from({ length: n }, (_, i) => PLAN[(i + k + Math.abs(d)) % PLAN.length]).forEach((title, i) => {
        // Finished that day, or carried over and finished the next one.
        const done = d === 0 ? i < 1 : ((i * 37 + Math.abs(d) * 11 + k * 5) % 100) / 100 < rate
        items.push(L(`td-${memberId}${d}${i}`, 1, title, { due: d === 0 ? date : '', doneAt: done ? `${date}T12:00:00.000Z` : d === 0 ? '' : `${day(d + 1)}T06:00:00.000Z` }))
      })
      const sent = d !== 0
      dailyReports.push({ id: `dr-${memberId}-${d}`, memberId, date, items: [], summary: sent ? 'Sessions done, feedback logged.' : '', blockers: sent && (d + k) % 5 === 0 ? 'Two robots have weak batteries.' : '', hours: sent ? 7 + (k % 2) : '', submittedAt: sent ? `${date}T17:${10 + k}:00.000Z` : '', managerNote: '', reviewerId: '', reviewedAt: '', createdAt: `${date}T05:00:00.000Z` })
    }
    todoLists.push({ id: `tl-${memberId}`, memberId, title: weekTitle(day(0)), createdAt: `${day(0)}T04:00:00.000Z`, lines: [L(`h-${memberId}`, 0, 'Classes'), ...items] })
  })
  todoLists.push(
    { id: 'tl1', memberId: 'm1', title: weekTitle(day(-7)), createdAt: `${day(-7)}T06:00:00.000Z`, lines: [
      L('a1', 0, 'Operations'), L('a2', 1, 'Leadership meeting', { doneAt: `${day(-5)}T10:00:00.000Z` }), L('a3', 1, 'Renew the lab insurance'),
      L('a4', 0, 'FTC'), L('a5', 1, 'Order field parts', { doneAt: `${day(-4)}T10:00:00.000Z` }), L('a6', 1, 'Register all teams'),
    ] },
    { id: 'tl2', memberId: 'm1', title: weekTitle(day(0)), createdAt: `${day(0)}T03:00:00.000Z`, lines: [
      L('b1', 0, 'Operations'), L('b2', 1, 'Meeting with each team, with a calendar invite', { mark: true }), L('b3', 2, 'Sales, Marketing, Technical, Operations', { mark: true }),
      L('b4', 1, 'Approve the winter camp budget', { due: day(-1) }), L('b5', 1, 'Send the lab floor plan', { doneAt: `${day(0)}T03:30:00.000Z` }), L('b6', 1, 'Review the week', { due: day(3), repeat: 'week' }),
      L('b7', 0, 'FTC'), L('b8', 1, 'Lesson plan for this weekend', { due: day(0) }), L('b9', 1, 'Check the code'), L('b10', 2, 'Turret'), L('b11', 2, 'Shooter'), L('b12', 1, 'Invite three teams'),
    ] },
  )
  // Sales & Marketing sample data
  const programs = ['FTC / competition coaching', 'Earth Prize / Conrad training', 'Weekend robotics classes', 'Holiday camp', 'F1 in Schools / STEM Racing', 'Other']
    .map((name, i) => ({ id: `pg${i + 1}`, name, active: true, sort: i + 1 }))
  const month = day(0).slice(0, 8) + '01'
  const targets = [['pg1', true, 8, 0.35], ['pg2', false, 4, 0.3], ['pg3', true, 15, 0.3], ['pg4', true, 20, 0.4], ['pg5', false, 6, 0.3]]
    .map(([programId, focus, enrolmentTarget, conversionRate], i) => ({ id: `tg${i}`, month, programId, focus, enrolmentTarget, conversionRate }))
  const campaigns = [
    { id: 'cp1', name: 'Winter Camp 2026', programId: 'pg4', startDate: day(-25), endDate: day(7), channels: 'Instagram ads, school emails', budget: 3000, spent: 1850, notes: '', approved: true },
    { id: 'cp2', name: 'Weekend classes, Term 2', programId: 'pg3', startDate: day(-5), endDate: day(30), channels: 'Instagram, WhatsApp broadcast', budget: 1500, spent: 300, notes: '', approved: false },
  ]
  // Lead sheets and weekly ad spend, for the cost of a lead.
  const weekAgo = (back) => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) - back * 7); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
  const leadSheets = [
    ['lsh1', 'Winter camp, parents form', 'Meta Insta/FB', 'pg4', 'cp1', 'Winter Camp 2026', 'Parents form'],
    ['lsh2', 'FTC season enquiries', 'Google Ads', 'pg1', '', 'FTC leads', 'Google form'],
    ['lsh3', 'Winter camp website form', 'Websites', 'pg4', '', 'Website forms', 'Winter'],
  ].map(([id, label, channel, programId, campaignId, spreadsheetName, tab]) => ({ id, label, channel, programId, campaignId, ownerId: 'm7', kind: 'file', spreadsheetId: '', spreadsheetName, tab, gid: '', mapping: { name: 'full_name', phone: 'phone_number', date: 'created_time' }, since: day(-60), active: true, lastSyncedAt: new Date(Date.now() - 20 * 60e3).toISOString(), lastError: '', rowsRead: 4, createdAt: `${day(-30)}T08:00:00.000Z` }))
  const adSpend = [4, 3, 2, 1].flatMap((w) => [
    [`spd${w}a`, w, 'Meta Insta/FB', 'pg4', 'cp1', 'UWR | Winter Camp', 'Reel: robots in action', 210, 5], [`spd${w}b`, w, 'Meta Insta/FB', 'pg4', 'cp1', 'UWR | Winter Camp', 'Carousel: a day at camp', 130, 3],
    [`spd${w}c`, w, 'Google Ads', 'pg1', '', 'FTC season search', '', 180, 4],
  ]).map(([id, w, channel, programId, campaignId, adCampaign, adName, amount, results]) => ({ id, weekStart: weekAgo(w), channel, programId, campaignId, adCampaign, adName, amount, results, fileName: 'sample.csv', createdAt: `${day(-w * 7)}T08:00:00.000Z` }))
  const ORIGIN = { 0: ['Google Ads', 'lsh2', 'FTC season search', ''], 3: ['Meta Insta/FB', 'lsh1', 'UWR | Winter Camp', 'Reel: robots in action'], 5: ['Google Ads', 'lsh2', 'FTC season search', ''], 8: ['Meta Insta/FB', 'lsh1', 'UWR | Winter Camp', 'Carousel: a day at camp'], 10: ['Google Ads', 'lsh2', 'FTC season search', ''], 13: ['Meta Insta/FB', 'lsh1', 'UWR | Winter Camp', 'Reel: robots in action'], 2: ['Websites', 'lsh3', '', ''], 1: ['Meta WhatsApp', '', '', ''] }
  const PARENTS = ['Mrs. Ahmed', 'Mr. Khan', 'Mrs. Patel', 'Mr. Haddad', 'Mrs. Silva', 'Mr. Rahman', 'Mrs. Lee', 'Mr. Joseph', 'Mrs. Ali', 'Mr. Nair', 'Mrs. Costa', 'Mr. Saeed', 'Mrs. Fernandes', 'Mr. Omar', 'Mrs. Das', 'Mr. Yousef', 'Mrs. Kapoor', 'Mr. Hassan']
  const KIDS = ['Omar', 'Zara', 'Aryan', 'Lina', 'Leo', 'Sami', 'Mia', 'Adam', 'Noor', 'Dev', 'Eva', 'Ali', 'Rhea', 'Yusuf', 'Ira', 'Karim', 'Anya', 'Hadi']
  const FLOW = ['Paid', 'Lost', 'Trial booked', 'Contacted', 'New', 'Follow-up', 'Paid', 'Enrolled - unpaid', 'Trial done', 'Lost', 'Paid', 'New', 'Active', 'Contacted', 'Paid', 'Follow-up', 'Lost', 'Trial booked']
  const SRC = ['Instagram', 'WhatsApp', 'Website', 'School partner', 'Referral', 'Instagram', 'Event', 'Instagram', 'WhatsApp', 'Walk-in']
  const leads = PARENTS.map((parentName, i) => {
    const status = FLOW[i], ago = 2 + ((i * 5) % 26), closed = ['Paid', 'Lost', 'Active'].includes(status)
    return { id: `ld${i}`, enquiryDate: day(-ago), parentName, studentName: KIDS[i], grade: `Gr ${4 + (i % 6)}`, phone: '', programId: `pg${1 + (i % 5)}`, source: SRC[i % SRC.length],
      campaignId: i % 5 === 3 ? 'cp1' : '', ownerId: 'm7', status, trialDate: ['Trial booked', 'Trial done', 'Follow-up', 'Paid', 'Enrolled - unpaid'].includes(status) ? day(-ago + 4) : '',
      nextFollowUp: closed ? '' : day(status === 'New' ? 0 : (i % 3) - 1), closedDate: closed ? day(-Math.max(0, ago - 6)) : '', fee: ['Paid', 'Active', 'Enrolled - unpaid'].includes(status) ? [2500, 1800, 950, 1200][i % 4] : '',
      reasonLost: status === 'Lost' ? ['Price', 'Timing', 'No reply'][i % 3] : '', notes: '', firstContactAt: status === 'New' ? '' : `${day(-ago + (i % 4 === 0 ? 3 : 0))}T09:00:00.000Z`, unpaidSince: status === 'Enrolled - unpaid' ? day(-16) : '', createdAt: `${day(-ago)}T08:00:00.000Z`, email: '',
      channel: ORIGIN[i]?.[0] ?? 'Others', sheetId: ORIGIN[i]?.[1] ?? '', adCampaign: ORIGIN[i]?.[2] ?? '', adsetName: '', adName: ORIGIN[i]?.[3] ?? '', platform: ORIGIN[i]?.[0] === 'Meta Insta/FB' ? 'ig' : '', details: ORIGIN[i]?.[1] === 'lsh1' ? { 'Which week suits you?': 'Second week' } : {} }
  })
  const trials = [
    { id: 'tx1', leadId: 'ld3', childName: KIDS[3], grade: 'Gr 5', parentName: PARENTS[3], courseId: 'c1', preferred: [{ date: day(2), start: '16:00' }, { date: day(3), start: '10:00' }], note: 'First time with robots.', requestedBy: 'm7', status: 'Requested', trainerId: '', date: '', start: '', end: '', location: '', level: '', report: '', fitCourseId: '', reportAt: '', studentId: '', createdAt: new Date(Date.now() - 2 * 3600e3).toISOString() },
    { id: 'tx2', leadId: 'ld2', childName: KIDS[2], grade: 'Gr 6', parentName: PARENTS[2], courseId: 'c2', preferred: [], note: '', requestedBy: 'm7', status: 'Booked', trainerId: 'm6', date: day(-1), start: '14:00', end: '15:00', location: 'UWR Centre', level: '', report: '', fitCourseId: '', reportAt: '', studentId: '', createdAt: `${day(-4)}T08:00:00.000Z` },
    { id: 'tx3', leadId: 'ld8', childName: KIDS[8], grade: 'Gr 6', parentName: PARENTS[8], courseId: 'c1', preferred: [], note: '', requestedBy: 'm7', status: 'Done', trainerId: 'm3', date: day(-1), start: '11:00', end: '12:00', location: 'UWR Centre', level: 'Loved it', report: 'Built the car in 20 minutes and asked for harder steps.', fitCourseId: 'c2', reportAt: `${day(-1)}T09:00:00.000Z`, studentId: '', createdAt: `${day(-5)}T08:00:00.000Z` },
  ]
  // One trial that became a student, for the trainer's credit.
  trials.push({ ...trials[2], id: 'tx4', leadId: '', childName: 'Yusuf T.', parentName: '', date: day(-20), reportAt: `${day(-20)}T09:00:00.000Z`, studentId: 'st3', createdAt: `${day(-24)}T08:00:00.000Z` })
  // Weekly checks and ratings from parents
  const week = (back) => { const d = new Date(`${monday}T00:00:00`); d.setDate(d.getDate() - back * 7); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
  const checks = [
    { id: 'wc1', memberId: 'm3', weekStart: week(1), byId: 'm2', work: 4, trend: 'Better', note: 'Show the parents the robot in the last five minutes.', createdAt: `${day(-4)}T10:00:00.000Z` },
    { id: 'wc2', memberId: 'm3', weekStart: week(2), byId: 'm2', work: 3, trend: 'Same', note: 'Write the report before leaving the room.', createdAt: `${day(-11)}T10:00:00.000Z` },
    { id: 'wc3', memberId: 'm6', weekStart: week(2), byId: 'm2', work: 3, trend: 'Same', note: '', createdAt: `${day(-11)}T10:00:00.000Z` },
  ]
  const rated = (id, kind, about, trainerIds, studentId, extra) => ({ id, key: id, token: String(id.slice(2)).repeat(36).slice(0, 36), kind, about, trainerIds, studentId, dueAt: `${day(-9)}T08:00:00.000Z`, sends: 1, lastSentAt: `${day(-9)}T08:00:00.000Z`, problem: '', next: '', comment: '', answeredAt: '', createdAt: `${day(-9)}T07:00:00.000Z`, ...extra })
  const said = (d, enjoy, teach, ready, next, comment) => ({ enjoy, teach, ready, next, comment, answeredAt: `${day(d)}T15:00:00.000Z` })
  const ratings = [
    rated('rt1', 'Class 6', 'Robotics Level 1', ['m3'], 'st1', said(-8, 5, 4, 5, 'Yes', 'He talks about the robots all week.')),
    rated('rt2', 'Program', 'Teacher training, Greenfield School', ['m3'], '', said(-6, 5, 5, 4, 'Yes', 'Clear and well prepared. The teachers want a second day.')),
    rated('rt3', 'Class 6', 'Robotics Level 1', ['m3'], 'st3', said(-3, 4, 3, 5, 'Yes', 'We would like to know more about what he can do now.')),
    rated('rt4', 'Class 6', 'Python for Robots', ['m6'], 'st2', said(-2, 2, 3, 4, 'Maybe', 'She found the last two classes too difficult.')),
    rated('rt5', 'Competition', 'School robotics cup', ['m6'], 'st4', { sends: 2, lastSentAt: `${day(-2)}T08:00:00.000Z` }),
    rated('rt6', 'End of course', 'Python for Robots', ['m6'], 'st5', { dueAt: `${day(0)}T08:00:00.000Z`, lastSentAt: `${day(0)}T08:00:00.000Z`, createdAt: `${day(0)}T07:00:00.000Z` }),
    rated('rt7', 'Class 6', 'Python for Robots', ['m6'], 'st6', { sends: 0, lastSentAt: '', problem: 'No email of the parent', createdAt: `${day(-1)}T07:00:00.000Z` }),
  ]
  const mktContent = [
    [-6, 'Instagram', 'pg4', 'Reel / video', 'Winter camp teaser: robots in action', 'Published', 5], [-3, 'School email', 'pg3', 'Email', 'Term 2 weekend classes for Greenfield parents', 'Published', 3],
    [-1, 'Instagram', 'pg1', 'Student win / result', 'UFORCE match-day highlights', 'Published', 2], [1, 'Facebook', 'pg4', 'Paid ad', 'Last seats: winter camp', 'Ready', 0],
    [2, 'Instagram', 'pg5', 'Post', 'F1 in Schools launch teaser', 'In progress', 0], [4, 'WhatsApp', 'pg3', 'Story', 'Free trial Saturday', 'Idea', 0],
    [8, 'Instagram', 'pg2', 'Reel / video', 'Earth Prize project story', 'Idea', 0],
  ].map(([d, channel, programId, contentType, topic, status, enquiries], i) => ({ id: `mc${i}`, date: day(d), channel, programId, contentType, topic, ownerId: 'm8', status, link: '', enquiries }))
  const activities = [
    { id: 'ac1', name: 'FTC season and UAE events (UFORCE 23400)', type: 'Competition', programId: 'pg1', startDate: day(-30), endDate: day(60), ownerId: 'm8', beforeStatus: 'Done', duringStatus: 'In progress', afterStatus: 'Not started', enquiries: 6, enrolled: 2, notes: '' },
    { id: 'ac2', name: 'F1 in Schools / STEM Racing launch', type: 'Competition', programId: 'pg5', startDate: day(20), endDate: '', ownerId: 'm8', beforeStatus: 'In progress', duringStatus: 'Not started', afterStatus: 'Not started', enquiries: 0, enrolled: 0, notes: 'Saturdays 11 am to 1 pm' },
    { id: 'ac3', name: 'Winter holiday camp', type: 'Camp', programId: 'pg4', startDate: day(8), endDate: day(19), ownerId: 'm8', beforeStatus: 'In progress', duringStatus: 'Not started', afterStatus: 'Not started', enquiries: 11, enrolled: 4, notes: '' },
  ]
  const websiteLog = [
    { id: 'wl1', date: day(-4), page: 'Holiday camp', changeType: 'Update', what: 'Winter camp dates and fee', doneBy: 'm8', approvedBy: 'm1', status: 'Live' },
    { id: 'wl2', date: day(1), page: 'Whole site', changeType: 'Monthly health check', what: 'Run the 8-point health check', doneBy: 'm8', approvedBy: '', status: 'Planned' },
  ]
  const lastMonday = (() => { const d = new Date(monday + 'T00:00:00'); d.setDate(d.getDate() - 7); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })()
  const teamReports = [
    { id: 'tr1', team: 'Sales', weekStart: lastMonday, numbers: { enquiries: 7, trials: 4, enrolled: 3, lost: 2, collected: 5250 }, answers: { win: '3 camp enrolments from school email', challenge: 'Two leads waited 3 days: add a 10 am call block', need: 'OK a sibling discount for camp' }, submittedBy: 'm7', submittedAt: `${day(-1)}T14:00:00.000Z`, reviewNote: '', reviewedAt: '' },
  ]
  const addDay = (iso, n) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
  const meetings = [
    { id: 'mt1', title: 'Sales & Marketing weekly', teams: ['Sales', 'Marketing'], date: lastMonday, attendees: ['m1', 'm7', 'm8'], agenda: '1. Last week\'s actions\n2. Numbers\n3. This week\n4. Blockers\n5. Actions', notes: 'Enquiries up after the camp post.\n@Noor call all enquiries older than 48 hrs\n@Hana collect 3 parent quotes for the camp page', decisions: 'Sibling discount of 10% for the winter camp.', createdBy: 'm1', createdAt: `${lastMonday}T05:00:00.000Z` },
    { id: 'mt2', title: 'Sales & Marketing weekly', teams: ['Sales', 'Marketing'], date: monday, attendees: ['m1', 'm7', 'm8'], agenda: '1. Last week\'s actions\n2. Numbers\n3. This week\n4. Blockers\n5. Actions', notes: 'Camp is 60% full.\n@Noor renewal calls for weekend class parents by Thu\nAction: landing section for F1 in Schools @Hana', decisions: '', createdBy: 'm1', createdAt: `${monday}T05:00:00.000Z` },
  ]
  const teamActions = [
    { id: 'ta1', team: 'Sales', weekOf: lastMonday, action: 'Call all enquiries older than 48 hrs', ownerId: 'm7', due: addDay(lastMonday, 4), status: 'Done', notes: '12 calls, 3 trials booked', meetingId: 'mt1' },
    { id: 'ta4', team: 'Marketing', weekOf: lastMonday, action: 'Collect 3 parent quotes for the camp page', ownerId: 'm8', due: addDay(lastMonday, 4), status: 'In progress', notes: '', meetingId: 'mt1' },
    { id: 'ta2', team: 'Sales', weekOf: monday, action: 'Renewal calls for weekend class parents', ownerId: 'm7', due: addDay(monday, 3), status: 'In progress', notes: '', meetingId: 'mt2' },
    { id: 'ta3', team: 'Marketing', weekOf: monday, action: 'Landing section for F1 in Schools', ownerId: 'm8', due: addDay(monday, 4), status: 'Not started', notes: '', meetingId: 'mt2' },
    { id: 'ta5', team: 'Operations', weekOf: monday, action: 'Confirm camp venue and buses', ownerId: 'm1', due: addDay(monday, 2), status: 'Not started', notes: '', meetingId: 'mt2' },
  ]
  // Year-long plans and competitions
  const plans = [
    { id: 'pl1', name: 'Junior year-long', audience: 'Grades 4 to 6', courseIds: ['c1', 'c2', 'c3'], note: 'Three terms, one course each.' },
    { id: 'pl2', name: 'Coding year-long', audience: 'Grades 7 to 9', courseIds: ['c2', 'c3'], note: '' },
  ]
  const planStudents = [
    { id: 'ps1', planId: 'pl1', studentId: 'st1', courseIds: ['c1', 'c2', 'c3'], startDate: day(-35), endDate: day(329), status: 'Active', note: '' },
    { id: 'ps2', planId: 'pl2', studentId: 'st2', courseIds: ['c2', 'c3'], startDate: day(-21), endDate: day(343), status: 'Active', note: '' },
  ]
  const competitions = [
    { id: 'cp1', name: 'FTC UAE Regional', season: '2026-27', location: 'Dubai', registerBy: day(6), eventDate: day(40), endDate: day(41), coachId: 'm3', link: 'https://example.org', fee: 'AED 500 per student', note: 'Bring the engineering notebook and two spare batteries.' },
    { id: 'cp2', name: 'World Robot Olympiad', season: 'Junior', location: 'Abu Dhabi', registerBy: day(50), eventDate: day(90), endDate: '', coachId: '', link: '', fee: '', note: '' },
    { id: 'cp3', name: 'School robotics cup', season: '', location: 'Greenfield School', registerBy: day(-60), eventDate: day(-30), endDate: '', coachId: 'm6', link: '', fee: '', note: '' },
  ]
  const compTeams = [
    { id: 'ct1', competitionId: 'cp1', name: 'UFORCE', number: '23400', coachId: 'm3', result: '' },
    { id: 'ct2', competitionId: 'cp1', name: 'Volt', number: '', coachId: 'm6', result: '' },
    { id: 'ct3', competitionId: 'cp3', name: 'Sparks', number: '', coachId: 'm6', result: 'Second place' },
  ]
  const entries = [
    { id: 'en1', competitionId: 'cp1', studentId: 'st1', teamId: 'ct1', batchId: 'b2', status: 'Registered', feePaid: true, consent: true, note: '' },
    { id: 'en2', competitionId: 'cp1', studentId: 'st2', teamId: '', batchId: 'b2', status: 'To register', feePaid: false, consent: false, note: '' },
    { id: 'en3', competitionId: 'cp3', studentId: 'st2', teamId: 'ct3', status: 'Registered', feePaid: true, consent: true, note: '' },
  ]
  const practice = (id, d, extra) => ({ id, competitionId: 'cp1', batchId: 'b2', teamId: '', date: day(d), start: '10:00', end: '12:00', trainerIds: ['m3', 'm6'], location: 'UWR Centre', status: 'Scheduled', attendance: {}, note: '', markedBy: '', createdBy: 'm2', ...extra })
  const practices = [
    practice('pr1', -16, { status: 'Done', attendance: { st1: 'Present', st2: 'Late' }, note: 'Built the intake arm.', markedBy: 'm3' }),
    practice('pr2', -9, { status: 'Done', attendance: { st1: 'Present', st2: 'Absent' }, note: 'Driver practice.', markedBy: 'm6' }),
    practice('pr3', 5), practice('pr4', 19),
  ]
  const dow = (offset) => (new Date(`${day(offset)}T00:00:00`).getDay() + 6) % 7
  const schoolGroups = [
    { id: 'sg1', kind: 'activity', school: 'Greenfield School', name: 'Robotics club', grades: 'Grades 4 to 6', trainerIds: ['m3'], days: [...new Set([dow(-7), dow(-2)])].sort(), start: '14:30', end: '15:30', startDate: day(-30), endDate: day(90), students: ['Adam R.', 'Maya S.', 'Rayan K.', 'Tara P.', 'Zain H.'], reportEvery: 'week', status: 'Active', note: 'Room 12. Collect the kits from the science lab.' },
    { id: 'sg2', kind: 'activity', school: 'City Academy', name: 'Coding club', grades: 'Grades 7 and 8', trainerIds: ['m6'], days: [dow(0)], start: '08:00', end: '09:00', startDate: day(-14), endDate: '', students: [], reportEvery: 'week', status: 'Active', note: '' },
    { id: 'sg3', kind: 'program', school: 'Al Noor Academy', name: 'STEM in the timetable', grades: 'Grades 1 to 5', trainerIds: ['m3', 'm6'], days: [0, 1, 2, 3], start: '', end: '', startDate: day(-40), endDate: '', students: [], reportEvery: 'week', status: 'Active', note: '' },
  ]
  const schoolLogs = [
    { id: 'sl1', groupId: 'sg1', trainerId: 'm3', kind: 'session', date: day(-7), start: '14:30', end: '15:30', held: true, covered: 'Motors and gears', activities: 'Built a spinning top launcher in pairs', next: 'Touch sensors', attendance: { 'Adam R.': 'Present', 'Maya S.': 'Present', 'Rayan K.': 'Absent', 'Tara P.': 'Present', 'Zain H.': 'Present' }, headcount: '', createdAt: `${day(-7)}T12:00:00.000Z` },
    { id: 'sl2', groupId: 'sg1', trainerId: 'm3', kind: 'session', date: day(-2), start: '14:30', end: '15:30', held: true, covered: 'Touch sensors', activities: 'A bumper car that turns when it hits a wall', next: 'Line following', attendance: { 'Adam R.': 'Present', 'Maya S.': 'Present', 'Rayan K.': 'Present', 'Tara P.': 'Absent', 'Zain H.': 'Present' }, headcount: '', createdAt: `${day(-2)}T12:00:00.000Z` },
    { id: 'sl3', groupId: 'sg3', trainerId: 'm3', kind: 'week', date: (() => { const d = new Date(`${monday}T00:00:00`); d.setDate(d.getDate() - 7); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })(), start: '', end: '', held: true, covered: 'Grades 1 and 2: simple machines. Grades 3 to 5: loops in Scratch.', activities: 'Marble runs, and a dancing cat animation', next: 'Levers and pulleys', attendance: {}, headcount: 84, createdAt: `${day(-4)}T12:00:00.000Z` },
  ]
  const PIC = (a, b) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="${a}"/><rect x="120" y="90" width="160" height="120" rx="22" fill="${b}"/><circle cx="165" cy="145" r="15" fill="#fff"/><circle cx="235" cy="145" r="15" fill="#fff"/><path d="M200 90V55" stroke="${b}" stroke-width="10"/></svg>`)}`
  const media = [
    { id: 'md1', sessionId: 'ss3', kind: 'photo', name: 'Touch sensor robot.jpg', url: PIC('#8ccbf5', '#0a7a4c'), path: '', size: 0, authorId: 'm3', createdAt: `${day(-14)}T14:00:00.000Z` },
    { id: 'md2', sessionId: 'ss4', kind: 'photo', name: 'Testing distance.jpg', url: PIC('#ffcf45', '#ea5338'), path: '', size: 0, authorId: 'm3', createdAt: `${day(-7)}T14:00:00.000Z` },
    { id: 'md3', logId: 'sl2', kind: 'photo', name: 'Bumper car.jpg', url: PIC('#c3b3f5', '#35215f'), path: '', size: 0, authorId: 'm3', createdAt: `${day(-2)}T14:00:00.000Z` },
    { id: 'md4', groupId: 'sg3', kind: 'link', name: 'Simple machines, week 4 slides', url: 'https://docs.google.com/presentation/d/example', path: '', size: 0, authorId: 'm3', createdAt: `${day(-5)}T14:00:00.000Z` },
  ]
  const ago = (h) => new Date(Date.now() - h * 3600e3).toISOString()
  const asks = [
    { id: 'ak1', memberId: 'm3', fromId: 'm1', title: 'Check the SPIKE kits and list missing parts', note: 'Start with the kits for the winter camp.', due: day(1), doneAt: '', createdAt: ago(3) },
    { id: 'ak2', memberId: 'm6', fromId: 'm1', title: 'Send photos from the Python class to Marketing', note: '', due: day(-1), doneAt: '', createdAt: ago(50) },
    { id: 'ak3', memberId: 'm3', fromId: 'm1', title: 'Charge the competition robots', note: '', due: '', doneAt: ago(20), createdAt: ago(60) },
  ]
  const requests = [
    { id: 'rq1', memberId: 'm4', kind: 'feature', area: 'content', level: '', title: 'Tell me when a trainer opens a new worksheet', detail: 'I upload the worksheet, the trainer opens it, and I see a tick with the date.', status: 'New', answer: '', decidedAt: '', liveAt: '', createdAt: ago(3) },
    { id: 'rq2', memberId: 'm4', kind: 'access', area: 'competitions', level: 'work', title: 'Competitions: Works here', detail: 'I write the engineering notebooks for both teams.', status: 'New', answer: '', decidedAt: '', liveAt: '', createdAt: ago(20) },
    { id: 'rq5', memberId: 'm2', kind: 'feature', area: '', level: '', title: 'Export all tasks to Excel', detail: 'I send the list to the schools.', status: 'New', answer: '', decidedAt: '', liveAt: '', createdAt: ago(6) },
    { id: 'rq3', memberId: 'm2', kind: 'feature', area: 'classes', level: '', title: 'Print the week’s classes on one page', detail: 'For the wall in the centre.', status: 'Approved', answer: 'Good idea.', decidedAt: ago(24), liveAt: '', createdAt: ago(50) },
    { id: 'rq4', memberId: 'm2', kind: 'feature', area: '', level: '', title: 'Dark mode', detail: '', status: 'Live', answer: '', decidedAt: ago(200), liveAt: ago(120), createdAt: ago(230) },
  ]
  const automations = PRESETS.map((r, i) => ({ id: `au${i + 1}`, ...r, enabled: ['overdue_notify', 'done_close_subtasks', 'daily_missing', 'feedback_trainer', 'feedback_head'].includes(r.preset), createdBy: '', runCount: [6, 0, 3, 0, 0, 0, 4][i] ?? 0, lastRunAt: [0, 2, 6].includes(i) ? ago(i + 1) : '', createdAt: ago(48) }))
  const notifications = [
    { id: 'nt1', memberId: 'm1', title: 'Overdue: Count spares in warehouse', body: 'INV-1, Kit inventory system', link: '/issues?issue=t7', automationId: 'au1', createdAt: ago(1) },
    { id: 'nt2', memberId: 'm1', title: 'Follow up with Mrs. Silva: no update for 4 days', body: 'Leo, Contacted', link: '/sales?lead=ld4', automationId: 'au5', createdAt: ago(5) },
    { id: 'nt3', memberId: 'm1', title: `${members.find((m) => m.id === 'm3')?.name} has finished for that day`, body: '1 class, all reports are in: Noor', link: `/sessions?trainer=m3&date=${day(-1)}`, automationId: '', createdAt: ago(7) },
    { id: 'nt4', memberId: 'm1', title: 'Class cancelled: a student who left', body: 'Mon 14 Dec at 16:00', link: '/sessions?open=gone', automationId: '', createdAt: ago(9) },
  ]
  return { checks, ratings, leave, batches, schoolGroups, schoolLogs, media, plans, planStudents, competitions, compTeams, entries, practices, asks, requests, meetings, automations, notifications, programs, leads, leadSheets, adSpend, targets, campaigns, mktContent, activities, websiteLog, teamReports, teamActions, dailyReports, todoLists, courses, students, enrolments, sessions, trials, availability, members, projects, tasks, trainings, content, comments, attachments, activity }
}
