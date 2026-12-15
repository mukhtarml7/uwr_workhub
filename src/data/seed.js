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
    { id: 'm3', name: 'Rahul S.', role: 'Robotics Trainer', team: 'Technical', email: '', access: 'trainer' },
    { id: 'm6', name: 'Sara M.', role: 'Coding Trainer', team: 'Technical', email: '', access: 'trainer' },
    { id: 'm4', name: 'Fatima Z.', role: 'Curriculum Developer', team: 'Technical', email: '' },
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
  ]
  const enrolments = [
    { id: 'e1', studentId: 'st1', courseId: 'c1', trainerId: 'm3', sessionsPlanned: 12, startDate: day(-35), status: 'Active' },
    { id: 'e2', studentId: 'st2', courseId: 'c2', trainerId: 'm6', sessionsPlanned: 10, startDate: day(-21), status: 'Active' },
    { id: 'e3', studentId: 'st3', courseId: 'c1', trainerId: 'm3', sessionsPlanned: 12, startDate: day(-7), status: 'Active' },
  ]
  const fb = ['Built the gear train quickly and explained it well.', 'Needed help with loops, got there by the end.', 'Great teamwork, helped a classmate debug.', 'Very focused today; sensor project done.', 'Struggled with the ultrasonic sensor, will revisit.']
  const sess = (id, e, st, tr, d, start, end, extra = {}) => ({ id, enrolmentId: e, studentId: st, trainerId: tr, date: day(d), start, end, location: 'UWR Centre', status: d < 0 ? 'Completed' : 'Scheduled', attendance: d < 0 ? 'Present' : '', topics: '', ratings: {}, feedback: '', homework: '', ...extra })
  const sessions = [
    ...[-35, -28, -21, -14, -7].map((d, i) => sess(`ss${i}`, 'e1', 'st1', 'm3', d, '16:00', '17:00', { topics: ['Intro and first build', 'Motors and gears', 'Loops', 'Touch sensor', 'Ultrasonic sensor'][i], feedback: fb[i], ratings: { Building: 3 + (i > 1), Coding: 2 + Math.min(i, 2), 'Problem solving': 3 + (i > 2), Teamwork: 3 + (i % 2) } })),
    sess('ss5', 'e1', 'st1', 'm3', 0, '16:00', '17:00', { bookingAlert: 'Trainer: email and WhatsApp. Parent: email and WhatsApp' }),
    sess('ss6', 'e1', 'st1', 'm3', 7, '16:00', '17:00', { bookingAlert: 'Trainer: email and WhatsApp. Parent: email and WhatsApp' }),
    ...[-21, -14].map((d, i) => sess(`ss${7 + i}`, 'e2', 'st2', 'm6', d, '10:00', '11:30', { topics: ['Variables', 'If statements'][i], feedback: ['Quick learner.', 'Finished the extension task.'][i], ratings: { Coding: 4, Logic: 3 + i, Debugging: 3, Creativity: 4 } })),
    sess('ss9', 'e2', 'st2', 'm6', -7, '10:00', '11:30', { status: 'Missed', attendance: 'Absent', feedback: 'Sick.' }),
    sess('ss10', 'e2', 'st2', 'm6', -1, '10:00', '11:30', { status: 'Scheduled', attendance: '' }),
    sess('ss11', 'e3', 'st3', 'm3', 2, '17:30', '18:30'),
  ]
  // Daily plans and reports for the last two weeks (trainers and a coordinator).
  const PLAN = ['Prepare lesson kit', 'Run session', 'Log session feedback', 'Charge and test robots', 'Update lesson slides', 'Call a parent', 'Plan next week', 'Tidy lab', 'Review student projects']
  const dailyReports = []
  ;[['m3', 0.85], ['m6', 0.6], ['m2', 0.75]].forEach(([memberId, rate], k) => {
    for (let d = -13; d <= 0; d++) {
      const date = day(d), dow = new Date(date + 'T00:00:00').getDay()
      if (dow === 6 || (dow === 0 && d !== 0)) continue
      if ((d + k * 3) % 7 === 3 && d !== 0) continue // a missed day now and then
      const n = 3 + ((d * 7 + k) & 3)
      const items = Array.from({ length: n }, (_, i) => ({ id: `${memberId}${d}${i}`, text: PLAN[(i + k + Math.abs(d)) % PLAN.length], done: d === 0 ? i < 1 : ((i * 37 + Math.abs(d) * 11 + k * 5) % 100) / 100 < rate, note: '' }))
      const sent = d !== 0
      dailyReports.push({ id: `dr-${memberId}-${d}`, memberId, date, items, summary: sent ? 'Sessions done, feedback logged.' : '', blockers: sent && (d + k) % 5 === 0 ? 'Two robots have weak batteries.' : '', hours: sent ? 7 + (k % 2) : '', submittedAt: sent ? `${date}T17:${10 + k}:00.000Z` : '', managerNote: '', reviewerId: '', reviewedAt: '', createdAt: `${date}T05:00:00.000Z` })
    }
  })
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
  const PARENTS = ['Mrs. Ahmed', 'Mr. Khan', 'Mrs. Patel', 'Mr. Haddad', 'Mrs. Silva', 'Mr. Rahman', 'Mrs. Lee', 'Mr. Joseph', 'Mrs. Ali', 'Mr. Nair', 'Mrs. Costa', 'Mr. Saeed', 'Mrs. Fernandes', 'Mr. Omar', 'Mrs. Das', 'Mr. Yousef', 'Mrs. Kapoor', 'Mr. Hassan']
  const KIDS = ['Omar', 'Zara', 'Aryan', 'Lina', 'Leo', 'Sami', 'Mia', 'Adam', 'Noor', 'Dev', 'Eva', 'Ali', 'Rhea', 'Yusuf', 'Ira', 'Karim', 'Anya', 'Hadi']
  const FLOW = ['Paid', 'Lost', 'Trial booked', 'Contacted', 'New', 'Follow-up', 'Paid', 'Enrolled - unpaid', 'Trial done', 'Lost', 'Paid', 'New', 'Active', 'Contacted', 'Paid', 'Follow-up', 'Lost', 'Trial booked']
  const SRC = ['Instagram', 'WhatsApp', 'Website', 'School partner', 'Referral', 'Instagram', 'Event', 'Instagram', 'WhatsApp', 'Walk-in']
  const leads = PARENTS.map((parentName, i) => {
    const status = FLOW[i], ago = 2 + ((i * 5) % 26), closed = ['Paid', 'Lost', 'Active'].includes(status)
    return { id: `ld${i}`, enquiryDate: day(-ago), parentName, studentName: KIDS[i], grade: `Gr ${4 + (i % 6)}`, phone: '', programId: `pg${1 + (i % 5)}`, source: SRC[i % SRC.length],
      campaignId: i % 5 === 3 ? 'cp1' : '', ownerId: 'm7', status, trialDate: ['Trial booked', 'Trial done', 'Follow-up', 'Paid', 'Enrolled - unpaid'].includes(status) ? day(-ago + 4) : '',
      nextFollowUp: closed ? '' : day(status === 'New' ? 0 : (i % 3) - 1), closedDate: closed ? day(-Math.max(0, ago - 6)) : '', fee: ['Paid', 'Active', 'Enrolled - unpaid'].includes(status) ? [2500, 1800, 950, 1200][i % 4] : '',
      reasonLost: status === 'Lost' ? ['Price', 'Timing', 'No reply'][i % 3] : '', notes: '', firstContactAt: status === 'New' ? '' : `${day(-ago + (i % 4 === 0 ? 3 : 0))}T09:00:00.000Z`, unpaidSince: status === 'Enrolled - unpaid' ? day(-16) : '', createdAt: `${day(-ago)}T08:00:00.000Z` }
  })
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
  const ago = (h) => new Date(Date.now() - h * 3600e3).toISOString()
  const automations = PRESETS.map((r, i) => ({ id: `au${i + 1}`, ...r, enabled: ['overdue_notify', 'done_close_subtasks', 'daily_missing'].includes(r.preset), createdBy: '', runCount: [6, 0, 3, 0, 0, 0, 4][i], lastRunAt: [0, 2, 6].includes(i) ? ago(i + 1) : '', createdAt: ago(48) }))
  const notifications = [
    { id: 'nt1', memberId: 'm1', title: 'Overdue: Count spares in warehouse', body: 'INV-1, Kit inventory system', link: '/issues?issue=t7', automationId: 'au1', createdAt: ago(1) },
    { id: 'nt2', memberId: 'm1', title: 'Follow up with Mrs. Silva: no update for 4 days', body: 'Leo, Contacted', link: '/sales?tab=leads', automationId: 'au5', createdAt: ago(5) },
  ]
  return { meetings, automations, notifications, programs, leads, targets, campaigns, mktContent, activities, websiteLog, teamReports, teamActions, dailyReports, courses, students, enrolments, sessions, availability, members, projects, tasks, trainings, content, comments, attachments, activity }
}
