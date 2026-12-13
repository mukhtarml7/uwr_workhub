// Sample data so the app is usable on first open. Names are placeholders.
const day = (offset) => {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function seedData() {
  const members = [
    { id: 'm1', name: 'Mukhtar', role: 'Head of Technical & Operations', team: 'Operations', email: '', access: 'admin' },
    { id: 'm2', name: 'Ayesha K.', role: 'Operations Coordinator', team: 'Operations', email: '', access: 'ops' },
    { id: 'm3', name: 'Rahul S.', role: 'Robotics Trainer', team: 'Technical', email: '', access: 'trainer' },
    { id: 'm6', name: 'Sara M.', role: 'Coding Trainer', team: 'Technical', email: '', access: 'trainer' },
    { id: 'm4', name: 'Fatima Z.', role: 'Curriculum Developer', team: 'Technical', email: '' },
    { id: 'm5', name: 'Omar H.', role: 'Hardware Engineer', team: 'Technical', email: '' },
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
    { id: 'c1', name: 'Robotics Level 1', level: 'Beginner', sessionsPlanned: 12, skills: ['Building', 'Coding', 'Problem solving', 'Teamwork'], description: 'LEGO-style builds, sensors and first programs.' },
    { id: 'c2', name: 'Python for Robots', level: 'Level 2', sessionsPlanned: 10, skills: ['Coding', 'Logic', 'Debugging', 'Creativity'], description: 'Text coding on microcontrollers.' },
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
    sess('ss5', 'e1', 'st1', 'm3', 0, '16:00', '17:00'),
    sess('ss6', 'e1', 'st1', 'm3', 7, '16:00', '17:00'),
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
  return { dailyReports, courses, students, enrolments, sessions, availability, members, projects, tasks, trainings, content, comments, attachments, activity }
}
