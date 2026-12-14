-- ============================================================================
-- v1.5 / v2.1: Automations. "When this happens, do that", run inside the database.
-- Event rules fire from triggers on wh_tasks, wh_leads and wh_sessions.
-- Time rules (overdue, due soon, quiet leads, missing daily reports) run every 15 minutes.
-- Alerts are in-app only (wh_notifications, shown in the Inbox).
-- Safe to run more than once.
-- ============================================================================

create table if not exists public.wh_automations (
  id uuid primary key default gen_random_uuid(),
  name text not null default '',
  preset text,
  trigger text not null check (trigger in ('issue_created','issue_status','issue_overdue','issue_due_soon','lead_status','lead_stale','session_booked','daily_missing')),
  config jsonb not null default '{}'::jsonb,
  action text not null check (action in ('notify','set_status','assign','comment','create_task','close_subtasks')),
  params jsonb not null default '{}'::jsonb,
  enabled boolean not null default false,
  created_by uuid references public.wh_members(id) on delete set null,
  run_count integer not null default 0,
  last_run_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists wh_automations_preset on public.wh_automations (preset) where preset is not null;

create table if not exists public.wh_notifications (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.wh_members(id) on delete cascade,
  title text not null default '',
  body text not null default '',
  link text not null default '',
  automation_id uuid references public.wh_automations(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists wh_notifications_member on public.wh_notifications (member_id, created_at desc);

create table if not exists public.wh_automation_runs (
  id uuid primary key default gen_random_uuid(),
  automation_id uuid not null references public.wh_automations(id) on delete cascade,
  target_key text not null,
  created_at timestamptz not null default now(),
  unique (automation_id, target_key)
);

alter table public.wh_automations enable row level security;
alter table public.wh_notifications enable row level security;
alter table public.wh_automation_runs enable row level security;

drop policy if exists wh_automations_read on public.wh_automations;
create policy wh_automations_read on public.wh_automations for select to authenticated using (wh_is_member());
drop policy if exists wh_automations_write on public.wh_automations;
create policy wh_automations_write on public.wh_automations for all to authenticated using (wh_is_ops()) with check (wh_is_ops());

drop policy if exists wh_notifications_own on public.wh_notifications;
create policy wh_notifications_own on public.wh_notifications for select to authenticated using (member_id = (wh_me()).id);
drop policy if exists wh_notifications_clear on public.wh_notifications;
create policy wh_notifications_clear on public.wh_notifications for delete to authenticated using (member_id = (wh_me()).id);

drop policy if exists wh_automation_runs_read on public.wh_automation_runs;
create policy wh_automation_runs_read on public.wh_automation_runs for select to authenticated using (wh_is_ops());

-- Run counts and the author are set by the database, not the browser.
create or replace function public.wh_automations_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := (wh_me()).id; new.run_count := 0; new.last_run_at := null;
  else
    new.created_by := old.created_by; new.preset := old.preset;
    if coalesce(current_setting('wh.auto', true), 'off') <> 'on' then new.run_count := old.run_count; new.last_run_at := old.last_run_at; end if;
  end if;
  return new;
end $$;
drop trigger if exists wh_automations_guard on public.wh_automations;
create trigger wh_automations_guard before insert or update on public.wh_automations for each row execute function public.wh_automations_guard();

-- ---------------------------------------------------------------------------
-- Engine
-- ---------------------------------------------------------------------------
create or replace function public.wh_dubai_today() returns date
language sql stable set search_path = public as $$ select (now() at time zone 'Asia/Dubai')::date $$;

-- Fill {placeholders} in a message from the context.
create or replace function public.wh_auto_text(tpl text, ctx jsonb) returns text
language plpgsql immutable set search_path = public as $$
declare k text; v text; out text := coalesce(tpl, '');
begin
  for k, v in select * from jsonb_each_text(ctx) loop
    out := replace(out, '{' || k || '}', coalesce(v, ''));
  end loop;
  return out;
end $$;

-- Who a rule talks about: role words or a member id.
create or replace function public.wh_auto_people(who jsonb, ctx jsonb) returns setof uuid
language sql stable security definer set search_path = public as $$
  with w as (select jsonb_array_elements_text(coalesce(who, '[]'::jsonb)) as w)
  select distinct id from (
    select nullif(ctx ->> 'assignee_id', '')::uuid as id from w where w = 'assignee'
    union all select nullif(ctx ->> 'reporter_id', '')::uuid from w where w = 'reporter'
    union all select nullif(ctx ->> 'project_lead_id', '')::uuid from w where w = 'project_lead'
    union all select nullif(ctx ->> 'lead_owner_id', '')::uuid from w where w = 'lead_owner'
    union all select nullif(ctx ->> 'trainer_id', '')::uuid from w where w = 'trainer'
    union all select nullif(ctx ->> 'member_id', '')::uuid from w where w = 'person'
    union all select m.id from wh_members m, w where w = 'owner' and m.is_owner
    union all select m.id from wh_members m, w where w = 'managers' and m.access in ('admin', 'ops')
    union all select m.id from wh_members m, w where w ~ '^[0-9a-f-]{36}$' and m.id = w::uuid
  ) x where id is not null and exists (select 1 from wh_members where wh_members.id = x.id)
$$;

-- Run one rule against one record. key = once-only key for time rules (null for events).
create or replace function public.wh_auto_run(a public.wh_automations, ctx jsonb, key text) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  p jsonb := a.params;
  kind text := ctx ->> 'kind';
  rid uuid := nullif(ctx ->> 'id', '')::uuid;
  msg text; who uuid; proj uuid; prev text;
begin
  insert into wh_automation_runs (automation_id, target_key)
  values (a.id, coalesce(key, 'event:' || gen_random_uuid()))
  on conflict do nothing;
  if not found then return false; end if;

  prev := current_setting('wh.auto', true);
  perform set_config('wh.auto', 'on', true);   -- changes made here do not start other rules

  if a.action = 'notify' then
    msg := wh_auto_text(coalesce(nullif(p ->> 'message', ''), ctx ->> 'default_message'), ctx);
    insert into wh_notifications (member_id, title, body, link, automation_id)
    select x, msg, coalesce(ctx ->> 'detail', ''), coalesce(ctx ->> 'link', ''), a.id from wh_auto_people(p -> 'who', ctx) x;

  elsif a.action = 'set_status' and kind = 'task' then
    update wh_tasks set status = p ->> 'status' where id = rid and status is distinct from p ->> 'status';
  elsif a.action = 'set_status' and kind = 'lead' then
    update wh_leads set status = p ->> 'status' where id = rid and status is distinct from p ->> 'status';

  elsif a.action = 'assign' and kind = 'task' then
    who := coalesce((select x from wh_auto_people(jsonb_build_array(p ->> 'member'), ctx) x limit 1), null);
    if who is not null then update wh_tasks set assignee_id = who where id = rid and assignee_id is distinct from who; end if;

  elsif a.action = 'comment' and kind = 'task' then
    insert into wh_comments (task_id, body) values (rid, wh_auto_text(p ->> 'text', ctx));

  elsif a.action = 'close_subtasks' and kind = 'task' then
    update wh_tasks set status = 'Done' where parent_id = rid and type = 'Subtask' and status <> 'Done';

  elsif a.action = 'create_task' then
    proj := coalesce(nullif(p ->> 'project_id', '')::uuid, nullif(ctx ->> 'project_id', '')::uuid);
    if proj is not null and exists (select 1 from wh_projects where id = proj) then
      who := (select x from wh_auto_people(jsonb_build_array(coalesce(p ->> 'assignee', '')), ctx) x limit 1);
      insert into wh_tasks (project_id, title, assignee_id, due, type, status, priority, description)
      values (proj, left(wh_auto_text(coalesce(nullif(p ->> 'title', ''), 'Follow up: {title}'), ctx), 200), who,
              wh_dubai_today() + coalesce(nullif(p ->> 'due_days', '')::int, 1), 'Task', 'To do', 'Medium',
              'Created by the automation "' || a.name || '".');
    end if;
  end if;

  update wh_automations set run_count = run_count + 1, last_run_at = now() where id = a.id;
  perform set_config('wh.auto', coalesce(prev, 'off'), true);
  return true;
end $$;

-- What a rule knows about an issue, a lead, a session or a person.
create or replace function public.wh_auto_task_ctx(t public.wh_tasks) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'kind', 'task', 'id', t.id, 'title', t.title, 'status', t.status, 'type', t.type,
    'key', coalesce(p.key, '') || '-' || coalesce(t.number::text, ''), 'project', coalesce(p.name, ''),
    'project_id', t.project_id, 'assignee_id', t.assignee_id, 'reporter_id', t.reporter_id, 'project_lead_id', p.owner_id,
    'assignee', coalesce(m.name, 'Unassigned'), 'due', coalesce(to_char(t.due, 'Mon DD'), 'no date'),
    'link', '/issues?issue=' || t.id, 'detail', coalesce(p.key, '') || '-' || coalesce(t.number::text, '') || ', ' || coalesce(p.name, ''))
  from (select 1) one
  left join wh_projects p on p.id = t.project_id
  left join wh_members m on m.id = t.assignee_id
$$;

create or replace function public.wh_auto_lead_ctx(l public.wh_leads) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'kind', 'lead', 'id', l.id, 'title', coalesce(nullif(l.parent_name, ''), 'Lead'), 'parent', l.parent_name, 'student', l.student_name,
    'status', l.status, 'lead_owner_id', l.owner_id, 'program', coalesce(g.name, ''),
    'days', greatest(0, extract(day from now() - l.updated_at))::int,
    'link', '/sales?tab=leads', 'detail', concat_ws(', ', nullif(l.student_name, ''), nullif(g.name, ''), l.status))
  from (select 1) one left join wh_programs g on g.id = l.program_id
$$;

create or replace function public.wh_auto_session_ctx(s public.wh_sessions) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'kind', 'session', 'id', s.id, 'title', coalesce(st.name, 'Student'), 'student', coalesce(st.name, 'Student'),
    'trainer_id', s.trainer_id, 'trainer', coalesce(m.name, ''), 'date', to_char(s.date, 'Dy Mon DD'),
    'time', to_char(s.start_time, 'HH24:MI'), 'link', '/students/' || s.student_id,
    'detail', to_char(s.date, 'Dy Mon DD') || ', ' || to_char(s.start_time, 'HH24:MI') || coalesce(', ' || nullif(s.location, ''), ''))
  from (select 1) one
  left join wh_students st on st.id = s.student_id
  left join wh_members m on m.id = s.trainer_id
$$;

-- Event rules ---------------------------------------------------------------
create or replace function public.wh_auto_tasks_event() returns trigger
language plpgsql security definer set search_path = public as $$
declare a wh_automations; ctx jsonb; c jsonb;
begin
  if coalesce(current_setting('wh.auto', true), 'off') = 'on' then return new; end if;
  for a in select * from wh_automations where enabled and trigger in ('issue_created', 'issue_status') loop
    c := a.config;
    if a.trigger = 'issue_created' and tg_op <> 'INSERT' then continue; end if;
    if a.trigger = 'issue_status' and (tg_op <> 'UPDATE' or new.status is not distinct from old.status) then continue; end if;
    if a.trigger = 'issue_status' and coalesce(c ->> 'to', '') <> '' and new.status <> c ->> 'to' then continue; end if;
    if coalesce(c ->> 'project_id', '') <> '' and new.project_id::text <> c ->> 'project_id' then continue; end if;
    if coalesce(c ->> 'type', '') <> '' and new.type <> c ->> 'type' then continue; end if;
    ctx := wh_auto_task_ctx(new) || jsonb_build_object('default_message',
      case a.trigger when 'issue_created' then 'New issue: {title}' else '{title} moved to {status}' end);
    perform wh_auto_run(a, ctx, null);
  end loop;
  return new;
end $$;
drop trigger if exists wh_auto_tasks on public.wh_tasks;
create trigger wh_auto_tasks after insert or update of status on public.wh_tasks for each row execute function public.wh_auto_tasks_event();

create or replace function public.wh_auto_leads_event() returns trigger
language plpgsql security definer set search_path = public as $$
declare a wh_automations;
begin
  if coalesce(current_setting('wh.auto', true), 'off') = 'on' then return new; end if;
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then return new; end if;
  for a in select * from wh_automations where enabled and trigger = 'lead_status'
                                           and (coalesce(config ->> 'to', '') = '' or config ->> 'to' = new.status) loop
    perform wh_auto_run(a, wh_auto_lead_ctx(new) || jsonb_build_object('default_message', 'Lead {parent} is now {status}'), null);
  end loop;
  return new;
end $$;
drop trigger if exists wh_auto_leads on public.wh_leads;
create trigger wh_auto_leads after insert or update of status on public.wh_leads for each row execute function public.wh_auto_leads_event();

create or replace function public.wh_auto_sessions_event() returns trigger
language plpgsql security definer set search_path = public as $$
declare a wh_automations;
begin
  if coalesce(current_setting('wh.auto', true), 'off') = 'on' then return new; end if;
  for a in select * from wh_automations where enabled and trigger = 'session_booked' loop
    perform wh_auto_run(a, wh_auto_session_ctx(new) || jsonb_build_object('default_message', 'New session with {student}, {date} at {time}'), null);
  end loop;
  return new;
end $$;
drop trigger if exists wh_auto_sessions on public.wh_sessions;
create trigger wh_auto_sessions after insert on public.wh_sessions for each row execute function public.wh_auto_sessions_event();

-- Time rules ----------------------------------------------------------------
create or replace function public.wh_auto_tick() returns integer
language plpgsql security definer set search_path = public as $$
declare
  a wh_automations; t wh_tasks; l wh_leads; m wh_members;
  d0 date := wh_dubai_today();
  local_time time := (now() at time zone 'Asia/Dubai')::time;
  n integer := 0; days integer;
begin
  for a in select * from wh_automations where enabled and trigger in ('issue_overdue', 'issue_due_soon', 'lead_stale', 'daily_missing') loop
    days := coalesce(nullif(a.config ->> 'days', '')::int, case a.trigger when 'lead_stale' then 3 else 1 end);

    if a.trigger = 'issue_overdue' then
      for t in select * from wh_tasks where due < d0 and status <> 'Done' and type <> 'Epic'
                 and (coalesce(a.config ->> 'project_id', '') = '' or project_id::text = a.config ->> 'project_id') loop
        if wh_auto_run(a, wh_auto_task_ctx(t) || jsonb_build_object('default_message', 'Overdue: {title} was due {due}'), 'overdue:' || t.id || ':' || t.due) then n := n + 1; end if;
      end loop;

    elsif a.trigger = 'issue_due_soon' then
      for t in select * from wh_tasks where due = d0 + days and status <> 'Done' and type <> 'Epic'
                 and (coalesce(a.config ->> 'project_id', '') = '' or project_id::text = a.config ->> 'project_id') loop
        if wh_auto_run(a, wh_auto_task_ctx(t) || jsonb_build_object('default_message', 'Due {due}: {title}'), 'soon:' || t.id || ':' || t.due) then n := n + 1; end if;
      end loop;

    elsif a.trigger = 'lead_stale' then
      for l in select * from wh_leads where status = coalesce(nullif(a.config ->> 'status', ''), 'Contacted')
                 and updated_at < now() - make_interval(days => days) loop
        if wh_auto_run(a, wh_auto_lead_ctx(l) || jsonb_build_object('default_message', 'No update on {parent} for {days} days ({status})'),
                       'stale:' || l.id || ':' || extract(epoch from l.updated_at)::bigint) then n := n + 1; end if;
      end loop;

    elsif a.trigger = 'daily_missing' then
      continue when extract(isodow from d0) in (6, 7);   -- weekend is Saturday and Sunday
      continue when local_time < coalesce(nullif(a.config ->> 'time', ''), '20:00')::time;
      for m in select * from wh_members mm
                 where (coalesce(a.config ->> 'who', 'trainers') = 'everyone' or mm.access = 'trainer' or mm.is_trainer)
                   and not exists (select 1 from wh_daily_reports r where r.member_id = mm.id and r.date = d0 and r.submitted_at is not null) loop
        if wh_auto_run(a, jsonb_build_object('kind', 'person', 'id', m.id, 'member_id', m.id, 'title', m.name, 'name', m.name,
                                             'link', '/daily', 'detail', 'Daily report for ' || to_char(d0, 'Dy Mon DD'),
                                             'default_message', 'Daily report not sent yet: {name}'),
                       'daily:' || m.id || ':' || d0) then n := n + 1; end if;
      end loop;
    end if;
  end loop;
  delete from wh_automation_runs where created_at < now() - interval '90 days';
  delete from wh_notifications where created_at < now() - interval '60 days';
  return n;
end $$;
revoke execute on function public.wh_auto_tick() from public, anon, authenticated;

-- "Run checks now" button, for managers.
create or replace function public.wh_auto_run_now() returns integer
language plpgsql security definer set search_path = public as $$
begin
  if not wh_is_ops() then raise exception 'Only managers can run automations'; end if;
  return wh_auto_tick();
end $$;
revoke execute on function public.wh_auto_run_now() from public, anon;
grant execute on function public.wh_auto_run_now() to authenticated;

-- Internal helpers are not part of the API.
revoke execute on function public.wh_auto_run(public.wh_automations, jsonb, text) from public, anon, authenticated;
revoke execute on function public.wh_auto_people(jsonb, jsonb) from public, anon, authenticated;
revoke execute on function public.wh_auto_task_ctx(public.wh_tasks) from public, anon, authenticated;
revoke execute on function public.wh_auto_lead_ctx(public.wh_leads) from public, anon, authenticated;
revoke execute on function public.wh_auto_session_ctx(public.wh_sessions) from public, anon, authenticated;

-- Ready-made rules (off until a manager switches them on).
insert into public.wh_automations (preset, name, trigger, config, action, params) values
  ('overdue_notify', 'Overdue issue: tell the assignee and the project lead', 'issue_overdue', '{}', 'notify', '{"who":["assignee","project_lead"]}'),
  ('due_tomorrow', 'Due tomorrow: remind the assignee', 'issue_due_soon', '{"days":1}', 'notify', '{"who":["assignee"]}'),
  ('done_close_subtasks', 'Issue done: close its subtasks', 'issue_status', '{"to":"Done"}', 'close_subtasks', '{}'),
  ('done_tell_reporter', 'Issue done: tell the person who reported it', 'issue_status', '{"to":"Done"}', 'notify', '{"who":["reporter"],"message":"Done: {title}"}'),
  ('lead_quiet', 'Lead in Contacted for 3 days: nudge its owner', 'lead_stale', '{"status":"Contacted","days":3}', 'notify', '{"who":["lead_owner"],"message":"Follow up with {parent}: no update for {days} days"}'),
  ('session_booked', 'Session booked: tell the trainer', 'session_booked', '{}', 'notify', '{"who":["trainer"]}'),
  ('daily_missing', 'Daily report not sent by 8 PM: nudge the trainer', 'daily_missing', '{"time":"20:00","who":"trainers"}', 'notify', '{"who":["person"],"message":"Please send today''s daily report"}')
on conflict do nothing;

-- Live updates in the app.
do $$
declare t text;
begin
  foreach t in array array['wh_automations', 'wh_notifications'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- Every 15 minutes.
select cron.unschedule('wh-automations') where exists (select 1 from cron.job where jobname = 'wh-automations');
select cron.schedule('wh-automations', '*/15 * * * *', $$select public.wh_auto_tick()$$);
