# UWR WorkHub

Work management for the Operations and Technical teams at Unique World Robotics: projects, training sessions, content development, team workload and a shared calendar.

## Run it

```bash
npm install
npm run dev
```

Then open http://localhost:5173.

## Stack

- React 19 + Vite
- Tailwind CSS v4
- [ReactBits](https://reactbits.dev) components in `src/components/reactbits/` (CountUp, SpotlightCard, ShinyText)
- lucide-react icons, react-router

## Modules

| Page | What it does |
| --- | --- |
| Dashboard | Stats, work due in the next 7 days, upcoming training, team workload, content pipeline |
| Projects | Project cards with progress; each project has a drag-and-drop task board |
| Training | Schedule sessions, track trainer, learners, status and feedback |
| Content | Pipeline board: Idea → Draft → Review → Approved → Published |
| Calendar | Month view of every dated item |
| Team | People by team with their current load |
| Integrations | Roadmap of planned integrations |

## Data

v0.1 stores data in the browser (`localStorage`) with sample data on first load.
All reads and writes go through `src/data/store.jsx`, so moving to a shared backend
(Supabase is the plan) only changes that file.

## Roadmap

1. Supabase backend: shared data, team logins, roles
2. Google Calendar sync for training sessions
3. Google Drive attachments for content and projects
4. WhatsApp / Slack alerts for due and overdue work
5. CSV / Google Sheets import and export
