// Sample data so the app is usable on first open. Names are placeholders.
const day = (offset) => {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function seedData() {
  const members = [
    { id: 'm1', name: 'Mukhtar', role: 'Head of Technical & Operations', team: 'Operations', email: '', access: 'admin' },
    { id: 'm2', name: 'Ayesha K.', role: 'Operations Coordinator', team: 'Operations', email: '' },
    { id: 'm3', name: 'Rahul S.', role: 'Robotics Trainer', team: 'Technical', email: '' },
    { id: 'm4', name: 'Fatima Z.', role: 'Curriculum Developer', team: 'Technical', email: '' },
    { id: 'm5', name: 'Omar H.', role: 'Hardware Engineer', team: 'Technical', email: '' },
  ]
  const projects = [
    { id: 'p1', name: 'Greenfield School STEM Lab setup', client: 'Greenfield School', team: 'Technical', status: 'Active', ownerId: 'm5', start: day(-20), due: day(25), description: 'Install 20 robotics kits and train 4 teachers.' },
    { id: 'p2', name: 'Winter Robotics Camp 2026', client: 'Internal', team: 'Operations', status: 'Planning', ownerId: 'm2', start: day(-5), due: day(18), description: 'Two-week holiday camp for grades 4 to 8.' },
    { id: 'p3', name: 'Kit inventory system', client: 'Internal', team: 'Operations', status: 'Active', ownerId: 'm1', start: day(-30), due: day(10), description: 'Track kits, spares and school allocations.' },
  ]
  const tasks = [
    { id: 't1', title: 'Finalize lab floor plan', projectId: 'p1', assigneeId: 'm5', status: 'Done', priority: 'High', due: day(-6) },
    { id: 't2', title: 'Ship 20 kits to school', projectId: 'p1', assigneeId: 'm2', status: 'In progress', priority: 'Urgent', due: day(2) },
    { id: 't3', title: 'Teacher training plan', projectId: 'p1', assigneeId: 'm3', status: 'To do', priority: 'Medium', due: day(9) },
    { id: 't4', title: 'Book venue and transport', projectId: 'p2', assigneeId: 'm2', status: 'In progress', priority: 'High', due: day(4) },
    { id: 't5', title: 'Camp curriculum outline', projectId: 'p2', assigneeId: 'm4', status: 'Review', priority: 'High', due: day(1) },
    { id: 't6', title: 'Registration form and payments', projectId: 'p2', assigneeId: 'm1', status: 'To do', priority: 'Medium', due: day(6) },
    { id: 't7', title: 'Count spares in warehouse', projectId: 'p3', assigneeId: 'm5', status: 'To do', priority: 'Low', due: day(-1) },
    { id: 't8', title: 'Design inventory sheet', projectId: 'p3', assigneeId: 'm1', status: 'Done', priority: 'Medium', due: day(-3) },
  ]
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
  return { members, projects, tasks, trainings, content }
}
