# UWR WorkHub

Work management for the Operations and Technical teams at Unique World Robotics: projects, training sessions, content development, team workload and a shared calendar.

## Stack

- React 19 + Vite
- [Astryx](https://www.npmjs.com/package/@astryxdesign/core) design system: the `coral` theme in `src/theme/coralTheme.js` owns every colour, font and radius (light and dark); badges, avatars, dialogs, tabs and segmented controls are Astryx components
- Tailwind CSS v4, its colour names mapped onto the Astryx tokens in `src/index.css`
- Design direction (v2.0): Hallmark "Coral": warm paper, an ink sidebar, one coral signal for the primary action and current place. General Sans + Geist Mono
- [ReactBits](https://reactbits.dev) components in `src/components/reactbits/` (CountUp, BlurText, Aurora, ClickSpark)
- lucide-react icons, react-router

## Modules

| Page | What it does |
| --- | --- |
| Issues | Every issue across projects with search, filters (person, type, status, priority, project), "Only my issues" and sortable columns |
| Timeline | Roadmap of all projects; expand to see epics and issues; drag bars to reschedule |
| Dashboard | Stats, work due in the next 7 days, upcoming training, team workload, content pipeline |
| Projects | Each project has a key (GRN) and Board, List and Timeline views of its issues |
| Training | Schedule sessions, track trainer, learners, status and feedback |
| Content | Pipeline board: Idea → Draft → Review → Approved → Published |
| Calendar | Month view of every dated item |
| Team | People by team with their current load |
| Integrations | Roadmap of planned integrations |
| Mission Control | Full-screen TV view at `/mission`: live KPIs, 14-day workload heatmap, next-session countdown, project rings, content pipeline, news ticker, and confetti when anyone finishes a task, publishes content or delivers a session. Press **C** to preview a celebration. |

## How it runs (same setup as UWR Leave)

- **Website:** React app built by **Netlify** from this repo (`netlify.toml`: `npm run build`, publish `dist`)
- **Database and logins:** the existing **uwr-leave Supabase** project. WorkHub tables are all prefixed `wh_`, so they never touch leave, staff or salary tables, and staff log in with their UWR Leave email/password or Google.
- **Live updates:** changes appear for everyone without refreshing (Supabase Realtime).

The Supabase URL and publishable key of uwr-leave are built in (both are public, like `public/config.js` in UWR Leave). To use another project, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in Netlify. Set `VITE_DEMO=1` to run with sample data saved in the browser instead.

## Go live (about 10 minutes)

### 1. Add the WorkHub tables to Supabase
Open the **uwr-leave** project in Supabase → **SQL Editor → New query**, paste everything from `supabase/schema.sql` and press **Run**. It only creates `wh_` tables and is safe to run again after updates.

### 2. Host on Netlify
1. **netlify.com → Add new site → Import an existing project → GitHub** → choose `uwr_workhub`.
2. Netlify reads `netlify.toml`, so leave the build settings as they are. No environment variables are needed.
3. Deploy. The site will be at something like `uwr-workhub.netlify.app` (rename it under **Site configuration → Change site name**, or add a domain such as `work.uwr.ae`).

### 3. Allow Google login on the new site
Supabase → **Authentication → URL Configuration → Redirect URLs → Add URL**: your Netlify address, for example `https://uwr-workhub.netlify.app`. Email and password login works without this.

### 4. First login
1. Open the site and log in with your UWR Leave account.
2. WorkHub has no admin yet, so a setup box makes you its **admin**.
3. Go to **Team → Add person** and add each person with the email they use for UWR Leave. They can log in straight away. People who are not on the WorkHub team see a "not on the team yet" message.

## Issues

Every task is an issue with a key (`GRN-12`), type (Task, Bug, Story, Epic), status, priority, assignee, reporter, start and due dates, estimate, labels and an epic. Click any issue to open its panel: edit fields in place, comment, and see the full change history (written by the database, so it can't be faked). Links like `/issues?issue=<id>` open the panel directly.

Shortcuts: **C** creates an issue, **Ctrl/Cmd+K** searches everything, **Esc** closes the panel.

Database changes are applied with the Supabase connector as migrations named `workhub_*`. `supabase/schema.sql` is the full, re-runnable copy.

## Who can do what
| Access | Can |
|---|---|
| Member | See and change projects, tasks, training and content |
| Admin | Everything a member can, plus add, edit and remove people on the Team page |

The database enforces this with Row Level Security (`supabase/schema.sql`), not just the screens. Someone with a UWR Leave login who is not on the WorkHub team sees nothing.

## Run it on your Mac

```bash
npm install
npm run dev          # uses the live Supabase data
VITE_DEMO=1 npm run dev   # sample data, nothing saved to Supabase
```

## Roadmap

1. Google Calendar sync for training sessions
2. Google Drive attachments for content and projects
3. WhatsApp / Slack alerts for due and overdue work
4. CSV / Google Sheets import and export

## Integrations (v0.5)
- **Google Calendar:** Calendar → "Add to Google Calendar" gives each person a private feed (edge function `wh-ical`).
- **Google Drive & files:** Attachments on every issue: Drive/Docs/Sheets links, or uploads to the private `wh-files` bucket.
- **Google Sheets / CSV:** Issues → Import (Sheet link via edge function `wh-sheet`, or a CSV file) and Export.
- **Email digest & WhatsApp:** edge function `wh-notify`, run at 07:00 Dubai Mon–Fri by pg_cron, plus a WhatsApp alert on assignment.
  Switched on by Edge Function secrets: `RESEND_API_KEY` + `WH_EMAIL_FROM`; `WA_TOKEN` + `WA_PHONE_ID` (+ `WA_TEMPLATE`) or `TWILIO_SID` + `TWILIO_TOKEN` + `TWILIO_FROM`.
Edge function sources are in `supabase/functions/`.

## Roles and availability (v0.6)
- Access levels: Member, Trainer, Ops admin, Admin (set under Team).
- Only the project lead, ops admins and admins add issues to a project; whoever is assigned an issue can add its subtasks. Everyone can comment and update.
- Availability: trainers paint their free time each week (copy last week, save). Ops admins see the team week and "who is free" for any slot.

## Students, sessions and reports (v0.7)
- Students → Courses: courses with planned sessions and the skills rated each session.
- Student page: enrol in a course with a trainer, book sessions (weekly repeats), see progress (done/planned).
- Booking shows each trainer as Free / Not marked free / Has a session; the database blocks double booking.
- Trainers log attendance, topics, 1–5 skill ratings and feedback; the student report (print / PDF) is built from it.
- Privacy: students, enrolments and sessions are visible only to admins, ops admins and the student's own trainer (RLS).

## Dashboard, parent links, reminders (v0.8)
- Training dashboard: active students, sessions this week, feedback to log, attendance and rating (30 days), trainer load vs availability, students needing attention, course progress.
- Report → "Share with parent": private read-only link (/r/<token>, served by edge function `wh-report`), with WhatsApp / email buttons. "New link" stops the old one.
- The 7:00 digest now tells trainers which sessions still need feedback and their student sessions for the next 3 days.

## Google Calendar and Drive per person (v0.9)

- **Integrations → My Google account → Connect Google.** Each person signs in with Google once and allows Calendar events and Drive files.
  The refresh token is kept server-side in `wh_google_tokens` (no client access).
- Booking, moving, completing or cancelling a session updates the trainer's own Google Calendar (Asia/Dubai time).
- Adding a student creates a Drive folder (in "UWR WorkHub – Students" of the person who added them, or the first connected ops/admin),
  shared with each trainer on the student. The student page links to it.
- **Sync now / Sync everyone** backfills upcoming sessions and missing folders.
- Edge function `wh-google` (database triggers call it with the cron secret). Secrets: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`.

## v2.3 (booking alerts)
- When a session is booked, the trainer and the student's parent get the details by email (Resend) and WhatsApp (Meta templates). A weekly booking is grouped into one message. New sessions are marked pending; the every-minute job hands them to wh-notify after 20 seconds.
- Each session shows what was sent. Per-student switch to stop parent messages. wh_settings.booking_alert_to = both / trainer / parent.
- The morning digest stays off when an email key is added (wh_settings.digest_enabled = 'false').
- WhatsApp templates to submit in Meta (Utility, English): wh_session_new, wh_session_reminder, wh_parent_session_booked (text in supabase/functions/wh-notify/index.ts).
- SQL: supabase/v16_booking_alerts.sql (also in schema.sql).

## v2.2 (course library, meetings, access)
- Course library (/courses): one sheet per course for sales calls: who it is for, length, format, outcomes, what students build, fee, talking points, parent FAQs, brochure and sample report links, and results so far (students taught, classes run; no student records). Copy for WhatsApp and print to PDF. Admins and ops admins edit; drafts stay hidden from everyone else.
- Meetings (/meetings): weekly meetings per team (Sales & Marketing first). Minutes with agenda, notes and decisions. Lines like "@Noor call new leads by Wed" or "Action: ..." become actions due that week (Monday to Friday). The next meeting opens with last week's actions to tick or carry over. Actions show on Home (Your day), in the daily report quick-add and on the Sales/Marketing Actions tabs.
- Access: pages follow access level plus team. Sales and Marketing members don't see Training, Content, Availability, Students, Sessions, the training dashboard or Mission Control. Team page has a "Who sees what" table and admins can Preview as anyone (read-only).
- SQL: supabase/v15_courses_meetings.sql (also in schema.sql).

## v2.1 (automations)
- Automations page (managers only): "When this happens, do that" rules. Seven ready-made rules start switched off: overdue issue, due tomorrow, done closes subtasks, done tells the reporter, quiet lead, session booked, daily report missing.
- Builder: one trigger (issue created or changes status, overdue, due soon, lead stage, quiet lead, session booked, daily report missing) and one action (Inbox alert, change status, assign, comment, create a follow-up issue, close subtasks).
- Runs inside the database: triggers for events, a pg_cron job `wh-automations` every 15 minutes for timed rules, each alert sent once. Changes made by a rule never start other rules.
- Alerts are in-app only and show in the Inbox (table wh_notifications). SQL: supabase/v14_automations.sql (also in schema.sql).

## v1.4 (WhatsApp for trainers)
- Trainers get a WhatsApp when a session is booked for them (or handed to them), and a reminder 15 minutes before it starts.
- wh-notify jobs session_new (trigger wh_sessions_whatsapp) and session_reminders (pg_cron 'wh-session-reminders' every minute; wh_sessions.reminder_sent_at, re-armed when a session moves).
- Needs Edge Function secrets WA_TOKEN + WA_PHONE_ID (Meta WhatsApp Cloud API) and two approved Utility templates, wh_session_new and wh_session_reminder (text in wh-notify/index.ts).
- Team: WhatsApp number + "WhatsApp session alerts" on/off per person. Integrations: status and "Send WhatsApp test".

## v1.3 (owner, Sales and Marketing)
- Owner: Mukhtar (the first admin) is the owner. Only the owner makes or changes admins; the owner can't be demoted or removed (database trigger wh_members_guard).
- Teams: Operations, Technical, Sales, Marketing. Sales & Marketing pages are for those teams plus admins and ops admins (wh_in_growth).
- Sales (from the Sales weekly operating guide): Today (calls due, 24h first-contact rule, unpaid fees with 7/14-day escalation, WhatsApp templates), Lead log, Pipeline, monthly Targets, Weekly report (numbers fill themselves), Monday Actions.
- Marketing (from the Marketing guide): Overview (which channel brings paid students, cost per enquiry/enrolment, posts per week, 2 weeks ahead), Targets (enquiry target = enrolment target / conversion), Content calendar, Campaigns (Mukhtar approves briefs), Challenges & activities (before/during/after), Website log + monthly health check, Weekly report, Actions.
- One lead log for both teams, as the guides require. Migration workhub_v12_owner_sales_marketing.

## v1.2 (daily plan and report)
- Daily report page (G then R): plan the day's to-dos (quick-add today's sessions and due issues), tick them off, send an end-of-day report with achievements, blockers and hours.
- Managers (admin, ops admin) get a Team view: who sent, % of plan done, sessions held, blockers, a note and "Mark reviewed", a 2-week productivity heatmap and a team trend.
- Inbox: trainers get "Plan your day" and "Send today's report"; managers get "X sent their daily report" and blockers. Training dashboard shows 7-day report stats per trainer.
- Table wh_daily_reports (migration workhub_v11_daily_reports): own rows only, managers read all; only managers can set the note/review.

## v1.1 (look and trainers)
- Bolder design: always-dark gradient sidebar, gradient page icons, Aurora hero on Home with BlurText greeting and quick actions, split-screen login with Google first.
- More ReactBits: ClickSpark (click sparks app-wide), BlurText, Aurora on Home and Login, plus SpotlightCard, CountUp, GradientText, ShinyText.
- A person can be member/ops/admin and also a trainer (Team, edit person, "Also takes training sessions?").
- Trainers get a Google Calendar invite when a session is booked (email), update/cancel emails, and reminders 1 day (email) and 1 hour (popup) before. Works once the person booking has connected Google. Inbox also shows "New session".

## v1.0: polish and quality-of-life

- **Dark mode**: Light, Dark or Auto (follows the computer). In the user menu (bottom of the sidebar), or press Shift+D.
- **Inbox** (bell in the header): what needs you (overdue, due today/tomorrow, today's sessions, feedback to log) and new comments/changes on your issues.
- **Your day** on Home: today's sessions, workshops and issues in time order, with a ring for this week's progress.
- **Collapsible sidebar** with counts (my open issues, sessions waiting for feedback), user card with role.
- **Keyboard shortcuts**: `?` for the list, `G` then a letter to jump (G I = Issues, G S = Students, ...).
- A small celebration when an issue is moved to Done.
