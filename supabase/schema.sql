-- UWR WorkHub: database for Supabase.
-- Run in Supabase: SQL Editor -> New query -> paste everything -> Run. Safe to run again.
-- Every table is prefixed wh_, so this can live in its own project or next to UWR Leave
-- without touching any leave, staff or salary table.

create extension if not exists pgcrypto;

-- ---------- tables ----------
create table if not exists public.wh_members (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete set null,
  email text unique not null,
  name text not null,
  role text not null default '',
  team text not null default 'Technical' check (team in ('Operations','Technical')),
  access text not null default 'member' check (access in ('member','admin')),
  created_at timestamptz not null default now()
);

create table if not exists public.wh_projects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  client text not null default '',
  team text not null default 'Operations',
  status text not null default 'Planning',
  owner_id uuid references public.wh_members(id) on delete set null,
  start date,
  due date,
  description text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.wh_tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.wh_projects(id) on delete cascade,
  title text not null,
  assignee_id uuid references public.wh_members(id) on delete set null,
  status text not null default 'To do',
  priority text not null default 'Medium',
  due date,
  created_at timestamptz not null default now()
);

create table if not exists public.wh_trainings (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  location text not null default '',
  mode text not null default 'On-site',
  trainer_id uuid references public.wh_members(id) on delete set null,
  date date not null,
  time text not null default '',
  duration_hrs numeric not null default 0,
  participants int not null default 0,
  status text not null default 'Scheduled',
  notes text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.wh_content (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  type text not null default 'Lesson plan',
  stage text not null default 'Idea',
  owner_id uuid references public.wh_members(id) on delete set null,
  reviewer_id uuid references public.wh_members(id) on delete set null,
  due date,
  link text not null default '',
  created_at timestamptz not null default now()
);

-- ---------- who is calling ----------
-- A logged-in user belongs to WorkHub when their login email is on wh_members.
create or replace function public.wh_me() returns public.wh_members
language sql stable security definer set search_path = public as $$
  select m.* from wh_members m
  where m.user_id = auth.uid() or lower(m.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  order by (m.user_id = auth.uid()) desc nulls last
  limit 1
$$;

create or replace function public.wh_is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select (wh_me()).id is not null
$$;

create or replace function public.wh_is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((wh_me()).access = 'admin', false)
$$;

-- Status for the login screen: am I a member, and does WorkHub have an admin yet?
create or replace function public.wh_status() returns jsonb
language plpgsql security definer set search_path = public as $$
declare me wh_members;
begin
  me := wh_me();
  if me.id is not null and me.user_id is null then
    update wh_members set user_id = auth.uid() where id = me.id;
  end if;
  return jsonb_build_object(
    'member', me.id is not null,
    'has_admin', exists (select 1 from wh_members where access = 'admin')
  );
end $$;

-- The first person to log in, while WorkHub has no admin, becomes its admin.
create or replace function public.wh_bootstrap(p_name text, p_team text default 'Operations', p_role text default '')
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Please log in.'; end if;
  if exists (select 1 from wh_members where access = 'admin') then
    raise exception 'WorkHub already has an admin. Ask them to add you under Team.';
  end if;
  insert into wh_members (user_id, email, name, team, role, access)
  values (auth.uid(), lower(auth.jwt() ->> 'email'), left(trim(p_name), 60),
          case when p_team in ('Operations','Technical') then p_team else 'Operations' end,
          left(trim(coalesce(p_role, '')), 60), 'admin')
  on conflict (email) do update set access = 'admin', user_id = auth.uid();
end $$;

revoke all on function public.wh_bootstrap(text, text, text) from public, anon;
grant execute on function public.wh_bootstrap(text, text, text) to authenticated;
grant execute on function public.wh_status() to authenticated;

-- ---------- row level security ----------
alter table public.wh_members enable row level security;
alter table public.wh_projects enable row level security;
alter table public.wh_tasks enable row level security;
alter table public.wh_trainings enable row level security;
alter table public.wh_content enable row level security;

-- Members: every member can see the team; only admins add, edit or remove people.
drop policy if exists wh_members_read on public.wh_members;
create policy wh_members_read on public.wh_members for select to authenticated using (wh_is_member());
drop policy if exists wh_members_write on public.wh_members;
create policy wh_members_write on public.wh_members for all to authenticated using (wh_is_admin()) with check (wh_is_admin());

-- Work items: every member can read and change them.
do $$
declare t text;
begin
  foreach t in array array['wh_projects','wh_tasks','wh_trainings','wh_content'] loop
    execute format('drop policy if exists %I on public.%I', t || '_all', t);
    execute format('create policy %I on public.%I for all to authenticated using (wh_is_member()) with check (wh_is_member())', t || '_all', t);
  end loop;
end $$;

-- ---------- live updates ----------
do $$
declare t text;
begin
  foreach t in array array['wh_members','wh_projects','wh_tasks','wh_trainings','wh_content'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- =====================================================================
-- v2: issue tracking (keys, types, epics, comments, activity history)
-- =====================================================================
alter table public.wh_projects add column if not exists key text;
alter table public.wh_projects add column if not exists seq int not null default 0;

alter table public.wh_tasks add column if not exists number int;
alter table public.wh_tasks add column if not exists type text not null default 'Task';
alter table public.wh_tasks add column if not exists description text not null default '';
alter table public.wh_tasks add column if not exists start date;
alter table public.wh_tasks add column if not exists estimate numeric;
alter table public.wh_tasks add column if not exists labels text[] not null default '{}';
alter table public.wh_tasks add column if not exists parent_id uuid references public.wh_tasks(id) on delete set null;
alter table public.wh_tasks add column if not exists reporter_id uuid references public.wh_members(id) on delete set null;
alter table public.wh_tasks add column if not exists updated_at timestamptz not null default now();

-- Project keys: GRN, CAMP, ... made from the name when not given.
create or replace function public.wh_make_key(p_name text) returns text
language sql immutable as $$
  select left(upper(coalesce(nullif(regexp_replace(
    (select string_agg(left(w, 1), '') from regexp_split_to_table(trim(p_name), '\s+') w), '[^A-Za-z0-9]', '', 'g'), ''), 'PRJ')), 5)
$$;

create or replace function public.wh_projects_before() returns trigger
language plpgsql as $$
begin
  new.key := upper(regexp_replace(coalesce(nullif(trim(new.key), ''), wh_make_key(new.name)), '[^A-Za-z0-9]', '', 'g'));
  if length(new.key) < 2 then new.key := new.key || 'P'; end if;
  return new;
end $$;
drop trigger if exists wh_projects_before on public.wh_projects;
create trigger wh_projects_before before insert or update of key, name on public.wh_projects
  for each row execute function wh_projects_before();
update public.wh_projects set key = null where key is null; -- fills keys on existing projects

-- Issue numbers per project, plus reporter and updated_at.
create or replace function public.wh_tasks_before() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.project_id is distinct from old.project_id then
    update wh_projects set seq = seq + 1 where id = new.project_id returning seq into new.number;
  end if;
  if tg_op = 'INSERT' and new.reporter_id is null then new.reporter_id := (wh_me()).id; end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists wh_tasks_before on public.wh_tasks;
create trigger wh_tasks_before before insert or update on public.wh_tasks
  for each row execute function wh_tasks_before();

-- Number existing issues once.
do $$
declare r record;
begin
  for r in select id, project_id from public.wh_tasks where number is null order by created_at loop
    update public.wh_projects set seq = seq + 1 where id = r.project_id;
    update public.wh_tasks t set number = p.seq from public.wh_projects p where t.id = r.id and p.id = r.project_id;
  end loop;
end $$;

create table if not exists public.wh_comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.wh_tasks(id) on delete cascade,
  author_id uuid references public.wh_members(id) on delete set null,
  body text not null check (length(body) between 1 and 5000),
  created_at timestamptz not null default now()
);

create table if not exists public.wh_activity (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.wh_tasks(id) on delete cascade,
  actor_id uuid references public.wh_members(id) on delete set null,
  field text not null,
  old_value text,
  new_value text,
  created_at timestamptz not null default now()
);
create index if not exists wh_activity_task on public.wh_activity(task_id, created_at desc);
create index if not exists wh_comments_task on public.wh_comments(task_id, created_at);

-- Comments are always written as the person logged in.
create or replace function public.wh_comments_before() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then new.author_id := (wh_me()).id; end if;
  if tg_op = 'UPDATE' then new.author_id := old.author_id; new.task_id := old.task_id; end if;
  return new;
end $$;
drop trigger if exists wh_comments_before on public.wh_comments;
create trigger wh_comments_before before insert or update on public.wh_comments
  for each row execute function wh_comments_before();

-- History: written by the database on every change, never by the browser.
create or replace function public.wh_tasks_log() returns trigger
language plpgsql security definer set search_path = public as $$
declare me uuid := (wh_me()).id;
begin
  if tg_op = 'INSERT' then
    insert into wh_activity (task_id, actor_id, field, new_value) values (new.id, me, 'created', new.title);
    return new;
  end if;
  if new.status is distinct from old.status then insert into wh_activity (task_id, actor_id, field, old_value, new_value) values (new.id, me, 'status', old.status, new.status); end if;
  if new.assignee_id is distinct from old.assignee_id then insert into wh_activity (task_id, actor_id, field, old_value, new_value) values (new.id, me, 'assignee', old.assignee_id::text, new.assignee_id::text); end if;
  if new.priority is distinct from old.priority then insert into wh_activity (task_id, actor_id, field, old_value, new_value) values (new.id, me, 'priority', old.priority, new.priority); end if;
  if new.type is distinct from old.type then insert into wh_activity (task_id, actor_id, field, old_value, new_value) values (new.id, me, 'type', old.type, new.type); end if;
  if new.start is distinct from old.start then insert into wh_activity (task_id, actor_id, field, old_value, new_value) values (new.id, me, 'start', old.start::text, new.start::text); end if;
  if new.due is distinct from old.due then insert into wh_activity (task_id, actor_id, field, old_value, new_value) values (new.id, me, 'due', old.due::text, new.due::text); end if;
  if new.title is distinct from old.title then insert into wh_activity (task_id, actor_id, field, old_value, new_value) values (new.id, me, 'title', old.title, new.title); end if;
  if new.description is distinct from old.description then insert into wh_activity (task_id, actor_id, field) values (new.id, me, 'description'); end if;
  if new.parent_id is distinct from old.parent_id then insert into wh_activity (task_id, actor_id, field, old_value, new_value) values (new.id, me, 'epic', old.parent_id::text, new.parent_id::text); end if;
  return new;
end $$;
drop trigger if exists wh_tasks_log on public.wh_tasks;
create trigger wh_tasks_log after insert or update on public.wh_tasks
  for each row execute function wh_tasks_log();

alter table public.wh_comments enable row level security;
alter table public.wh_activity enable row level security;

drop policy if exists wh_comments_read on public.wh_comments;
create policy wh_comments_read on public.wh_comments for select to authenticated using (wh_is_member());
drop policy if exists wh_comments_add on public.wh_comments;
create policy wh_comments_add on public.wh_comments for insert to authenticated with check (wh_is_member());
drop policy if exists wh_comments_edit on public.wh_comments;
create policy wh_comments_edit on public.wh_comments for update to authenticated
  using (author_id = (wh_me()).id or wh_is_admin()) with check (wh_is_member());
drop policy if exists wh_comments_delete on public.wh_comments;
create policy wh_comments_delete on public.wh_comments for delete to authenticated using (author_id = (wh_me()).id or wh_is_admin());

drop policy if exists wh_activity_read on public.wh_activity;
create policy wh_activity_read on public.wh_activity for select to authenticated using (wh_is_member());
-- no insert/update/delete policies: only the trigger above writes history.

do $$
declare t text;
begin
  foreach t in array array['wh_comments','wh_activity'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ---------- hardening: only logged-in users call helpers; trigger functions are not callable ----------
alter function public.wh_make_key(text) set search_path = public;
alter function public.wh_projects_before() set search_path = public;
revoke execute on function public.wh_me(), public.wh_is_member(), public.wh_is_admin(), public.wh_status(),
  public.wh_bootstrap(text, text, text), public.wh_make_key(text) from public, anon;
grant execute on function public.wh_me(), public.wh_is_member(), public.wh_is_admin(), public.wh_status(),
  public.wh_bootstrap(text, text, text) to authenticated;
revoke execute on function public.wh_projects_before(), public.wh_tasks_before(), public.wh_comments_before(), public.wh_tasks_log()
  from public, anon, authenticated;

-- =====================================================================
-- v3: subtasks (type = 'Subtask', parent_id = the parent issue)
-- Deleting an issue deletes its subtasks; epics just lose their link.
-- =====================================================================
create or replace function public.wh_tasks_delete_subtasks() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from wh_tasks where parent_id = old.id and type = 'Subtask';
  return old;
end $$;
drop trigger if exists wh_tasks_delete_subtasks on public.wh_tasks;
create trigger wh_tasks_delete_subtasks before delete on public.wh_tasks
  for each row execute function wh_tasks_delete_subtasks();
revoke execute on function public.wh_tasks_delete_subtasks() from public, anon, authenticated;
create index if not exists wh_tasks_parent on public.wh_tasks(parent_id);

-- =====================================================================
-- v4: integrations
--   * calendar feed tokens (Google Calendar subscribes to a private link)
--   * attachments on issues: Drive/web links and uploaded files (bucket wh-files)
--   * contact settings for alerts (phone, email/WhatsApp on or off)
-- =====================================================================
alter table public.wh_members add column if not exists phone text not null default '';
alter table public.wh_members add column if not exists notify_email boolean not null default true;
alter table public.wh_members add column if not exists notify_whatsapp boolean not null default false;

-- Private calendar links. Nobody reads this table directly: the functions below hand
-- each person only their own token, and the wh-ical edge function checks it.
create table if not exists public.wh_calendar_tokens (
  member_id uuid primary key references public.wh_members(id) on delete cascade,
  token text not null unique default encode(extensions.gen_random_bytes(18), 'hex'),
  created_at timestamptz not null default now()
);
alter table public.wh_calendar_tokens enable row level security;

create or replace function public.wh_calendar_token(p_reset boolean default false) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := (wh_me()).id; t text;
begin
  if me is null then raise exception 'Not a WorkHub member.'; end if;
  if p_reset then delete from wh_calendar_tokens where member_id = me; end if;
  insert into wh_calendar_tokens (member_id) values (me) on conflict (member_id) do nothing;
  select token into t from wh_calendar_tokens where member_id = me;
  return t;
end $$;
revoke execute on function public.wh_calendar_token(boolean) from public, anon;
grant execute on function public.wh_calendar_token(boolean) to authenticated;

create table if not exists public.wh_attachments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.wh_tasks(id) on delete cascade,
  kind text not null default 'link' check (kind in ('link','file')),
  name text not null check (length(name) between 1 and 300),
  url text not null default '',
  path text not null default '',
  size bigint not null default 0,
  mime text not null default '',
  author_id uuid references public.wh_members(id) on delete set null,
  created_at timestamptz not null default now(),
  check (kind = 'file' or url ~* '^https?://')
);
create index if not exists wh_attachments_task on public.wh_attachments(task_id, created_at);

create or replace function public.wh_attachments_before() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then new.author_id := (wh_me()).id; end if;
  if tg_op = 'UPDATE' then new.author_id := old.author_id; new.task_id := old.task_id; new.path := old.path; end if;
  return new;
end $$;
drop trigger if exists wh_attachments_before on public.wh_attachments;
create trigger wh_attachments_before before insert or update on public.wh_attachments
  for each row execute function wh_attachments_before();
revoke execute on function public.wh_attachments_before() from public, anon, authenticated;

alter table public.wh_attachments enable row level security;
drop policy if exists wh_attachments_read on public.wh_attachments;
create policy wh_attachments_read on public.wh_attachments for select to authenticated using (wh_is_member());
drop policy if exists wh_attachments_add on public.wh_attachments;
create policy wh_attachments_add on public.wh_attachments for insert to authenticated with check (wh_is_member());
drop policy if exists wh_attachments_edit on public.wh_attachments;
create policy wh_attachments_edit on public.wh_attachments for update to authenticated
  using (author_id = (wh_me()).id or wh_is_admin()) with check (wh_is_member());
drop policy if exists wh_attachments_delete on public.wh_attachments;
create policy wh_attachments_delete on public.wh_attachments for delete to authenticated
  using (author_id = (wh_me()).id or wh_is_admin());

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'wh_attachments') then
    alter publication supabase_realtime add table public.wh_attachments;
  end if;
end $$;

-- Private file bucket (50 MB per file). Only WorkHub members can read or upload.
insert into storage.buckets (id, name, public, file_size_limit)
values ('wh-files', 'wh-files', false, 52428800)
on conflict (id) do nothing;

drop policy if exists wh_files_read on storage.objects;
create policy wh_files_read on storage.objects for select to authenticated
  using (bucket_id = 'wh-files' and public.wh_is_member());
drop policy if exists wh_files_add on storage.objects;
create policy wh_files_add on storage.objects for insert to authenticated
  with check (bucket_id = 'wh-files' and public.wh_is_member());
drop policy if exists wh_files_delete on storage.objects;
create policy wh_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'wh-files' and public.wh_is_member()
         and (owner_id = auth.uid()::text or public.wh_is_admin()));

-- =====================================================================
-- v5: alerts (email digest + WhatsApp). The wh-notify edge function sends them.
--   * wh_settings holds a private secret the database uses to call wh-notify (no one can read it via the API)
--   * pg_cron runs the digest at 07:00 Dubai time, Monday to Friday
--   * a trigger asks wh-notify to WhatsApp someone when an issue is assigned to them
-- =====================================================================
create extension if not exists pg_net;
create extension if not exists pg_cron;

create table if not exists public.wh_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);
alter table public.wh_settings enable row level security; -- no policies: only the server reads it
insert into public.wh_settings (key, value) values ('cron_secret', encode(extensions.gen_random_bytes(24), 'hex'))
on conflict (key) do nothing;
insert into public.wh_settings (key, value) values ('notify_url', 'https://aeymjfdezcaqthyruxuw.supabase.co/functions/v1/wh-notify')
on conflict (key) do nothing;

create or replace function public.wh_call_notify(p_body jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare u text; s text;
begin
  select value into u from wh_settings where key = 'notify_url';
  select value into s from wh_settings where key = 'cron_secret';
  if u is null or s is null then return; end if;
  perform net.http_post(url := u, body := p_body,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-wh-cron', s), timeout_milliseconds := 20000);
end $$;
revoke execute on function public.wh_call_notify(jsonb) from public, anon, authenticated;

create or replace function public.wh_tasks_notify() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.assignee_id is not null
     and (tg_op = 'INSERT' or new.assignee_id is distinct from old.assignee_id)
     and new.assignee_id is distinct from (wh_me()).id
     and new.status <> 'Done' then
    perform wh_call_notify(jsonb_build_object('job', 'assigned', 'task_id', new.id));
  end if;
  return new;
end $$;
revoke execute on function public.wh_tasks_notify() from public, anon, authenticated;
drop trigger if exists wh_tasks_notify on public.wh_tasks;
create trigger wh_tasks_notify after insert or update of assignee_id on public.wh_tasks
  for each row execute function wh_tasks_notify();

-- 03:00 UTC = 07:00 in Dubai.
select cron.unschedule(jobid) from cron.job where jobname = 'wh-daily-digest';
select cron.schedule('wh-daily-digest', '0 3 * * 1-5', $$select public.wh_call_notify('{"job":"digest"}'::jsonb)$$);

-- =====================================================================
-- v6: roles, project leads, trainer availability
--   access: member | trainer | ops (operations admin) | admin
--   A project's lead (owner_id) adds its issues; admins and ops admins can too.
--   The assignee of an issue can add subtasks to it. Everyone can comment and update.
-- =====================================================================
alter table public.wh_members drop constraint if exists wh_members_access_check;
alter table public.wh_members add constraint wh_members_access_check check (access in ('member','trainer','ops','admin'));

create or replace function public.wh_is_ops() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((wh_me()).access in ('ops','admin'), false)
$$;
revoke execute on function public.wh_is_ops() from public, anon;
grant execute on function public.wh_is_ops() to authenticated;

create or replace function public.wh_can_add_issue(p_project uuid, p_parent uuid, p_type text) returns boolean
language sql stable security definer set search_path = public as $$
  select wh_is_member() and (
    wh_is_ops()
    or exists (select 1 from wh_projects p where p.id = p_project and (p.owner_id is null or p.owner_id = (wh_me()).id))
    or (p_type = 'Subtask' and exists (select 1 from wh_tasks t where t.id = p_parent and t.assignee_id = (wh_me()).id))
  )
$$;
revoke execute on function public.wh_can_add_issue(uuid, uuid, text) from public, anon;
grant execute on function public.wh_can_add_issue(uuid, uuid, text) to authenticated;

-- Projects: ops admins and admins create and delete; the lead can edit their project.
drop policy if exists wh_projects_all on public.wh_projects;
drop policy if exists wh_projects_read on public.wh_projects;
create policy wh_projects_read on public.wh_projects for select to authenticated using (wh_is_member());
drop policy if exists wh_projects_add on public.wh_projects;
create policy wh_projects_add on public.wh_projects for insert to authenticated with check (wh_is_ops());
drop policy if exists wh_projects_edit on public.wh_projects;
create policy wh_projects_edit on public.wh_projects for update to authenticated
  using (wh_is_ops() or owner_id = (wh_me()).id) with check (wh_is_member());
drop policy if exists wh_projects_delete on public.wh_projects;
create policy wh_projects_delete on public.wh_projects for delete to authenticated using (wh_is_ops());

-- Issues: read and update for every member; add per wh_can_add_issue; delete by ops, the lead or the reporter.
drop policy if exists wh_tasks_all on public.wh_tasks;
drop policy if exists wh_tasks_read on public.wh_tasks;
create policy wh_tasks_read on public.wh_tasks for select to authenticated using (wh_is_member());
drop policy if exists wh_tasks_add on public.wh_tasks;
create policy wh_tasks_add on public.wh_tasks for insert to authenticated with check (wh_can_add_issue(project_id, parent_id, type));
drop policy if exists wh_tasks_edit on public.wh_tasks;
create policy wh_tasks_edit on public.wh_tasks for update to authenticated using (wh_is_member()) with check (wh_is_member());
drop policy if exists wh_tasks_delete on public.wh_tasks;
create policy wh_tasks_delete on public.wh_tasks for delete to authenticated using (
  wh_is_ops() or reporter_id = (wh_me()).id
  or exists (select 1 from wh_projects p where p.id = project_id and p.owner_id = (wh_me()).id));

-- Weekly availability: one row per free time range. week_start is the Monday; day 0 = Monday.
create table if not exists public.wh_availability (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.wh_members(id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  day smallint not null check (day between 0 and 6),
  start_time time not null,
  end_time time not null check (end_time > start_time),
  note text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists wh_availability_week on public.wh_availability(week_start, member_id);
alter table public.wh_availability enable row level security;
drop policy if exists wh_availability_read on public.wh_availability;
create policy wh_availability_read on public.wh_availability for select to authenticated using (wh_is_member());
drop policy if exists wh_availability_write on public.wh_availability;
create policy wh_availability_write on public.wh_availability for all to authenticated
  using (member_id = (wh_me()).id or wh_is_ops()) with check (member_id = (wh_me()).id or wh_is_ops());
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'wh_availability') then
    alter publication supabase_realtime add table public.wh_availability;
  end if;
end $$;

-- =====================================================================
-- v7: students, courses, enrolments and sessions (personal data: locked down)
--   Admins and ops admins see and manage every student.
--   A trainer sees only students they are enrolled to teach, and only their own sessions.
--   Trainers can log attendance and feedback on their sessions but can't move or reassign them.
-- =====================================================================
create table if not exists public.wh_courses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  level text not null default '',
  sessions_planned int not null default 12 check (sessions_planned between 1 and 500),
  skills text[] not null default array['Building','Coding','Problem solving','Teamwork','Creativity'],
  description text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.wh_students (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  school text not null default '',
  grade text not null default '',
  class_name text not null default '',
  guardian_name text not null default '',
  guardian_phone text not null default '',
  guardian_email text not null default '',
  status text not null default 'Active' check (status in ('Active','Paused','Completed','Left')),
  notes text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.wh_enrolments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.wh_students(id) on delete cascade,
  course_id uuid not null references public.wh_courses(id) on delete restrict,
  trainer_id uuid references public.wh_members(id) on delete set null,
  sessions_planned int not null default 12 check (sessions_planned between 1 and 500),
  start_date date,
  status text not null default 'Active' check (status in ('Active','Paused','Completed','Cancelled')),
  created_at timestamptz not null default now()
);
create index if not exists wh_enrolments_student on public.wh_enrolments(student_id);
create index if not exists wh_enrolments_trainer on public.wh_enrolments(trainer_id);

create table if not exists public.wh_sessions (
  id uuid primary key default gen_random_uuid(),
  enrolment_id uuid not null references public.wh_enrolments(id) on delete cascade,
  student_id uuid not null references public.wh_students(id) on delete cascade,
  trainer_id uuid references public.wh_members(id) on delete set null,
  date date not null,
  start_time time not null,
  end_time time not null check (end_time > start_time),
  location text not null default '',
  status text not null default 'Scheduled' check (status in ('Scheduled','Completed','Missed','Cancelled')),
  attendance text not null default '' check (attendance in ('','Present','Late','Absent')),
  topics text not null default '',
  ratings jsonb not null default '{}'::jsonb,
  feedback text not null default '',
  homework text not null default '',
  feedback_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists wh_sessions_trainer_date on public.wh_sessions(trainer_id, date);
create index if not exists wh_sessions_student on public.wh_sessions(student_id, date);

-- Who may see a student: ops/admins, or a trainer on one of the student's enrolments.
create or replace function public.wh_can_see_student(p_student uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select wh_is_ops() or exists (select 1 from wh_enrolments e where e.student_id = p_student and e.trainer_id = (wh_me()).id and (wh_me()).id is not null)
$$;
revoke execute on function public.wh_can_see_student(uuid) from public, anon;
grant execute on function public.wh_can_see_student(uuid) to authenticated;

-- Sessions: keep student/trainer in step with the enrolment, stop trainers moving sessions, block double booking.
create or replace function public.wh_sessions_before() returns trigger
language plpgsql security definer set search_path = public as $$
declare e wh_enrolments;
begin
  if tg_op = 'UPDATE' and not wh_is_ops() then
    new.enrolment_id := old.enrolment_id; new.student_id := old.student_id; new.trainer_id := old.trainer_id;
    new.date := old.date; new.start_time := old.start_time; new.end_time := old.end_time;
  end if;
  select * into e from wh_enrolments where id = new.enrolment_id;
  new.student_id := e.student_id;
  if new.trainer_id is null then new.trainer_id := e.trainer_id; end if;
  if new.feedback is distinct from coalesce(case when tg_op = 'UPDATE' then old.feedback end, '') and new.feedback <> '' then new.feedback_at := now(); end if;
  if new.status in ('Scheduled','Completed') and new.trainer_id is not null and exists (
    select 1 from wh_sessions s
    where s.trainer_id = new.trainer_id and s.date = new.date and s.id <> new.id and s.status in ('Scheduled','Completed')
      and s.start_time < new.end_time and new.start_time < s.end_time
  ) then
    raise exception 'This trainer already has a session at that time.';
  end if;
  return new;
end $$;
revoke execute on function public.wh_sessions_before() from public, anon, authenticated;
drop trigger if exists wh_sessions_before on public.wh_sessions;
create trigger wh_sessions_before before insert or update on public.wh_sessions
  for each row execute function wh_sessions_before();

alter table public.wh_courses enable row level security;
alter table public.wh_students enable row level security;
alter table public.wh_enrolments enable row level security;
alter table public.wh_sessions enable row level security;

drop policy if exists wh_courses_read on public.wh_courses;
create policy wh_courses_read on public.wh_courses for select to authenticated using (wh_is_member());
drop policy if exists wh_courses_write on public.wh_courses;
create policy wh_courses_write on public.wh_courses for all to authenticated using (wh_is_ops()) with check (wh_is_ops());

drop policy if exists wh_students_read on public.wh_students;
create policy wh_students_read on public.wh_students for select to authenticated using (wh_can_see_student(id));
drop policy if exists wh_students_write on public.wh_students;
create policy wh_students_write on public.wh_students for all to authenticated using (wh_is_ops()) with check (wh_is_ops());

drop policy if exists wh_enrolments_read on public.wh_enrolments;
create policy wh_enrolments_read on public.wh_enrolments for select to authenticated
  using (wh_is_ops() or (trainer_id = (wh_me()).id and wh_is_member()));
drop policy if exists wh_enrolments_write on public.wh_enrolments;
create policy wh_enrolments_write on public.wh_enrolments for all to authenticated using (wh_is_ops()) with check (wh_is_ops());

drop policy if exists wh_sessions_read on public.wh_sessions;
create policy wh_sessions_read on public.wh_sessions for select to authenticated
  using (wh_is_ops() or (trainer_id = (wh_me()).id and wh_is_member()));
drop policy if exists wh_sessions_add on public.wh_sessions;
create policy wh_sessions_add on public.wh_sessions for insert to authenticated with check (wh_is_ops());
drop policy if exists wh_sessions_edit on public.wh_sessions;
create policy wh_sessions_edit on public.wh_sessions for update to authenticated
  using (wh_is_ops() or (trainer_id = (wh_me()).id and wh_is_member())) with check (wh_is_member());
drop policy if exists wh_sessions_delete on public.wh_sessions;
create policy wh_sessions_delete on public.wh_sessions for delete to authenticated using (wh_is_ops());

do $$
declare t text;
begin
  foreach t in array array['wh_courses','wh_students','wh_enrolments','wh_sessions'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- =====================================================================
-- v8: parent share links for student reports
--   A private link per student (the wh-report edge function serves a read-only report for it).
--   Only someone who can see the student (ops, admin, the student's trainer) can make or reset it.
-- =====================================================================
create table if not exists public.wh_report_links (
  student_id uuid primary key references public.wh_students(id) on delete cascade,
  token text not null unique default encode(extensions.gen_random_bytes(18), 'hex'),
  created_by uuid references public.wh_members(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.wh_report_links enable row level security; -- no policies: only the function below and the edge function touch it

create or replace function public.wh_report_link(p_student uuid, p_reset boolean default false) returns text
language plpgsql security definer set search_path = public as $$
declare t text;
begin
  if not wh_can_see_student(p_student) then raise exception 'Not allowed.'; end if;
  if p_reset then delete from wh_report_links where student_id = p_student; end if;
  insert into wh_report_links (student_id, created_by) values (p_student, (wh_me()).id) on conflict (student_id) do nothing;
  select token into t from wh_report_links where student_id = p_student;
  return t;
end $$;
revoke execute on function public.wh_report_link(uuid, boolean) from public, anon;
grant execute on function public.wh_report_link(uuid, boolean) to authenticated;

-- =====================================================================
-- v9: Google Calendar and Drive (edge function wh-google)
--   Each person connects their Google account once; the refresh token is kept here, readable only by the server.
--   Booking, moving or cancelling a session updates the trainer's own Google Calendar.
--   Adding a student creates a Drive folder, shared with the student's trainers.
-- =====================================================================
create table if not exists public.wh_google_tokens (
  member_id uuid primary key references public.wh_members(id) on delete cascade,
  refresh_token text not null,
  google_email text not null default '',
  root_folder_id text not null default '',
  connected_at timestamptz not null default now()
);
alter table public.wh_google_tokens enable row level security; -- no policies: server only

alter table public.wh_sessions add column if not exists google_event_id text not null default '';
alter table public.wh_students add column if not exists drive_folder_id text not null default '';
alter table public.wh_students add column if not exists drive_folder_url text not null default '';
alter table public.wh_students add column if not exists drive_owner_id uuid references public.wh_members(id) on delete set null;

-- Who has connected Google (ids only), for the UI.
create or replace function public.wh_google_connected() returns setof uuid
language sql stable security definer set search_path = public as $$
  select member_id from wh_google_tokens where wh_is_member()
$$;
revoke execute on function public.wh_google_connected() from public, anon;
grant execute on function public.wh_google_connected() to authenticated;

insert into public.wh_settings (key, value) values ('google_url', 'https://aeymjfdezcaqthyruxuw.supabase.co/functions/v1/wh-google')
on conflict (key) do nothing;

create or replace function public.wh_call_google(p_body jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare u text; s text;
begin
  select value into u from wh_settings where key = 'google_url';
  select value into s from wh_settings where key = 'cron_secret';
  if u is null or s is null or not exists (select 1 from wh_google_tokens) then return; end if;
  perform net.http_post(url := u, body := p_body,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-wh-cron', s), timeout_milliseconds := 20000);
end $$;
revoke execute on function public.wh_call_google(jsonb) from public, anon, authenticated;

create or replace function public.wh_sessions_google() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if old.google_event_id <> '' then perform wh_call_google(jsonb_build_object('job', 'session_delete', 'trainer_id', old.trainer_id, 'event_id', old.google_event_id)); end if;
    return old;
  end if;
  if tg_op = 'UPDATE' and old.trainer_id is distinct from new.trainer_id and old.google_event_id <> '' then
    perform wh_call_google(jsonb_build_object('job', 'session_delete', 'trainer_id', old.trainer_id, 'event_id', old.google_event_id, 'session_id', new.id));
  end if;
  perform wh_call_google(jsonb_build_object('job', 'session_upsert', 'session_id', new.id));
  return new;
end $$;
revoke execute on function public.wh_sessions_google() from public, anon, authenticated;
drop trigger if exists wh_sessions_google on public.wh_sessions;
create trigger wh_sessions_google after insert or delete or update of date, start_time, end_time, status, trainer_id, location on public.wh_sessions
  for each row execute function wh_sessions_google();

create or replace function public.wh_students_google() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform wh_call_google(jsonb_build_object('job', 'student_folder', 'student_id', new.id, 'member_id', (wh_me()).id));
  return new;
end $$;
revoke execute on function public.wh_students_google() from public, anon, authenticated;
drop trigger if exists wh_students_google on public.wh_students;
create trigger wh_students_google after insert on public.wh_students
  for each row execute function wh_students_google();

create or replace function public.wh_enrolments_google() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.trainer_id is not null and (tg_op = 'INSERT' or new.trainer_id is distinct from old.trainer_id) then
    perform wh_call_google(jsonb_build_object('job', 'share_folder', 'enrolment_id', new.id));
  end if;
  return new;
end $$;
revoke execute on function public.wh_enrolments_google() from public, anon, authenticated;
drop trigger if exists wh_enrolments_google on public.wh_enrolments;
create trigger wh_enrolments_google after insert or update of trainer_id on public.wh_enrolments
  for each row execute function wh_enrolments_google();

-- =====================================================================
-- v10: people can be a trainer as well as member / ops / admin; session events are owned by the
--      scheduler's Google account and the trainer is invited (Google emails the invite, changes,
--      cancellations, and the trainer's phone reminds them).
-- =====================================================================
alter table public.wh_members add column if not exists is_trainer boolean not null default false;
alter table public.wh_sessions add column if not exists google_owner_id uuid references public.wh_members(id) on delete set null;

create or replace function public.wh_sessions_google() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if old.google_event_id <> '' then
      perform wh_call_google(jsonb_build_object('job', 'session_delete', 'owner_id', old.google_owner_id, 'trainer_id', old.trainer_id, 'event_id', old.google_event_id));
    end if;
    return old;
  end if;
  perform wh_call_google(jsonb_build_object('job', 'session_upsert', 'session_id', new.id, 'member_id', (wh_me()).id));
  return new;
end $$;
revoke execute on function public.wh_sessions_google() from public, anon, authenticated;

-- =====================================================================
-- v11: daily plan and report (to-dos for the day, what got done, blockers)
--   Everyone writes their own. Admins and ops admins (managers) read everyone's
--   and can add a manager note / mark it reviewed. Others see only their own.
-- =====================================================================
create table if not exists public.wh_daily_reports (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.wh_members(id) on delete cascade,
  date date not null,
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array'),
  summary text not null default '',
  blockers text not null default '',
  hours numeric(4,1) check (hours is null or (hours >= 0 and hours <= 24)),
  submitted_at timestamptz,
  manager_note text not null default '',
  reviewer_id uuid references public.wh_members(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (member_id, date)
);
create index if not exists wh_daily_reports_date on public.wh_daily_reports(date);
alter table public.wh_daily_reports enable row level security;
drop policy if exists wh_daily_read on public.wh_daily_reports;
create policy wh_daily_read on public.wh_daily_reports for select to authenticated
  using (member_id = (wh_me()).id or wh_is_ops());
drop policy if exists wh_daily_insert on public.wh_daily_reports;
create policy wh_daily_insert on public.wh_daily_reports for insert to authenticated
  with check (member_id = (wh_me()).id);
drop policy if exists wh_daily_update on public.wh_daily_reports;
create policy wh_daily_update on public.wh_daily_reports for update to authenticated
  using (member_id = (wh_me()).id or wh_is_ops()) with check (member_id = (wh_me()).id or wh_is_ops());
drop policy if exists wh_daily_delete on public.wh_daily_reports;
create policy wh_daily_delete on public.wh_daily_reports for delete to authenticated
  using (member_id = (wh_me()).id or wh_is_ops());

-- Only managers set the manager note and review; nobody moves a report to someone else.
create or replace function public.wh_daily_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' then
    new.member_id := old.member_id;
    new.date := old.date;
  end if;
  if not wh_is_ops() then
    if tg_op = 'INSERT' then
      new.manager_note := ''; new.reviewer_id := null; new.reviewed_at := null;
    else
      new.manager_note := old.manager_note; new.reviewer_id := old.reviewer_id; new.reviewed_at := old.reviewed_at;
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.wh_daily_guard() from public, anon, authenticated;
drop trigger if exists wh_daily_guard on public.wh_daily_reports;
create trigger wh_daily_guard before insert or update on public.wh_daily_reports
  for each row execute function public.wh_daily_guard();

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'wh_daily_reports') then
    alter publication supabase_realtime add table public.wh_daily_reports;
  end if;
end $$;

-- =====================================================================
-- v12: owner + Sales & Marketing
--   Owner: one person (Mukhtar) who alone can make or change admins, and who can't be removed.
--   Sales & Marketing: programs, lead log, monthly targets, campaigns, content calendar,
--   challenges & activities, website log, weekly team reports and Monday actions.
--   Visible to the Sales and Marketing teams plus admins and ops admins.
-- =====================================================================
alter table public.wh_members drop constraint if exists wh_members_team_check;
alter table public.wh_members add constraint wh_members_team_check check (team in ('Operations','Technical','Sales','Marketing'));
alter table public.wh_members add column if not exists is_owner boolean not null default false;
create unique index if not exists wh_members_one_owner on public.wh_members(is_owner) where is_owner;

create or replace function public.wh_is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((wh_me()).is_owner, false)
$$;
revoke execute on function public.wh_is_owner() from public, anon;
grant execute on function public.wh_is_owner() to authenticated;

-- Only the owner makes or changes admins; nobody can demote or delete the owner.
create or replace function public.wh_members_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare owner boolean := wh_is_owner();
begin
  if auth.uid() is null then return coalesce(new, old); end if; -- migrations and server jobs
  if tg_op = 'DELETE' then
    if old.is_owner then raise exception 'The owner can''t be removed.'; end if;
    if old.access = 'admin' and not owner then raise exception 'Only the owner can remove an admin.'; end if;
    return old;
  end if;
  if tg_op = 'INSERT' then
    if new.is_owner then raise exception 'There is already an owner.'; end if;
    if new.access = 'admin' and not owner and exists (select 1 from wh_members where is_owner) then raise exception 'Only the owner can make someone an admin.'; end if;
    return new;
  end if;
  if new.is_owner is distinct from old.is_owner then raise exception 'Ownership can''t be changed here.'; end if;
  if old.is_owner and new.access <> 'admin' then raise exception 'The owner always stays admin.'; end if;
  if (old.access = 'admin' or new.access = 'admin') and new.access is distinct from old.access and not owner then
    raise exception 'Only the owner can make or change admins.';
  end if;
  return new;
end $$;
revoke execute on function public.wh_members_guard() from public, anon, authenticated;
drop trigger if exists wh_members_guard on public.wh_members;
create trigger wh_members_guard before insert or update or delete on public.wh_members
  for each row execute function public.wh_members_guard();

-- The first admin (who set WorkHub up) is the owner.
update public.wh_members set is_owner = true
where id = (select id from public.wh_members where access = 'admin' order by created_at limit 1)
  and not exists (select 1 from public.wh_members where is_owner);

-- Who can use Sales & Marketing
create or replace function public.wh_in_growth() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((wh_me()).access in ('ops','admin') or (wh_me()).team in ('Sales','Marketing'), false)
$$;
revoke execute on function public.wh_in_growth() from public, anon;
grant execute on function public.wh_in_growth() to authenticated;

create table if not exists public.wh_programs (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  active boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now()
);
insert into public.wh_programs (name, sort) values
  ('FTC / competition coaching', 1), ('Earth Prize / Conrad training', 2), ('Weekend robotics classes', 3),
  ('Holiday camp', 4), ('F1 in Schools / STEM Racing', 5), ('Other', 9)
on conflict (name) do nothing;

create table if not exists public.wh_campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  program_id uuid references public.wh_programs(id) on delete set null,
  start_date date, end_date date,
  channels text not null default '',
  budget numeric(10,2) not null default 0,
  spent numeric(10,2) not null default 0,
  notes text not null default '',
  approved boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.wh_leads (
  id uuid primary key default gen_random_uuid(),
  enquiry_date date not null default current_date,
  parent_name text not null default '',
  student_name text not null default '',
  grade text not null default '',
  phone text not null default '',
  program_id uuid references public.wh_programs(id) on delete set null,
  source text not null default 'Other',
  campaign_id uuid references public.wh_campaigns(id) on delete set null,
  owner_id uuid references public.wh_members(id) on delete set null,
  status text not null default 'New' check (status in ('New','Contacted','Trial booked','Trial done','Follow-up','Enrolled - unpaid','Paid','Active','Lost')),
  trial_date date,
  next_follow_up date,
  closed_date date,
  fee numeric(10,2),
  reason_lost text not null default '',
  notes text not null default '',
  first_contact_at timestamptz,
  unpaid_since date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists wh_leads_status on public.wh_leads(status, next_follow_up);
create index if not exists wh_leads_dates on public.wh_leads(enquiry_date, closed_date);

-- Lead bookkeeping: first contact time, closed date (decides the month it counts in), unpaid since.
create or replace function public.wh_leads_track() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  if new.status <> 'New' and new.first_contact_at is null then new.first_contact_at := now(); end if;
  if new.status in ('Paid','Lost') and new.closed_date is null then new.closed_date := current_date; end if;
  if tg_op = 'UPDATE' and new.status in ('Paid','Lost') and old.status not in ('Paid','Lost','Active')
     and new.closed_date is not distinct from old.closed_date then new.closed_date := current_date; end if;
  if new.status not in ('Paid','Lost','Active') then new.closed_date := null; end if;
  if new.status = 'Enrolled - unpaid' and new.unpaid_since is null then new.unpaid_since := current_date; end if;
  if new.status <> 'Enrolled - unpaid' then new.unpaid_since := null; end if;
  if new.status <> 'Lost' then new.reason_lost := ''; end if;
  return new;
end $$;
drop trigger if exists wh_leads_track on public.wh_leads;
create trigger wh_leads_track before insert or update on public.wh_leads for each row execute function public.wh_leads_track();

create table if not exists public.wh_targets (
  id uuid primary key default gen_random_uuid(),
  month date not null check (extract(day from month) = 1),
  program_id uuid not null references public.wh_programs(id) on delete cascade,
  focus boolean not null default false,
  enrolment_target int not null default 0 check (enrolment_target >= 0),
  conversion_rate numeric(4,3) not null default 0.3 check (conversion_rate > 0 and conversion_rate <= 1),
  created_at timestamptz not null default now(),
  unique (month, program_id)
);

create table if not exists public.wh_mkt_content (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  channel text not null default 'Instagram',
  program_id uuid references public.wh_programs(id) on delete set null,
  content_type text not null default 'Post',
  topic text not null default '',
  owner_id uuid references public.wh_members(id) on delete set null,
  status text not null default 'Idea' check (status in ('Idea','In progress','Ready','Published')),
  link text not null default '',
  enquiries int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.wh_activities (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type text not null default 'Event',
  program_id uuid references public.wh_programs(id) on delete set null,
  start_date date, end_date date,
  owner_id uuid references public.wh_members(id) on delete set null,
  before_status text not null default 'Not started',
  during_status text not null default 'Not started',
  after_status text not null default 'Not started',
  enquiries int not null default 0,
  enrolled int not null default 0,
  notes text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.wh_website_log (
  id uuid primary key default gen_random_uuid(),
  date date not null default current_date,
  page text not null default '',
  change_type text not null default 'Update',
  what text not null default '',
  done_by uuid references public.wh_members(id) on delete set null,
  approved_by uuid references public.wh_members(id) on delete set null,
  status text not null default 'Planned' check (status in ('Planned','Live','Checked')),
  created_at timestamptz not null default now()
);

create table if not exists public.wh_team_reports (
  id uuid primary key default gen_random_uuid(),
  team text not null check (team in ('Sales','Marketing')),
  week_start date not null check (extract(isodow from week_start) = 1),
  numbers jsonb not null default '{}'::jsonb,
  answers jsonb not null default '{}'::jsonb,
  submitted_by uuid references public.wh_members(id) on delete set null,
  submitted_at timestamptz,
  review_note text not null default '',
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (team, week_start)
);

create table if not exists public.wh_team_actions (
  id uuid primary key default gen_random_uuid(),
  team text not null check (team in ('Sales','Marketing')),
  week_of date not null default current_date,
  action text not null,
  owner_id uuid references public.wh_members(id) on delete set null,
  due date,
  status text not null default 'Not started' check (status in ('Not started','In progress','Done','Missed')),
  notes text not null default '',
  created_at timestamptz not null default now()
);

-- Only admins and ops admins review reports or approve campaigns.
create or replace function public.wh_growth_review_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or wh_is_ops() then return new; end if;
  if tg_table_name = 'wh_team_reports' then
    if tg_op = 'INSERT' then new.review_note := ''; new.reviewed_at := null;
    else new.review_note := old.review_note; new.reviewed_at := old.reviewed_at; end if;
  elsif tg_table_name = 'wh_campaigns' then
    if tg_op = 'INSERT' then new.approved := false; else new.approved := old.approved; end if;
  end if;
  return new;
end $$;
revoke execute on function public.wh_growth_review_guard() from public, anon, authenticated;
drop trigger if exists wh_team_reports_guard on public.wh_team_reports;
create trigger wh_team_reports_guard before insert or update on public.wh_team_reports for each row execute function public.wh_growth_review_guard();
drop trigger if exists wh_campaigns_guard on public.wh_campaigns;
create trigger wh_campaigns_guard before insert or update on public.wh_campaigns for each row execute function public.wh_growth_review_guard();

do $$
declare t text;
begin
  -- programs: every member can read the list; growth people edit it
  alter table public.wh_programs enable row level security;
  drop policy if exists wh_programs_read on public.wh_programs;
  create policy wh_programs_read on public.wh_programs for select to authenticated using (wh_is_member());
  drop policy if exists wh_programs_write on public.wh_programs;
  create policy wh_programs_write on public.wh_programs for all to authenticated using (wh_in_growth()) with check (wh_in_growth());
  foreach t in array array['wh_campaigns','wh_leads','wh_targets','wh_mkt_content','wh_activities','wh_website_log','wh_team_reports','wh_team_actions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_all', t);
    execute format('create policy %I on public.%I for all to authenticated using (wh_in_growth()) with check (wh_in_growth())', t || '_all', t);
  end loop;
  foreach t in array array['wh_programs','wh_campaigns','wh_leads','wh_targets','wh_mkt_content','wh_activities','wh_website_log','wh_team_reports','wh_team_actions'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- =====================================================================
-- v13: WhatsApp alerts for trainers
--   * New session booked (or handed to another trainer): WhatsApp to the trainer.
--   * 15 minutes before a scheduled session: WhatsApp reminder to the trainer.
--   Sent by the wh-notify edge function (needs WA_TOKEN + WA_PHONE_ID secrets and two approved templates).
--   A person gets them when they have a phone number and WhatsApp alerts on (Team page).
-- =====================================================================
alter table public.wh_sessions add column if not exists reminder_sent_at timestamptz;
alter table public.wh_members alter column notify_whatsapp set default true;

-- Moving a session re-arms its reminder.
create or replace function public.wh_sessions_rearm() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.date is distinct from old.date or new.start_time is distinct from old.start_time then new.reminder_sent_at := null; end if;
  return new;
end $$;
drop trigger if exists wh_sessions_rearm on public.wh_sessions;
create trigger wh_sessions_rearm before update of date, start_time on public.wh_sessions
  for each row execute function public.wh_sessions_rearm();

-- Booked or reassigned: tell the trainer.
create or replace function public.wh_sessions_whatsapp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.trainer_id is not null and new.status = 'Scheduled'
     and new.date >= (now() at time zone 'Asia/Dubai')::date
     and (tg_op = 'INSERT' or new.trainer_id is distinct from old.trainer_id) then
    perform wh_call_notify(jsonb_build_object('job', 'session_new', 'session_id', new.id));
  end if;
  return new;
end $$;
revoke execute on function public.wh_sessions_whatsapp() from public, anon, authenticated;
drop trigger if exists wh_sessions_whatsapp on public.wh_sessions;
create trigger wh_sessions_whatsapp after insert or update of trainer_id on public.wh_sessions
  for each row execute function public.wh_sessions_whatsapp();

-- Every minute: if any session starts within 15 minutes and has no reminder yet, ask wh-notify to send them.
create or replace function public.wh_session_reminders() returns void
language plpgsql security definer set search_path = public as $$
begin
  if exists (
    select 1 from wh_sessions
    where status = 'Scheduled' and reminder_sent_at is null and trainer_id is not null
      and ((date + start_time) at time zone 'Asia/Dubai') between now() and now() + interval '15 minutes 30 seconds'
  ) then
    perform wh_call_notify('{"job":"session_reminders"}'::jsonb);
  end if;
end $$;
revoke execute on function public.wh_session_reminders() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'wh-session-reminders';
select cron.schedule('wh-session-reminders', '* * * * *', $$select public.wh_session_reminders()$$);

-- v14 automations (migration workhub_v14_automations)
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

-- v15 course library + meetings (migration workhub_v15_courses_meetings)
-- ============================================================================
-- v2.2: Course library for sales, weekly meetings with minutes and actions.
-- Course sheets: everyone in WorkHub reads them, admins and ops admins edit.
-- Meetings: the meeting's teams, its attendees, admins and ops admins.
-- Actions from the minutes go into wh_team_actions (the Monday actions list).
-- Safe to run more than once.
-- ============================================================================

-- ---------- Course library ----------
alter table public.wh_courses add column if not exists program_id uuid references public.wh_programs(id) on delete set null;
alter table public.wh_courses add column if not exists audience text not null default '';
alter table public.wh_courses add column if not exists duration text not null default '';
alter table public.wh_courses add column if not exists format text not null default '';
alter table public.wh_courses add column if not exists outcomes text not null default '';
alter table public.wh_courses add column if not exists builds text not null default '';
alter table public.wh_courses add column if not exists price text not null default '';
alter table public.wh_courses add column if not exists pitch text not null default '';
alter table public.wh_courses add column if not exists faq text not null default '';
alter table public.wh_courses add column if not exists brochure_url text not null default '';
alter table public.wh_courses add column if not exists sample_url text not null default '';
alter table public.wh_courses add column if not exists published boolean not null default true;

-- Results sales can quote, without opening any student record.
create or replace function public.wh_course_stats()
returns table (course_id uuid, students integer, active integer, sessions_done integer)
language sql stable security definer set search_path = public as $$
  select c.id,
    (select count(distinct e.student_id) from wh_enrolments e where e.course_id = c.id)::int,
    (select count(*) from wh_enrolments e where e.course_id = c.id and e.status = 'Active')::int,
    (select count(*) from wh_sessions s join wh_enrolments e on e.id = s.enrolment_id where e.course_id = c.id and s.status = 'Completed')::int
  from wh_courses c
  where wh_is_member()
$$;
revoke execute on function public.wh_course_stats() from public, anon;
grant execute on function public.wh_course_stats() to authenticated;

-- ---------- Meetings ----------
create table if not exists public.wh_meetings (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  teams text[] not null default '{}',
  date date not null default current_date,
  attendees uuid[] not null default '{}',
  agenda text not null default '',
  notes text not null default '',
  decisions text not null default '',
  created_by uuid references public.wh_members(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists wh_meetings_date on public.wh_meetings (date desc);

create or replace function public.wh_meeting_visible(p_teams text[], p_attendees uuid[]) returns boolean
language sql stable security definer set search_path = public as $$
  select wh_is_member() and (wh_is_ops() or (wh_me()).team = any(p_teams) or (wh_me()).id = any(p_attendees))
$$;
revoke execute on function public.wh_meeting_visible(text[], uuid[]) from public, anon;
grant execute on function public.wh_meeting_visible(text[], uuid[]) to authenticated;

alter table public.wh_meetings enable row level security;
drop policy if exists wh_meetings_read on public.wh_meetings;
create policy wh_meetings_read on public.wh_meetings for select to authenticated using (wh_meeting_visible(teams, attendees));
drop policy if exists wh_meetings_insert on public.wh_meetings;
create policy wh_meetings_insert on public.wh_meetings for insert to authenticated with check (wh_is_member() and (wh_is_ops() or (wh_me()).team = any(teams)));
drop policy if exists wh_meetings_update on public.wh_meetings;
create policy wh_meetings_update on public.wh_meetings for update to authenticated using (wh_meeting_visible(teams, attendees)) with check (wh_meeting_visible(teams, attendees));
drop policy if exists wh_meetings_delete on public.wh_meetings;
create policy wh_meetings_delete on public.wh_meetings for delete to authenticated using (wh_is_ops() or created_by = (wh_me()).id);

create or replace function public.wh_meetings_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then new.created_by := (wh_me()).id; else new.created_by := old.created_by; new.created_at := old.created_at; end if;
  new.updated_at := now();
  return new;
end $$;
revoke execute on function public.wh_meetings_guard() from public, anon, authenticated;
drop trigger if exists wh_meetings_guard on public.wh_meetings;
create trigger wh_meetings_guard before insert or update on public.wh_meetings for each row execute function public.wh_meetings_guard();

-- ---------- Actions from the minutes ----------
alter table public.wh_team_actions add column if not exists meeting_id uuid references public.wh_meetings(id) on delete set null;
create index if not exists wh_team_actions_meeting on public.wh_team_actions (meeting_id);
alter table public.wh_team_actions drop constraint if exists wh_team_actions_team_check;
alter table public.wh_team_actions add constraint wh_team_actions_team_check check (team in ('Sales', 'Marketing', 'Operations', 'Technical'));

-- Growth people keep their whole list; anyone else sees their own team's actions,
-- actions given to them, and actions from meetings they can see.
create or replace function public.wh_action_visible(p_team text, p_owner uuid, p_meeting uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select wh_is_member() and (
    wh_in_growth() or p_team = (wh_me()).team or p_owner = (wh_me()).id
    or exists (select 1 from wh_meetings m where m.id = p_meeting and wh_meeting_visible(m.teams, m.attendees)))
$$;
revoke execute on function public.wh_action_visible(text, uuid, uuid) from public, anon;
grant execute on function public.wh_action_visible(text, uuid, uuid) to authenticated;

drop policy if exists wh_team_actions_all on public.wh_team_actions;
create policy wh_team_actions_all on public.wh_team_actions for all to authenticated
  using (wh_action_visible(team, owner_id, meeting_id)) with check (wh_action_visible(team, owner_id, meeting_id));

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'wh_meetings') then
    alter publication supabase_realtime add table public.wh_meetings;
  end if;
end $$;

-- v16 booking alerts (migration workhub_v16_booking_alerts)
-- ============================================================================
-- v2.3: Booking alerts. When a session is booked, the trainer and the student's
-- parent are told by email and WhatsApp (whichever keys are set in wh-notify).
-- A weekly booking (many sessions at once) sends one message, not one per week.
-- New sessions are marked 'pending'; the every-minute job hands them to wh-notify
-- once they are 20 seconds old, so a whole weekly booking is grouped.
-- Safe to run more than once.
-- ============================================================================

alter table public.wh_students add column if not exists notify_guardian boolean not null default true;

-- '' = nothing to send, 'pending' = waiting, 'sending' = claimed, anything else = what was sent.
alter table public.wh_sessions add column if not exists booking_alert text not null default '';
alter table public.wh_sessions add column if not exists booking_alert_at timestamptz;
-- Chosen when booking: who to tell about this session.
alter table public.wh_sessions add column if not exists booking_notify text not null default 'both';
alter table public.wh_sessions drop constraint if exists wh_sessions_booking_notify_check;
alter table public.wh_sessions add constraint wh_sessions_booking_notify_check check (booking_notify in ('both', 'trainer', 'parent', 'none'));

-- Who is told: 'both' (trainer and parent), 'trainer' or 'parent'.
insert into public.wh_settings (key, value) values ('booking_alert_to', 'both') on conflict (key) do nothing;
-- The morning email digest stays off once an email key is added (set to 'true' to switch it on).
insert into public.wh_settings (key, value) values ('digest_enabled', 'false') on conflict (key) do nothing;

-- Replaces the old "WhatsApp the trainer straight away" trigger.
drop trigger if exists wh_sessions_whatsapp on public.wh_sessions;
create or replace function public.wh_sessions_whatsapp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'Scheduled' and new.booking_notify <> 'none' and new.date >= (now() at time zone 'Asia/Dubai')::date
     and (tg_op = 'INSERT' or new.trainer_id is distinct from old.trainer_id) then
    new.booking_alert := 'pending'; new.booking_alert_at := null;
  elsif tg_op = 'INSERT' then
    new.booking_alert := '';
  elsif auth.uid() is not null then
    -- The browser can't fake a sent alert; only wh-notify (service role) writes results.
    new.booking_alert := old.booking_alert; new.booking_alert_at := old.booking_alert_at;
  end if;
  return new;
end $$;
revoke execute on function public.wh_sessions_whatsapp() from public, anon, authenticated;
create trigger wh_sessions_whatsapp before insert or update on public.wh_sessions
  for each row execute function public.wh_sessions_whatsapp();

-- Every minute: reminders 15 minutes before, and booking alerts waiting at least 20 seconds.
create or replace function public.wh_session_reminders() returns void
language plpgsql security definer set search_path = public as $$
begin
  if exists (
    select 1 from wh_sessions
    where status = 'Scheduled' and reminder_sent_at is null and trainer_id is not null
      and ((date + start_time) at time zone 'Asia/Dubai') between now() and now() + interval '15 minutes 30 seconds'
  ) then
    perform wh_call_notify('{"job":"session_reminders"}'::jsonb);
  end if;
  if exists (select 1 from wh_sessions where booking_alert = 'pending' and created_at < now() - interval '20 seconds') then
    perform wh_call_notify('{"job":"booking_alerts"}'::jsonb);
  end if;
  -- A claim that never finished (function crashed) is retried after 10 minutes.
  update wh_sessions set booking_alert = 'pending' where booking_alert = 'sending' and booking_alert_at < now() - interval '10 minutes';
end $$;
revoke execute on function public.wh_session_reminders() from public, anon, authenticated;

-- v17 (Dec 27): Sales and Marketing are for admins (the owner) and the Sales/Marketing teams only.
-- Ops admins run operations and no longer see leads, campaigns, targets or growth reports.
create or replace function public.wh_in_growth() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((wh_me()).access = 'admin' or (wh_me()).team in ('Sales','Marketing'), false)
$$;
revoke execute on function public.wh_in_growth() from public, anon;
grant execute on function public.wh_in_growth() to authenticated;

-- Programs feed the course library too, so ops admins can still manage them.
drop policy if exists wh_programs_write on public.wh_programs;
create policy wh_programs_write on public.wh_programs for all to authenticated using (wh_is_ops() or wh_in_growth()) with check (wh_is_ops() or wh_in_growth());

-- v18: content managers and the content library (files listed from Google Drive).
-- Content managers: admins, ops admins and anyone marked content_lead (the head of content).
alter table public.wh_members add column if not exists content_lead boolean not null default false;

create or replace function public.wh_is_content() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((wh_me()).access in ('ops','admin') or (wh_me()).content_lead, false)
$$;
-- Same rule as the Content page in the app: Sales and Marketing only if they also train.
create or replace function public.wh_in_delivery() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((wh_me()).access in ('ops','admin','trainer') or (wh_me()).is_trainer or (wh_me()).content_lead
    or (wh_me()).team not in ('Sales','Marketing'), false)
$$;
revoke execute on function public.wh_is_content() from public, anon;
revoke execute on function public.wh_in_delivery() from public, anon;
grant execute on function public.wh_is_content() to authenticated;
grant execute on function public.wh_in_delivery() to authenticated;

-- Pipeline: everyone reads; managers do everything; an item's owner or reviewer can update it.
drop policy if exists wh_content_all on public.wh_content;
drop policy if exists wh_content_read on public.wh_content;
create policy wh_content_read on public.wh_content for select to authenticated using (wh_is_member());
drop policy if exists wh_content_manage on public.wh_content;
create policy wh_content_manage on public.wh_content for all to authenticated using (wh_is_content()) with check (wh_is_content());
drop policy if exists wh_content_own on public.wh_content;
create policy wh_content_own on public.wh_content for update to authenticated
  using (wh_is_member() and (wh_me()).id in (owner_id, reviewer_id)) with check (wh_is_member() and (wh_me()).id in (owner_id, reviewer_id));

-- Library: names and links only, the files stay in Google Drive. Only the wh-content function writes here.
create table if not exists public.wh_content_sources (
  id uuid primary key default gen_random_uuid(),
  folder_id text not null unique,
  name text not null default '',
  url text not null default '',
  member_id uuid references public.wh_members(id) on delete set null,
  files integer not null default 0,
  error text not null default '',
  synced_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.wh_content_files (
  source_id uuid not null references public.wh_content_sources(id) on delete cascade,
  id text not null,
  parent_id text not null default '',
  name text not null,
  mime text not null default '',
  url text not null default '',
  size bigint,
  is_folder boolean not null default false,
  modified_at timestamptz,
  seen_at timestamptz not null default now(),
  primary key (source_id, id)
);
create index if not exists wh_content_files_parent on public.wh_content_files (source_id, parent_id);
alter table public.wh_content_sources enable row level security;
alter table public.wh_content_files enable row level security;
revoke all on public.wh_content_sources, public.wh_content_files from anon;
drop policy if exists wh_content_sources_read on public.wh_content_sources;
create policy wh_content_sources_read on public.wh_content_sources for select to authenticated using (wh_in_delivery());
drop policy if exists wh_content_files_read on public.wh_content_files;
create policy wh_content_files_read on public.wh_content_files for select to authenticated using (wh_in_delivery());

-- Look for new and changed files every six hours.
create or replace function public.wh_content_refresh() returns void
language plpgsql security definer set search_path = public as $$
declare u text; s text;
begin
  select replace(value, 'wh-google', 'wh-content') into u from wh_settings where key = 'google_url';
  select value into s from wh_settings where key = 'cron_secret';
  if u is null or s is null or not exists (select 1 from wh_content_sources) then return; end if;
  perform net.http_post(url := u, body := '{"job":"refresh"}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-wh-cron', s), timeout_milliseconds := 20000);
end $$;
revoke execute on function public.wh_content_refresh() from public, anon, authenticated;
select cron.unschedule(jobid) from cron.job where jobname = 'wh-content-library';
select cron.schedule('wh-content-library', '20 */6 * * *', $$select public.wh_content_refresh()$$);


-- v3.4: WorkHub fills empty course boxes from the overview file (wh-content function, job courses).
alter table public.wh_courses add column if not exists overview_note text not null default '';
alter table public.wh_courses add column if not exists overview_read_at timestamptz;

-- v3.5: alert the trainer and the training head when a class has no feedback (report) an hour after it ended.
-- One alert a day per class, for up to 7 days, until the feedback is saved. In-app only, like the other rules.
alter table public.wh_automations drop constraint if exists wh_automations_trigger_check;
alter table public.wh_automations add constraint wh_automations_trigger_check check (trigger in
  ('issue_created','issue_status','issue_overdue','issue_due_soon','lead_status','lead_stale','session_booked','daily_missing','feedback_missing'));

create or replace function public.wh_auto_feedback_tick() returns integer
language plpgsql security definer set search_path = public as $$
declare
  a wh_automations; s wh_sessions;
  local_now timestamp := now() at time zone 'Asia/Dubai';
  n integer := 0;
begin
  if local_now::time < '08:00' then return 0; end if;   -- nobody needs this at night
  for a in select * from wh_automations where enabled and trigger = 'feedback_missing' loop
    for s in select * from wh_sessions where status = 'Scheduled' and date >= local_now::date - 7
               and date + end_time + interval '1 hour' <= local_now order by date, start_time loop
      if wh_auto_run(a, wh_auto_session_ctx(s) || jsonb_build_object('default_message', 'No report yet: {student}, {date} at {time}, with {trainer}'),
                     'feedback:' || s.id || ':' || local_now::date) then n := n + 1; end if;
    end loop;
  end loop;
  return n;
end $$;
revoke execute on function public.wh_auto_feedback_tick() from public, anon, authenticated;

create or replace function public.wh_auto_run_now() returns integer
language plpgsql security definer set search_path = public as $$
begin
  if not wh_is_ops() then raise exception 'Only managers can run automations'; end if;
  return wh_auto_tick() + wh_auto_feedback_tick();
end $$;

-- The second rule goes to all managers here; pick the training head on the Automations page.
insert into public.wh_automations (preset, name, trigger, config, action, params, enabled) values
  ('feedback_trainer', 'Class report missing: alert the trainer', 'feedback_missing', '{}', 'notify', '{"who":["trainer"],"message":"Fill in the class report for {student}, {date} at {time}"}', true),
  ('feedback_head', 'Class report missing: alert the training head', 'feedback_missing', '{}', 'notify', '{"who":["managers"],"message":"{trainer} has not filled in the report for {student}, {date} at {time}"}', true)
on conflict do nothing;

select cron.unschedule(jobid) from cron.job where jobname = 'wh-automations';
select cron.schedule('wh-automations', '*/15 * * * *', $$select public.wh_auto_tick(), public.wh_auto_feedback_tick()$$);

-- v4.0: to-dos with subtasks, and who may read a person's to-dos and daily reports:
-- the person, the manager they report to (wh_members.manager_id) and the owner. Nobody reads the owner's.
alter table public.wh_members add column if not exists manager_id uuid references public.wh_members(id) on delete set null;

create or replace function public.wh_sees_day(p_member uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(p_member = me.id or (not m.is_owner and (me.is_owner or m.manager_id = me.id)), false)
  from (select * from wh_me()) me, wh_members m where m.id = p_member
$$;
revoke execute on function public.wh_sees_day(uuid) from public, anon;
grant execute on function public.wh_sees_day(uuid) to authenticated;

create table if not exists public.wh_todos (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.wh_members(id) on delete cascade,
  title text not null check (length(title) between 1 and 300),
  note text not null default '',
  due date,
  important boolean not null default false,
  repeat text not null default '' check (repeat in ('', 'day', 'weekday', 'week', 'month')),
  steps jsonb not null default '[]'::jsonb check (jsonb_typeof(steps) = 'array'),
  done_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists wh_todos_member on public.wh_todos (member_id, due);
alter table public.wh_todos enable row level security;
revoke all on public.wh_todos from anon;
drop policy if exists wh_todos_read on public.wh_todos;
create policy wh_todos_read on public.wh_todos for select to authenticated using (wh_sees_day(member_id));
drop policy if exists wh_todos_own on public.wh_todos;
create policy wh_todos_own on public.wh_todos for all to authenticated
  using (member_id = (wh_me()).id) with check (member_id = (wh_me()).id);

drop policy if exists wh_daily_read on public.wh_daily_reports;
create policy wh_daily_read on public.wh_daily_reports for select to authenticated using (wh_sees_day(member_id));
drop policy if exists wh_daily_update on public.wh_daily_reports;
create policy wh_daily_update on public.wh_daily_reports for update to authenticated
  using (wh_sees_day(member_id)) with check (wh_sees_day(member_id));
drop policy if exists wh_daily_delete on public.wh_daily_reports;
create policy wh_daily_delete on public.wh_daily_reports for delete to authenticated using (member_id = (wh_me()).id);

-- People write their own report; whoever reads it can only add a note and mark it reviewed.
create or replace function public.wh_daily_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if auth.uid() is null then return new; end if; -- migrations and server jobs
  if tg_op = 'INSERT' then
    new.manager_note := ''; new.reviewer_id := null; new.reviewed_at := null;
    return new;
  end if;
  new.member_id := old.member_id; new.date := old.date;
  if old.member_id = (wh_me()).id then
    new.manager_note := old.manager_note; new.reviewer_id := old.reviewer_id; new.reviewed_at := old.reviewed_at;
  else
    new.items := old.items; new.summary := old.summary; new.blockers := old.blockers; new.hours := old.hours; new.submitted_at := old.submitted_at;
    new.reviewer_id := (wh_me()).id;
  end if;
  return new;
end $$;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'wh_todos') then
    alter publication supabase_realtime add table public.wh_todos;
  end if;
end $$;

-- v4.0: the end-of-day report sends itself. From 8 PM Dubai time, anyone who finished a to-do that day
-- and has not sent a report gets one sent for them. They can still add to it afterwards. The owner reports to nobody.
alter table public.wh_daily_reports add column if not exists auto_sent boolean not null default false;

create or replace function public.wh_auto_daily_reports() returns integer
language plpgsql security definer set search_path = public as $$
declare local_now timestamp := now() at time zone 'Asia/Dubai'; n integer;
begin
  if local_now::time < '20:00' then return 0; end if;
  insert into wh_daily_reports (member_id, date, submitted_at, auto_sent)
  select distinct t.member_id, local_now::date, now(), true
  from wh_todos t join wh_members m on m.id = t.member_id and not m.is_owner
  where t.done_at is not null and (t.done_at at time zone 'Asia/Dubai')::date = local_now::date
  on conflict (member_id, date) do update set submitted_at = excluded.submitted_at, auto_sent = true
    where wh_daily_reports.submitted_at is null;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.wh_auto_daily_reports() from public, anon, authenticated;

create or replace function public.wh_daily_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if auth.uid() is null then return new; end if; -- migrations and server jobs
  if tg_op = 'INSERT' then
    new.manager_note := ''; new.reviewer_id := null; new.reviewed_at := null; new.auto_sent := false;
    return new;
  end if;
  new.member_id := old.member_id; new.date := old.date;
  if old.member_id = (wh_me()).id then
    new.manager_note := old.manager_note; new.reviewer_id := old.reviewer_id; new.reviewed_at := old.reviewed_at;
    if new.submitted_at is distinct from old.submitted_at then new.auto_sent := false; else new.auto_sent := old.auto_sent; end if;
  else
    new.items := old.items; new.summary := old.summary; new.blockers := old.blockers; new.hours := old.hours;
    new.submitted_at := old.submitted_at; new.auto_sent := old.auto_sent;
    new.reviewer_id := (wh_me()).id;
  end if;
  return new;
end $$;

-- Send the reports first, so the 8 PM reminder only reaches people who really have nothing in.
select cron.unschedule(jobid) from cron.job where jobname = 'wh-automations';
select cron.schedule('wh-automations', '*/15 * * * *', $$select public.wh_auto_daily_reports(), public.wh_auto_tick(), public.wh_auto_feedback_tick()$$);

-- The Sales and Marketing heads see the to-dos and daily reports of the people in their own team.
-- Set when a person joins (or moves to) the team; the owner can still change it on the Team page.
create or replace function public.wh_member_head() returns trigger
language plpgsql security definer set search_path = public as $$
declare is_head boolean := coalesce(new.role, '') ~* '\m(head|manager)\M';
begin
  if tg_op = 'UPDATE' then
    if new.team is not distinct from old.team then return new; end if;
    -- moved: the old team's head stops seeing them
    if new.manager_id is not distinct from old.manager_id
       and exists (select 1 from wh_members h where h.id = old.manager_id and h.team = old.team) then new.manager_id := null; end if;
  end if;
  if new.team in ('Sales', 'Marketing') and new.manager_id is null and not is_head and not coalesce(new.is_owner, false) then
    select h.id into new.manager_id from wh_members h
    where h.team = new.team and h.id <> new.id and not h.is_owner and h.role ~* '\m(head|manager)\M'
    order by h.created_at limit 1;
  end if;
  return new;
end $$;
revoke execute on function public.wh_member_head() from public, anon, authenticated;
drop trigger if exists wh_member_head on public.wh_members;
create trigger wh_member_head before insert or update of team on public.wh_members
  for each row execute function public.wh_member_head();

-- People already in those teams.
update public.wh_members m set manager_id = (
  select h.id from public.wh_members h where h.team = m.team and h.id <> m.id and not h.is_owner and h.role ~* '\m(head|manager)\M' order by h.created_at limit 1)
where m.team in ('Sales', 'Marketing') and m.manager_id is null and not m.is_owner and coalesce(m.role, '') !~* '\m(head|manager)\M';

-- v4.1: to-dos are pages of lines (lines inside lines), and a person can work on several things.

-- 1. To-do lists. lines = [{id, text, level, doneAt, due, repeat, mark}]
create table if not exists public.wh_todo_lists (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.wh_members(id) on delete cascade,
  title text not null default 'To-do' check (length(title) between 1 and 200),
  lines jsonb not null default '[]'::jsonb check (jsonb_typeof(lines) = 'array' and jsonb_array_length(lines) <= 3000),
  created_at timestamptz not null default now()
);
create index if not exists wh_todo_lists_member on public.wh_todo_lists (member_id, created_at desc);
alter table public.wh_todo_lists enable row level security;
revoke all on public.wh_todo_lists from anon;
drop policy if exists wh_todo_lists_read on public.wh_todo_lists;
create policy wh_todo_lists_read on public.wh_todo_lists for select to authenticated using (wh_sees_day(member_id));
drop policy if exists wh_todo_lists_own on public.wh_todo_lists;
create policy wh_todo_lists_own on public.wh_todo_lists for all to authenticated
  using (member_id = (wh_me()).id) with check (member_id = (wh_me()).id);
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'wh_todo_lists') then
    alter publication supabase_realtime add table public.wh_todo_lists;
  end if;
end $$;

-- The 8 PM report now looks at the lists.
create or replace function public.wh_auto_daily_reports() returns integer
language plpgsql security definer set search_path = public as $$
declare local_now timestamp := now() at time zone 'Asia/Dubai'; n integer;
begin
  if local_now::time < '20:00' then return 0; end if;
  insert into wh_daily_reports (member_id, date, submitted_at, auto_sent)
  select distinct t.member_id, local_now::date, now(), true
  from wh_todo_lists t join wh_members m on m.id = t.member_id and not m.is_owner,
    lateral jsonb_array_elements(t.lines) l
  where coalesce(l ->> 'text', '') <> ''
    -- times are written as 2026-12-28T16:00:00.000Z; anything else is skipped rather than read
    and (case when l ->> 'doneAt' ~ '^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d)T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d+)?Z$'
                or l ->> 'doneAt' ~ '^\d{4}-(0[13-9]|1[0-2])-30T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d+)?Z$'
                or l ->> 'doneAt' ~ '^\d{4}-(0[13578]|1[02])-31T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d+)?Z$'
              then ((l ->> 'doneAt')::timestamptz at time zone 'Asia/Dubai')::date end) = local_now::date
  on conflict (member_id, date) do update set submitted_at = excluded.submitted_at, auto_sent = true
    where wh_daily_reports.submitted_at is null;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.wh_auto_daily_reports() from public, anon, authenticated;

-- 2. More than one domain per person.
alter table public.wh_members add column if not exists also_teams text[] not null default '{}';
alter table public.wh_members drop constraint if exists wh_members_also_teams_check;
alter table public.wh_members add constraint wh_members_also_teams_check
  check (also_teams <@ array['Competitions', 'Operations', 'Technical', 'Sales', 'Marketing']);

create or replace function public.wh_my_teams() returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce((select array_append(m.also_teams, m.team) from wh_members m where m.id = (wh_me()).id), '{}')
$$;
create or replace function public.wh_is_head(p_role text) returns boolean
language sql immutable set search_path = public as $$ select coalesce(p_role, '') ~* '\m(head|manager)\M' $$;

create or replace function public.wh_in_growth() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((wh_me()).access = 'admin' or wh_my_teams() && array['Sales', 'Marketing'], false)
$$;
create or replace function public.wh_in_delivery() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((wh_me()).access in ('ops','admin','trainer') or (wh_me()).is_trainer or (wh_me()).content_lead
    or wh_my_teams() && array['Operations', 'Technical'], false)
$$;
create or replace function public.wh_meeting_visible(p_teams text[], p_attendees uuid[]) returns boolean
language sql stable security definer set search_path = public as $$
  select wh_is_member() and (wh_is_ops() or wh_my_teams() && p_teams or (wh_me()).id = any(p_attendees))
$$;
create or replace function public.wh_action_visible(p_team text, p_owner uuid, p_meeting uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select wh_is_member() and (
    wh_in_growth() or p_team = any(wh_my_teams()) or p_owner = (wh_me()).id
    or exists (select 1 from wh_meetings m where m.id = p_meeting and wh_meeting_visible(m.teams, m.attendees)))
$$;
drop policy if exists wh_meetings_insert on public.wh_meetings;
create policy wh_meetings_insert on public.wh_meetings for insert to authenticated
  with check (wh_is_member() and (wh_is_ops() or wh_my_teams() && teams));

-- The Sales and Marketing heads also see the lists of people who help their team, but not another head's.
create or replace function public.wh_sees_day(p_member uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(p_member = me.id or (not m.is_owner and (me.is_owner or m.manager_id = me.id
    or (me.team in ('Sales', 'Marketing') and wh_is_head(me.role) and not wh_is_head(m.role) and me.team = any(m.also_teams)))), false)
  from (select * from wh_me()) me, wh_members m where m.id = p_member
$$;
revoke execute on function public.wh_my_teams(), public.wh_is_head(text) from public, anon;
grant execute on function public.wh_my_teams(), public.wh_is_head(text) to authenticated;

-- =====================================================================
-- v25: free trials, from Sales to a booked trainer to a paid student.
--   Sales asks for a trial on an enquiry (course + times the parent prefers).
--   Operations picks a free trainer and confirms the time; only they can book.
--   The trainer runs it and writes a short report; Sales is told to call within 48 hours.
--   When the enquiry is marked Paid, the student and enrolment are made from these details.
--   The parent's phone and the fee stay in Sales: they are never copied to the trial.
-- =====================================================================
create table if not exists public.wh_trials (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.wh_leads(id) on delete cascade,
  child_name text not null check (btrim(child_name) <> ''),
  grade text not null default '',
  parent_name text not null default '',
  course_id uuid references public.wh_courses(id) on delete set null,
  preferred jsonb not null default '[]'::jsonb check (case when jsonb_typeof(preferred) = 'array' then jsonb_array_length(preferred) <= 3 else false end),
  note text not null default '',
  requested_by uuid references public.wh_members(id) on delete set null,
  status text not null default 'Requested' check (status in ('Requested','Booked','Done','No-show','Cancelled')),
  trainer_id uuid references public.wh_members(id) on delete set null,
  date date,
  start_time time,
  end_time time,
  location text not null default '',
  level text not null default '' check (level in ('','Loved it','Enjoyed it','Not sure yet')),
  report text not null default '',
  fit_course_id uuid references public.wh_courses(id) on delete set null,
  report_at timestamptz,
  student_id uuid references public.wh_students(id) on delete set null,
  created_at timestamptz not null default now(),
  check (end_time > start_time),
  check (status not in ('Booked','Done','No-show') or (date is not null and start_time is not null and end_time is not null))
);
create unique index if not exists wh_trials_one_open on public.wh_trials(lead_id) where status in ('Requested','Booked');
create index if not exists wh_trials_trainer_date on public.wh_trials(trainer_id, date);
create index if not exists wh_trials_lead on public.wh_trials(lead_id, created_at);

-- Is this trainer already taken? Counts classes and trials. Waits for anyone booking the same trainer and day.
create or replace function public.wh_trainer_taken(p_trainer uuid, p_date date, p_start time, p_end time, p_not uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('wh_book:' || p_trainer || ':' || p_date, 0));
  return exists (select 1 from wh_sessions s where s.trainer_id = p_trainer and s.date = p_date and s.id <> p_not
                   and s.status in ('Scheduled','Completed') and s.start_time < p_end and p_start < s.end_time)
      or exists (select 1 from wh_trials t where t.trainer_id = p_trainer and t.date = p_date and t.id <> p_not
                   and t.status in ('Booked','Done') and t.start_time < p_end and p_start < t.end_time);
end $$;
revoke execute on function public.wh_trainer_taken(uuid, date, time, time, uuid) from public, anon, authenticated;

create or replace function public.wh_sessions_before() returns trigger
language plpgsql security definer set search_path = public as $$
declare e wh_enrolments;
begin
  if tg_op = 'UPDATE' and not wh_is_ops() then
    new.enrolment_id := old.enrolment_id; new.student_id := old.student_id; new.trainer_id := old.trainer_id;
    new.date := old.date; new.start_time := old.start_time; new.end_time := old.end_time;
  end if;
  select * into e from wh_enrolments where id = new.enrolment_id;
  new.student_id := e.student_id;
  if new.trainer_id is null then new.trainer_id := e.trainer_id; end if;
  if new.feedback is distinct from coalesce(case when tg_op = 'UPDATE' then old.feedback end, '') and new.feedback <> '' then new.feedback_at := now(); end if;
  if new.status in ('Scheduled','Completed') and new.trainer_id is not null
     and wh_trainer_taken(new.trainer_id, new.date, new.start_time, new.end_time, new.id) then
    raise exception 'This trainer already has a session or a trial at that time.';
  end if;
  return new;
end $$;
revoke execute on function public.wh_sessions_before() from public, anon, authenticated;

-- Who may change what. Sales: the request. Operations: the booking. The trainer: the report.
create or replace function public.wh_trials_before() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  l wh_leads; me uuid := (wh_me()).id;
  ops boolean := wh_is_ops(); sales boolean := wh_in_growth(); own boolean;
begin
  if coalesce(current_setting('wh.trial', true), 'off') = 'on' then return new; end if;   -- the system's own step
  if tg_op = 'INSERT' then
    select * into l from wh_leads where id = new.lead_id;
    new.child_name := coalesce(nullif(btrim(new.child_name), ''), btrim(l.student_name), '');
    if btrim(new.child_name) = '' then raise exception 'Add the child''s name first.'; end if;
    new.grade := l.grade; new.parent_name := l.parent_name;
    new.status := 'Requested'; new.requested_by := me; new.created_at := now();
    new.trainer_id := null; new.date := null; new.start_time := null; new.end_time := null; new.location := '';
    new.level := ''; new.report := ''; new.fit_course_id := null; new.report_at := null; new.student_id := null;
    return new;
  end if;

  own := coalesce(old.trainer_id = me, false);
  new.lead_id := old.lead_id; new.created_at := old.created_at;
  if new.requested_by is not null then new.requested_by := old.requested_by; end if;   -- null only when that person or student is removed
  if new.student_id is not null then new.student_id := old.student_id; end if;
  if not ops and not (sales and old.status = 'Requested') then
    new.child_name := old.child_name; new.grade := old.grade; new.parent_name := old.parent_name;
    new.course_id := old.course_id; new.preferred := old.preferred; new.note := old.note;
  end if;
  if not ops then
    new.trainer_id := old.trainer_id; new.date := old.date; new.start_time := old.start_time; new.end_time := old.end_time; new.location := old.location;
  end if;
  if not ops and not own then
    new.level := old.level; new.report := old.report; new.fit_course_id := old.fit_course_id;
  end if;
  if new.status is distinct from old.status and not coalesce(
       ops
       or (sales and new.status = 'Cancelled' and old.status in ('Requested','Booked'))
       or (own and new.status in ('Done','No-show') and old.status in ('Booked','Done','No-show')), false) then
    raise exception 'Operations confirms the trainer and the time of a trial.';
  end if;
  if new.status = 'Booked' and new.trainer_id is null and (old.status <> 'Booked' or old.trainer_id is null) then raise exception 'Choose a trainer first.'; end if;
  if new.status = 'Booked' and new.trainer_id is not null
     and (old.status <> 'Booked' or (new.trainer_id, new.date, new.start_time, new.end_time) is distinct from (old.trainer_id, old.date, old.start_time, old.end_time))
     and wh_trainer_taken(new.trainer_id, new.date, new.start_time, new.end_time, new.id) then
    raise exception 'This trainer already has a session or a trial at that time.';
  end if;
  if new.status = 'Done' and btrim(new.report) = '' then raise exception 'Write how the child did first.'; end if;
  if new.status = 'Done' and (old.status <> 'Done' or new.report is distinct from old.report) then new.report_at := now(); end if;
  return new;
end $$;
revoke execute on function public.wh_trials_before() from public, anon, authenticated;
drop trigger if exists wh_trials_before on public.wh_trials;
create trigger wh_trials_before before insert or update on public.wh_trials for each row execute function wh_trials_before();

-- In-app alerts, never to the person who did it.
create or replace function public.wh_tell(p_who uuid[], p_title text, p_body text, p_link text) returns void
language sql security definer set search_path = public as $$
  insert into wh_notifications (member_id, title, body, link)
  select m.id, p_title, p_body, p_link from wh_members m where m.id = any(p_who) and m.id is distinct from (wh_me()).id
$$;
revoke execute on function public.wh_tell(uuid[], text, text, text) from public, anon, authenticated;

create or replace function public.wh_trials_after() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  t wh_trials := case when tg_op = 'DELETE' then old else new end;
  today date := (now() at time zone 'Asia/Dubai')::date;
  course text := coalesce((select name from wh_courses where id = t.course_id), 'course not chosen');
  fit text := (select name from wh_courses where id = t.fit_course_id);
  ops uuid[] := array(select id from wh_members where access = 'ops');
  sales uuid[] := array[t.requested_by, (select owner_id from wh_leads where id = t.lead_id)];
  slot text := coalesce(to_char(t.date, 'Dy DD Mon') || ' at ' || to_char(t.start_time, 'HH24:MI'), '');
begin
  if tg_op = 'DELETE' then   -- the enquiry was deleted
    if old.status in ('Requested','Booked') then
      perform wh_tell(ops || old.trainer_id, 'Trial cancelled: ' || old.child_name, concat_ws(', ', nullif(slot, ''), 'the enquiry was deleted'), '/sessions');
    end if;
    return old;
  end if;
  if tg_op = 'INSERT' then
    if cardinality(ops) = 0 then ops := array(select id from wh_members where access = 'admin'); end if;
    perform wh_tell(ops, 'Trial to book: ' || new.child_name, course || case when jsonb_array_length(new.preferred) > 0 then ', parent gave times' else '' end, '/sessions');
    return new;
  end if;

  if new.status = 'Booked' and (old.status <> 'Booked' or (new.trainer_id, new.date, new.start_time) is distinct from (old.trainer_id, old.date, old.start_time)) and new.trainer_id is not null then
    perform wh_tell(array[new.trainer_id], 'Trial class: ' || new.child_name, concat_ws(', ', slot, course, nullif(new.location, '')), '/sessions');
    perform wh_tell(sales, 'Trial booked: tell ' || coalesce(nullif(new.parent_name, ''), 'the parent'),
                    concat_ws(', ', new.child_name, slot, 'with ' || (select name from wh_members where id = new.trainer_id), nullif(new.location, '')), '/sales');
    if old.status = 'Booked' and old.trainer_id is distinct from new.trainer_id then
      perform wh_tell(array[old.trainer_id], 'Trial moved to another trainer: ' || new.child_name, '', '/sessions');
    end if;
    update wh_leads set status = 'Trial booked', trial_date = new.date, next_follow_up = new.date
      where id = new.lead_id and status in ('New','Contacted','Follow-up','Trial booked','Trial done');
  end if;

  if new.status is distinct from old.status then
    if new.status = 'Done' then
      perform wh_tell(sales, 'Call ' || coalesce(nullif(new.parent_name, ''), 'the parent') || ' by ' || to_char(today + 2, 'Dy DD Mon'),
                      concat_ws(', ', new.child_name || ' finished the trial', nullif(new.level, ''), 'best course: ' || fit), '/sales');
      update wh_leads set status = 'Trial done', trial_date = new.date, next_follow_up = today + 2
        where id = new.lead_id and status in ('New','Contacted','Follow-up','Trial booked');
    elsif new.status = 'No-show' then
      perform wh_tell(sales, new.child_name || ' did not come to the trial', 'Call ' || coalesce(nullif(new.parent_name, ''), 'the parent') || ' and ask for a new time', '/sales');
      update wh_leads set status = 'Follow-up', next_follow_up = today where id = new.lead_id and status in ('New','Contacted','Follow-up','Trial booked','Trial done');
    elsif new.status = 'Cancelled' then
      perform wh_tell(ops || old.trainer_id, 'Trial cancelled: ' || new.child_name, slot, '/sessions');
      perform wh_tell(sales, 'Trial cancelled: ' || new.child_name, concat_ws(', ', nullif(slot, ''), 'call the parent for a new time'), '/sales');
      update wh_leads set status = 'Follow-up', trial_date = null, next_follow_up = today where id = new.lead_id and status = 'Trial booked';
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.wh_trials_after() from public, anon, authenticated;
drop trigger if exists wh_trials_after on public.wh_trials;
create trigger wh_trials_after after insert or update or delete on public.wh_trials for each row execute function wh_trials_after();

-- Paid: the child becomes a student on the course the trainer suggested. Nobody retypes anything.
create or replace function public.wh_leads_paid() returns trigger
language plpgsql security definer set search_path = public as $$
declare t wh_trials; sid uuid; cid uuid; nm text; tel text; fresh boolean := false;
begin
  if new.status not in ('Paid','Active') or old.status in ('Paid','Active') then return new; end if;
  select * into t from wh_trials where lead_id = new.id and status <> 'Cancelled' order by created_at desc limit 1;
  if t.id is null or t.student_id is not null then return new; end if;
  nm := coalesce(nullif(btrim(new.student_name), ''), t.child_name);
  tel := right(regexp_replace(new.phone, '\D', '', 'g'), 9);
  -- Already a student (a brother's or sister's old enquiry, or added by hand)? Same name and same parent phone.
  if length(tel) = 9 then
    select id into sid from wh_students where lower(btrim(name)) = lower(nm) and right(regexp_replace(guardian_phone, '\D', '', 'g'), 9) = tel order by created_at limit 1;
  end if;
  if sid is null then
    insert into wh_students (name, grade, guardian_name, guardian_phone, notes)
      values (nm, coalesce(nullif(new.grade, ''), t.grade), new.parent_name, new.phone, case when t.report <> '' then 'Trial: ' || t.report else '' end)
      returning id into sid;
    fresh := true;
  end if;
  cid := coalesce(t.fit_course_id, t.course_id);
  if cid is not null and not exists (select 1 from wh_enrolments where student_id = sid and course_id = cid and status in ('Active','Paused')) then
    insert into wh_enrolments (student_id, course_id, trainer_id, sessions_planned, start_date)
      select sid, c.id, t.trainer_id, greatest(1, least(500, coalesce(c.sessions_planned, 12))), (now() at time zone 'Asia/Dubai')::date from wh_courses c where c.id = cid;
  end if;
  perform set_config('wh.trial', 'on', true);
  update wh_trials set student_id = sid where id = t.id;
  perform set_config('wh.trial', 'off', true);
  perform wh_tell(array(select id from wh_members where access = 'ops'), case when fresh then 'New student: ' else 'Paid again: ' end || nm,
    concat_ws(', ', coalesce((select name from wh_courses where id = cid), 'choose a course'), 'check the trainer and book the classes'), '/students/' || sid);
  return new;
end $$;
revoke execute on function public.wh_leads_paid() from public, anon, authenticated;
drop trigger if exists wh_leads_paid on public.wh_leads;
create trigger wh_leads_paid after update of status on public.wh_leads for each row execute function wh_leads_paid();

-- The student's Drive folder goes in an operations person's Drive, never in the Drive of the salesperson who marked it Paid.
create or replace function public.wh_students_google() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform wh_call_google(jsonb_build_object('job', 'student_folder', 'student_id', new.id, 'member_id', case when wh_is_ops() then (wh_me()).id end));
  return new;
end $$;
revoke execute on function public.wh_students_google() from public, anon, authenticated;

-- Missing report alerts also cover trials (same rules, same people).
create or replace function public.wh_auto_feedback_tick() returns integer
language plpgsql security definer set search_path = public as $$
declare
  a wh_automations; s wh_sessions; t wh_trials;
  local_now timestamp := now() at time zone 'Asia/Dubai';
  n integer := 0;
begin
  if local_now::time < '08:00' then return 0; end if;   -- nobody needs this at night
  for a in select * from wh_automations where enabled and trigger = 'feedback_missing' loop
    for s in select * from wh_sessions where status = 'Scheduled' and date >= local_now::date - 7
               and date + end_time + interval '1 hour' <= local_now order by date, start_time loop
      if wh_auto_run(a, wh_auto_session_ctx(s) || jsonb_build_object('default_message', 'No report yet: {student}, {date} at {time}, with {trainer}'),
                     'feedback:' || s.id || ':' || local_now::date) then n := n + 1; end if;
    end loop;
    for t in select * from wh_trials where status = 'Booked' and date >= local_now::date - 7
               and date + end_time + interval '1 hour' <= local_now order by date, start_time loop
      if wh_auto_run(a, jsonb_build_object('kind', 'trial', 'id', t.id, 'title', t.child_name || ' (trial)', 'student', t.child_name || ' (trial)',
                       'trainer_id', t.trainer_id, 'trainer', coalesce((select name from wh_members where id = t.trainer_id), ''),
                       'date', to_char(t.date, 'Dy Mon DD'), 'time', to_char(t.start_time, 'HH24:MI'), 'link', '/sessions',
                       'detail', to_char(t.date, 'Dy Mon DD') || ', ' || to_char(t.start_time, 'HH24:MI'),
                       'default_message', 'No report yet: {student}, {date} at {time}, with {trainer}'),
                     'feedback:' || t.id || ':' || local_now::date) then n := n + 1; end if;
    end loop;
  end loop;
  return n;
end $$;
revoke execute on function public.wh_auto_feedback_tick() from public, anon, authenticated;

alter table public.wh_trials enable row level security;
revoke all on public.wh_trials from anon;
grant select, insert, update, delete on public.wh_trials to authenticated;
drop policy if exists wh_trials_read on public.wh_trials;
create policy wh_trials_read on public.wh_trials for select to authenticated
  using (wh_is_ops() or wh_in_growth() or (trainer_id = (wh_me()).id and wh_is_member()));
drop policy if exists wh_trials_add on public.wh_trials;
create policy wh_trials_add on public.wh_trials for insert to authenticated with check (wh_in_growth());
drop policy if exists wh_trials_edit on public.wh_trials;
create policy wh_trials_edit on public.wh_trials for update to authenticated
  using (wh_is_ops() or wh_in_growth() or (trainer_id = (wh_me()).id and wh_is_member())) with check (wh_is_member());
drop policy if exists wh_trials_delete on public.wh_trials;
create policy wh_trials_delete on public.wh_trials for delete to authenticated using ((wh_me()).access = 'admin');

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'wh_trials') then
    alter publication supabase_realtime add table public.wh_trials;
  end if;
end $$;

-- =====================================================================
-- v26: to-dos given to someone by Mukhtar (to anyone) or the training head (to trainers).
--   They live beside the person's own list, so nobody edits anybody else's page.
--   The person ticks them off; both sides get an in-app alert; finished ones go in the day's report.
-- =====================================================================
create table if not exists public.wh_asks (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.wh_members(id) on delete cascade,
  from_id uuid references public.wh_members(id) on delete set null,
  title text not null check (btrim(title) <> '' and length(title) <= 300),
  note text not null default '' check (length(note) <= 2000),
  due date,
  done_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists wh_asks_member on public.wh_asks(member_id, done_at);
create index if not exists wh_asks_from on public.wh_asks(from_id, created_at);

-- Admins give to-dos to anyone but the owner. The training head gives them to trainers. Nobody else.
create or replace function public.wh_can_ask(p_member uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select m.id <> me.id and not m.is_owner
      and (me.access = 'admin' or (me.access = 'ops' and wh_is_head(me.role) and (m.access = 'trainer' or m.is_trainer)))
    from (select * from wh_me()) me, wh_members m where m.id = p_member), false)
$$;
revoke execute on function public.wh_can_ask(uuid) from public, anon;
grant execute on function public.wh_can_ask(uuid) to authenticated;

create or replace function public.wh_asks_before() returns trigger
language plpgsql security definer set search_path = public as $$
declare me uuid := (wh_me()).id;
begin
  if tg_op = 'INSERT' then
    new.from_id := me; new.done_at := null; new.created_at := now();
    return new;
  end if;
  new.member_id := old.member_id; new.created_at := old.created_at;
  if new.from_id is not null then new.from_id := old.from_id; end if;   -- null only when that person is removed
  if old.from_id is distinct from me then new.title := old.title; new.note := old.note; new.due := old.due; end if;
  if old.member_id is distinct from me then new.done_at := old.done_at;
  elsif new.done_at is not null and old.done_at is null then new.done_at := now(); end if;
  return new;
end $$;
revoke execute on function public.wh_asks_before() from public, anon, authenticated;
drop trigger if exists wh_asks_before on public.wh_asks;
create trigger wh_asks_before before insert or update on public.wh_asks for each row execute function wh_asks_before();

create or replace function public.wh_asks_after() returns trigger
language plpgsql security definer set search_path = public as $$
declare who text := coalesce((wh_me()).name, 'WorkHub');
begin
  if tg_op = 'DELETE' then
    if old.done_at is null then perform wh_tell(array[old.member_id], 'No longer needed: ' || old.title, who || ' took this to-do back', '/daily'); end if;
    return old;
  end if;
  if tg_op = 'INSERT' then
    perform wh_tell(array[new.member_id], 'New to-do from ' || who || ': ' || new.title, concat_ws(', ', 'due ' || to_char(new.due, 'Dy DD Mon'), nullif(new.note, '')), '/daily');
  elsif new.done_at is not null and old.done_at is null then
    perform wh_tell(array[new.from_id], who || ' finished: ' || new.title, '', '/daily');
  elsif new.done_at is null and old.done_at is null and (new.title, new.note, new.due) is distinct from (old.title, old.note, old.due) then
    perform wh_tell(array[new.member_id], who || ' changed a to-do: ' || new.title, concat_ws(', ', 'due ' || to_char(new.due, 'Dy DD Mon'), nullif(new.note, '')), '/daily');
  end if;
  return new;
end $$;
revoke execute on function public.wh_asks_after() from public, anon, authenticated;
drop trigger if exists wh_asks_after on public.wh_asks;
create trigger wh_asks_after after insert or update or delete on public.wh_asks for each row execute function wh_asks_after();

alter table public.wh_asks enable row level security;
revoke all on public.wh_asks from anon;
grant select, insert, update, delete on public.wh_asks to authenticated;
-- Read: whoever may read that person's day, and whoever gave it.
drop policy if exists wh_asks_read on public.wh_asks;
create policy wh_asks_read on public.wh_asks for select to authenticated using (from_id = (wh_me()).id or wh_sees_day(member_id));
drop policy if exists wh_asks_add on public.wh_asks;
create policy wh_asks_add on public.wh_asks for insert to authenticated with check (wh_can_ask(member_id));
drop policy if exists wh_asks_edit on public.wh_asks;
create policy wh_asks_edit on public.wh_asks for update to authenticated
  using (member_id = (wh_me()).id or from_id = (wh_me()).id) with check (member_id = (wh_me()).id or from_id = (wh_me()).id);
drop policy if exists wh_asks_delete on public.wh_asks;
create policy wh_asks_delete on public.wh_asks for delete to authenticated using (from_id = (wh_me()).id or (wh_me()).is_owner);

-- The end-of-day report also sends itself when the only thing finished was a to-do someone gave.
create or replace function public.wh_auto_ask_reports() returns integer
language plpgsql security definer set search_path = public as $$
declare local_now timestamp := now() at time zone 'Asia/Dubai'; n integer;
begin
  if local_now::time < '20:00' then return 0; end if;
  insert into wh_daily_reports (member_id, date, submitted_at, auto_sent)
  select distinct a.member_id, local_now::date, now(), true
  from wh_asks a join wh_members m on m.id = a.member_id and not m.is_owner
  where (a.done_at at time zone 'Asia/Dubai')::date = local_now::date
  on conflict (member_id, date) do update set submitted_at = excluded.submitted_at, auto_sent = true
    where wh_daily_reports.submitted_at is null;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.wh_auto_ask_reports() from public, anon, authenticated;
select cron.schedule('wh-automations', '*/15 * * * *', $$select public.wh_auto_daily_reports(), public.wh_auto_ask_reports(), public.wh_auto_tick(), public.wh_auto_feedback_tick()$$);

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'wh_asks') then
    alter publication supabase_realtime add table public.wh_asks;
  end if;
end $$;
-- =====================================================================
-- v27: moving, handing over or cancelling a class tells the trainer.
-- In-app alert only, never to the person who made the change.
-- =====================================================================
create or replace function public.wh_sessions_changed() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  today date := (now() at time zone 'Asia/Dubai')::date;
  child text := coalesce((select name from wh_students where id = new.student_id), 'student');
  slot text := to_char(new.date, 'Dy DD Mon') || ' at ' || to_char(new.start_time, 'HH24:MI');
  was text := to_char(old.date, 'Dy DD Mon') || ' at ' || to_char(old.start_time, 'HH24:MI');
  link text := '/sessions?open=' || new.id;
begin
  if old.status <> 'Scheduled' or greatest(old.date, new.date) < today then return new; end if;   -- history is only being corrected
  if new.status = 'Cancelled' then
    perform wh_tell(array[old.trainer_id], 'Class cancelled: ' || child, was, '/sessions');
  elsif new.status = 'Scheduled' and new.trainer_id is distinct from old.trainer_id then
    perform wh_tell(array[old.trainer_id], 'Class moved to another trainer: ' || child, was, '/sessions');
    perform wh_tell(array[new.trainer_id], 'New class for you: ' || child, concat_ws(', ', slot, nullif(new.location, '')), link);
  elsif new.status = 'Scheduled' and (new.date, new.start_time, new.end_time) is distinct from (old.date, old.start_time, old.end_time) then
    perform wh_tell(array[new.trainer_id], 'Class time changed: ' || child, 'Now ' || slot || ', was ' || was, link);
  elsif new.status = 'Scheduled' and new.location is distinct from old.location and new.location <> '' then
    perform wh_tell(array[new.trainer_id], 'Class place changed: ' || child, slot || ', now at ' || new.location, link);
  end if;
  return new;
end $$;
revoke execute on function public.wh_sessions_changed() from public, anon, authenticated;
drop trigger if exists wh_sessions_changed on public.wh_sessions;
create trigger wh_sessions_changed after update of trainer_id, date, start_time, end_time, location, status on public.wh_sessions
  for each row execute function public.wh_sessions_changed();
-- =====================================================================
-- v28: year-long plans and competitions.
-- A plan is a list of courses in order. Each student on it keeps their own copy of that order,
-- so one child can take a different path. The database keeps track of what is started and finished.
-- =====================================================================
create table if not exists public.wh_plans (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  audience text not null default '',
  course_ids uuid[] not null default '{}',
  note text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.wh_plan_students (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.wh_plans(id) on delete restrict,
  student_id uuid not null references public.wh_students(id) on delete cascade,
  course_ids uuid[] not null default '{}',
  start_date date,
  end_date date,
  status text not null default 'Active' check (status in ('Active','Paused','Completed','Stopped')),
  note text not null default '',
  started uuid[] not null default '{}',     -- kept by the database
  finished uuid[] not null default '{}',    -- kept by the database
  nudged uuid,                              -- the course whose end was already announced
  created_at timestamptz not null default now()
);
create unique index if not exists wh_plan_students_one on public.wh_plan_students(student_id) where status in ('Active','Paused');
create index if not exists wh_plan_students_plan on public.wh_plan_students(plan_id);

create or replace function public.wh_plan_students_before() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if cardinality(new.course_ids) = 0 then select course_ids into new.course_ids from wh_plans where id = new.plan_id; end if;
  new.started := array(select distinct course_id from wh_enrolments where student_id = new.student_id and status <> 'Cancelled');
  new.finished := array(select distinct course_id from wh_enrolments where student_id = new.student_id and status = 'Completed');
  return new;
end $$;
revoke execute on function public.wh_plan_students_before() from public, anon, authenticated;
drop trigger if exists wh_plan_students_before on public.wh_plan_students;
create trigger wh_plan_students_before before insert or update on public.wh_plan_students for each row execute function wh_plan_students_before();

-- A course started, finished or removed: refresh the student's plan.
create or replace function public.wh_enrolments_plan() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update wh_plan_students set started = '{}' where student_id = case when tg_op = 'DELETE' then old.student_id else new.student_id end and status in ('Active','Paused');
  return null;
end $$;
revoke execute on function public.wh_enrolments_plan() from public, anon, authenticated;
drop trigger if exists wh_enrolments_plan on public.wh_enrolments;
create trigger wh_enrolments_plan after insert or update of course_id, status, student_id or delete on public.wh_enrolments for each row execute function wh_enrolments_plan();

-- Two classes before a course ends, operations hears what comes next. Once for each course.
create or replace function public.wh_sessions_plan() returns trigger
language plpgsql security definer set search_path = public as $$
declare e wh_enrolments; p wh_plan_students; left_over int; nxt uuid; child text; ending text;
begin
  if new.status <> 'Completed' or (tg_op = 'UPDATE' and old.status = 'Completed') then return new; end if;
  select * into e from wh_enrolments where id = new.enrolment_id;
  if e.status <> 'Active' then return new; end if;
  left_over := e.sessions_planned - (select count(*) from wh_sessions where enrolment_id = e.id and status = 'Completed');
  if left_over > 2 then return new; end if;
  select * into p from wh_plan_students where student_id = e.student_id and status = 'Active' and e.course_id = any(course_ids) and nudged is distinct from e.course_id;
  if p.id is null then return new; end if;
  select c into nxt from unnest(p.course_ids) with ordinality u(c, n) where c <> all(p.started) and exists (select 1 from wh_courses where id = c) order by n limit 1;
  child := (select name from wh_students where id = e.student_id);
  ending := (select name from wh_courses where id = e.course_id) || case when left_over <= 0 then ' is finished' when left_over = 1 then ' has 1 class left' else ' has ' || left_over || ' classes left' end;
  if nxt is null then
    perform wh_tell(array(select id from wh_members where access = 'ops'), 'Year-long plan ending: ' || child, ending || ', and it is the last course. Talk to the parent about what comes after.', '/year-long?open=' || p.id);
  else
    perform wh_tell(array(select id from wh_members where access = 'ops'), 'Next course for ' || child || ': ' || (select name from wh_courses where id = nxt), ending || '. Choose the trainer and start it.', '/year-long?open=' || p.id);
  end if;
  update wh_plan_students set nudged = e.course_id where id = p.id;
  return new;
end $$;
revoke execute on function public.wh_sessions_plan() from public, anon, authenticated;
drop trigger if exists wh_sessions_plan on public.wh_sessions;
create trigger wh_sessions_plan after insert or update of status on public.wh_sessions for each row execute function wh_sessions_plan();

-- ---------- Competitions ----------
create table if not exists public.wh_competitions (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  season text not null default '',
  location text not null default '',
  register_by date,
  event_date date,
  end_date date,
  coach_id uuid references public.wh_members(id) on delete set null,
  link text not null default '',
  fee text not null default '',
  note text not null default '',
  reminded_on date,
  created_at timestamptz not null default now()
);
create table if not exists public.wh_competition_teams (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.wh_competitions(id) on delete cascade,
  name text not null check (btrim(name) <> ''),
  number text not null default '',
  coach_id uuid references public.wh_members(id) on delete set null,
  result text not null default '',
  created_at timestamptz not null default now()
);
create table if not exists public.wh_competition_entries (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.wh_competitions(id) on delete cascade,
  student_id uuid not null references public.wh_students(id) on delete cascade,
  team_id uuid references public.wh_competition_teams(id) on delete set null,
  status text not null default 'To register' check (status in ('To register','Registered','Withdrawn')),
  fee_paid boolean not null default false,
  consent boolean not null default false,
  note text not null default '',
  created_at timestamptz not null default now(),
  unique (competition_id, student_id)
);
create index if not exists wh_competition_teams_comp on public.wh_competition_teams(competition_id);
create index if not exists wh_competition_entries_student on public.wh_competition_entries(student_id);
create index if not exists wh_competition_entries_team on public.wh_competition_entries(team_id);

-- The coach of the whole competition, or of the student's team.
create or replace function public.wh_coaches_entry(p_competition uuid, p_team uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(exists (select 1 from wh_competitions c where c.id = p_competition and c.coach_id = (wh_me()).id)
      or exists (select 1 from wh_competition_teams t where t.id = p_team and t.coach_id = (wh_me()).id), false)
$$;
revoke execute on function public.wh_coaches_entry(uuid, uuid) from public, anon;
grant execute on function public.wh_coaches_entry(uuid, uuid) to authenticated;

-- Who may see a student: ops/admins, a trainer on one of the student's courses, or their competition coach.
create or replace function public.wh_can_see_student(p_student uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select wh_is_ops() or exists (select 1 from wh_enrolments e where e.student_id = p_student and e.trainer_id = (wh_me()).id and (wh_me()).id is not null)
    or exists (select 1 from wh_competition_entries n where n.student_id = p_student and n.status <> 'Withdrawn' and wh_coaches_entry(n.competition_id, n.team_id))
$$;
revoke execute on function public.wh_can_see_student(uuid) from public, anon;
grant execute on function public.wh_can_see_student(uuid) to authenticated;

create or replace function public.wh_competition_entries_before() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and (new.competition_id, new.student_id) is distinct from (old.competition_id, old.student_id) then
    raise exception 'Remove the student and add them to the other competition instead.';
  end if;
  if new.team_id is not null and not exists (select 1 from wh_competition_teams where id = new.team_id and competition_id = new.competition_id) then
    raise exception 'That team is not in this competition.';
  end if;
  return new;
end $$;
revoke execute on function public.wh_competition_entries_before() from public, anon, authenticated;
drop trigger if exists wh_competition_entries_before on public.wh_competition_entries;
create trigger wh_competition_entries_before before insert or update on public.wh_competition_entries for each row execute function wh_competition_entries_before();

-- The coach hears once about everyone added together, not once for each child.
create or replace function public.wh_competition_entries_told() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if tg_op = 'INSERT' then
    for r in select c.id, c.name, coalesce(t.coach_id, c.coach_id) as coach, count(*) n, string_agg(s.name, ', ' order by s.name) kids
             from added a join wh_competitions c on c.id = a.competition_id join wh_students s on s.id = a.student_id left join wh_competition_teams t on t.id = a.team_id
             group by 1, 2, 3 loop
      perform wh_tell(array[r.coach], r.name || ': ' || r.n || case when r.n = 1 then ' student added' else ' students added' end, r.kids, '/competitions/' || r.id);
    end loop;
  else
    for r in select c.id, c.name, t.name as team, t.coach_id as coach, string_agg(s.name, ', ' order by s.name) kids
             from added a join gone g on g.id = a.id join wh_competitions c on c.id = a.competition_id join wh_students s on s.id = a.student_id join wh_competition_teams t on t.id = a.team_id
             where a.team_id is distinct from g.team_id group by 1, 2, 3, 4 loop
      perform wh_tell(array[r.coach], 'New in your team ' || r.team || ': ' || r.kids, r.name, '/competitions/' || r.id);
    end loop;
  end if;
  return null;
end $$;
revoke execute on function public.wh_competition_entries_told() from public, anon, authenticated;
drop trigger if exists wh_competition_entries_added on public.wh_competition_entries;
create trigger wh_competition_entries_added after insert on public.wh_competition_entries referencing new table as added for each statement execute function wh_competition_entries_told();
drop trigger if exists wh_competition_entries_moved on public.wh_competition_entries;
create trigger wh_competition_entries_moved after update on public.wh_competition_entries referencing old table as gone new table as added for each statement execute function wh_competition_entries_told();

-- Registration is closing and someone is not registered: 14, 7, 3 and 1 days before, and on the day.
create or replace function public.wh_auto_competitions() returns integer
language plpgsql security definer set search_path = public as $$
declare local_now timestamp := now() at time zone 'Asia/Dubai'; c record; n integer := 0;
begin
  if local_now::time < '08:00' then return 0; end if;
  for c in select k.id, k.name, k.register_by, k.coach_id, count(e.id) waiting from wh_competitions k join wh_competition_entries e on e.competition_id = k.id and e.status = 'To register'
           where k.register_by - local_now::date in (0, 1, 3, 7, 14) and k.reminded_on is distinct from local_now::date group by k.id loop
    perform wh_tell(array(select id from wh_members where access = 'ops' or id = c.coach_id),
      'Registration for ' || c.name || case c.register_by - local_now::date when 0 then ' closes today' when 1 then ' closes tomorrow' else ' closes ' || to_char(c.register_by, 'Dy DD Mon') end,
      c.waiting || case when c.waiting = 1 then ' student is' else ' students are' end || ' not registered yet', '/competitions/' || c.id);
    update wh_competitions set reminded_on = local_now::date where id = c.id;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.wh_auto_competitions() from public, anon, authenticated;
select cron.schedule('wh-automations', '*/15 * * * *', $$select public.wh_auto_daily_reports(), public.wh_auto_ask_reports(), public.wh_auto_tick(), public.wh_auto_feedback_tick(), public.wh_auto_competitions()$$);

alter table public.wh_plans enable row level security;
alter table public.wh_plan_students enable row level security;
alter table public.wh_competitions enable row level security;
alter table public.wh_competition_teams enable row level security;
alter table public.wh_competition_entries enable row level security;
revoke all on public.wh_plans, public.wh_plan_students, public.wh_competitions, public.wh_competition_teams, public.wh_competition_entries from anon;
grant select, insert, update, delete on public.wh_plans, public.wh_plan_students, public.wh_competitions, public.wh_competition_teams, public.wh_competition_entries to authenticated;

drop policy if exists wh_plans_read on public.wh_plans;
create policy wh_plans_read on public.wh_plans for select to authenticated using (wh_is_member());
drop policy if exists wh_plans_write on public.wh_plans;
create policy wh_plans_write on public.wh_plans for all to authenticated using (wh_is_ops()) with check (wh_is_ops());
drop policy if exists wh_plan_students_read on public.wh_plan_students;
create policy wh_plan_students_read on public.wh_plan_students for select to authenticated using (wh_can_see_student(student_id));
drop policy if exists wh_plan_students_write on public.wh_plan_students;
create policy wh_plan_students_write on public.wh_plan_students for all to authenticated using (wh_is_ops()) with check (wh_is_ops());

-- Dates and team names are for everyone; which child is in it is not.
drop policy if exists wh_competitions_read on public.wh_competitions;
create policy wh_competitions_read on public.wh_competitions for select to authenticated using (wh_is_member());
drop policy if exists wh_competitions_write on public.wh_competitions;
create policy wh_competitions_write on public.wh_competitions for all to authenticated using (wh_is_ops()) with check (wh_is_ops());
drop policy if exists wh_competition_teams_read on public.wh_competition_teams;
create policy wh_competition_teams_read on public.wh_competition_teams for select to authenticated using (wh_is_member());
drop policy if exists wh_competition_teams_write on public.wh_competition_teams;
create policy wh_competition_teams_write on public.wh_competition_teams for all to authenticated using (wh_is_ops()) with check (wh_is_ops());
drop policy if exists wh_competition_entries_read on public.wh_competition_entries;
create policy wh_competition_entries_read on public.wh_competition_entries for select to authenticated using (wh_can_see_student(student_id));
drop policy if exists wh_competition_entries_write on public.wh_competition_entries;
create policy wh_competition_entries_write on public.wh_competition_entries for all to authenticated using (wh_is_ops()) with check (wh_is_ops());
-- A coach ticks off registration, consent and payment, and moves students between teams of the same competition.
drop policy if exists wh_competition_entries_coach on public.wh_competition_entries;
create policy wh_competition_entries_coach on public.wh_competition_entries for update to authenticated
  using (wh_coaches_entry(competition_id, team_id)) with check (wh_coaches_entry(competition_id, team_id));

do $$
declare t text;
begin
  foreach t in array array['wh_plans','wh_plan_students','wh_competitions','wh_competition_teams','wh_competition_entries'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- =====================================================================
-- v29: the Access page. The owner decides, area by area, who is in charge, who can look and who has no access.
--   wh_members.areas keeps only what differs from the person's usual level, e.g. {"competitions": "manage"}.
--   Admins always have everything. Only the owner can change areas. Alerts follow whoever is in charge.
-- Mirrored in src/data/areas.js: change both together.
-- =====================================================================
alter table public.wh_members add column if not exists areas jsonb not null default '{}'::jsonb;

-- The level someone has in an area: 'none', 'view' or 'manage'. In classes, 'view' means only their own classes.
create or replace function public.wh_area_of(m public.wh_members, p_area text) returns text
language sql immutable set search_path = public as $$
  select case
    when m.id is null then 'none'
    when m.access = 'admin' then 'manage'
    when m.areas ? p_area then m.areas ->> p_area
    when p_area in ('sales', 'marketing') then case when array_append(m.also_teams, m.team) && array['Sales', 'Marketing'] then 'manage' else 'none' end
    when m.access = 'ops' then 'manage'
    when p_area = 'classes' then case when m.access = 'trainer' or m.is_trainer then 'view' else 'none' end
    when p_area = 'competitions' then case when m.access = 'trainer' or m.is_trainer or 'Competitions' = any(m.also_teams) then 'view' else 'none' end
    when p_area = 'yearlong' then 'none'
    when p_area = 'content' and m.content_lead then 'manage'
    when p_area in ('workshops', 'content') then case when m.access = 'trainer' or m.is_trainer or m.content_lead or array_append(m.also_teams, m.team) && array['Operations', 'Technical'] then 'view' else 'none' end
    when p_area in ('courses', 'projects') then 'view'
    else 'none' end
$$;
create or replace function public.wh_area(p_area text) returns text
language sql stable security definer set search_path = public as $$ select wh_area_of(wh_me(), p_area) $$;
create or replace function public.wh_manages(p_area text) returns boolean
language sql stable security definer set search_path = public as $$ select coalesce(wh_area_of(wh_me(), p_area) = 'manage', false) $$;
-- For the server functions, which work for a person who is not logged in to the database.
create or replace function public.wh_area_for(p_member uuid, p_area text) returns text
language sql stable security definer set search_path = public as $$ select coalesce((select wh_area_of(m, p_area) from wh_members m where m.id = p_member), 'none') $$;
-- Who gets the alerts of an area. Admins only when nobody else is in charge.
create or replace function public.wh_in_charge(p_area text) returns uuid[]
language sql stable security definer set search_path = public as $$
  select case when exists (select 1 from wh_members m where m.access <> 'admin' and wh_area_of(m, p_area) = 'manage')
    then array(select m.id from wh_members m where m.access <> 'admin' and wh_area_of(m, p_area) = 'manage')
    else array(select m.id from wh_members m where m.access = 'admin') end
$$;
revoke execute on function public.wh_area_of(public.wh_members, text), public.wh_area(text), public.wh_manages(text), public.wh_area_for(uuid, text), public.wh_in_charge(text) from public, anon;
revoke execute on function public.wh_area_for(uuid, text), public.wh_in_charge(text) from authenticated;
grant execute on function public.wh_area_of(public.wh_members, text), public.wh_area(text), public.wh_manages(text) to authenticated;
grant execute on function public.wh_area_for(uuid, text) to service_role;

-- Only the owner changes areas, and only to levels that exist.
create or replace function public.wh_members_areas() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.areas is not distinct from old.areas then return new; end if;
  if tg_op = 'INSERT' and new.areas = '{}'::jsonb then return new; end if;
  if auth.uid() is not null and not wh_is_owner() then raise exception 'Only the owner can change access to an area.'; end if;
  if jsonb_typeof(new.areas) <> 'object' or exists (select 1 from jsonb_each_text(new.areas) a where coalesce(not case
      when a.key in ('workshops', 'competitions', 'content', 'classes') then a.value in ('none', 'view', 'manage')
      when a.key in ('courses', 'projects') then a.value in ('view', 'manage')
      when a.key in ('yearlong', 'sales', 'marketing') then a.value in ('none', 'manage') else false end, true)) then
    raise exception 'That access level does not exist.';
  end if;
  return new;
end $$;
drop trigger if exists wh_members_areas on public.wh_members;
create trigger wh_members_areas before insert or update of areas on public.wh_members for each row execute function public.wh_members_areas();

-- Tell people when they are put in charge of something, or no longer are.
create or replace function public.wh_members_areas_told() returns trigger
language plpgsql security definer set search_path = public as $$
declare a record;
begin
  for a in select * from (values ('workshops', 'Workshops', '/workshops'), ('competitions', 'Competitions', '/competitions'), ('yearlong', 'Year-long', '/year-long'),
      ('classes', 'Classes and students', '/sessions'), ('courses', 'Courses', '/courses'), ('content', 'Content', '/content'), ('projects', 'Projects', '/projects'),
      ('sales', 'Sales', '/sales'), ('marketing', 'Marketing', '/marketing')) v(area, label, link) loop
    if (wh_area_of(new, a.area) = 'manage') is distinct from (wh_area_of(old, a.area) = 'manage') then
      if wh_area_of(new, a.area) = 'manage' then
        perform wh_tell(array[new.id], case when a.area in ('sales', 'marketing') then 'You now work in ' else 'You are now in charge of ' end || a.label, '', a.link);
      else
        perform wh_tell(array[new.id], 'You no longer look after ' || a.label, '', '/');
      end if;
    end if;
  end loop;
  return null;
end $$;
drop trigger if exists wh_members_areas_told on public.wh_members;
create trigger wh_members_areas_told after update of areas on public.wh_members for each row when (new.areas is distinct from old.areas) execute function public.wh_members_areas_told();
revoke execute on function public.wh_members_areas(), public.wh_members_areas_told() from public, anon, authenticated;

-- The older checks now ask about the area instead of the job.
create or replace function public.wh_in_growth() returns boolean
language sql stable security definer set search_path = public as $$ select wh_manages('sales') or wh_manages('marketing') $$;
create or replace function public.wh_is_content() returns boolean
language sql stable security definer set search_path = public as $$ select wh_manages('content') $$;
create or replace function public.wh_in_delivery() returns boolean
language sql stable security definer set search_path = public as $$ select wh_area('content') <> 'none' $$;
-- Registering students or planning their year needs the student list, so those two areas see it as well.
create or replace function public.wh_can_see_student(p_student uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select wh_manages('classes') or wh_manages('yearlong') or wh_manages('competitions')
    or exists (select 1 from wh_enrolments e where e.student_id = p_student and e.trainer_id = (wh_me()).id and (wh_me()).id is not null)
    or exists (select 1 from wh_competition_entries n where n.student_id = p_student and n.status <> 'Withdrawn' and wh_coaches_entry(n.competition_id, n.team_id))
$$;

do $$
declare f record; src text; fresh text;
begin
  for f in select * from (values
      ('wh_sessions_before', 'wh_is_ops()', 'wh_manages(''classes'')'),
      ('wh_students_google', 'wh_is_ops()', 'wh_manages(''classes'')'),
      ('wh_trials_before', 'wh_is_ops()', 'wh_manages(''classes'')'),
      ('wh_trials_before', 'wh_in_growth()', 'wh_manages(''sales'')'),
      ('wh_can_add_issue', 'wh_is_ops()', 'wh_manages(''projects'')'),
      ('wh_trials_after', 'array(select id from wh_members where access = ''ops'')', 'wh_in_charge(''classes'')'),
      ('wh_leads_paid', 'array(select id from wh_members where access = ''ops'')', 'wh_in_charge(''classes'')'),
      ('wh_sessions_plan', 'array(select id from wh_members where access = ''ops'')', 'wh_in_charge(''yearlong'')'),
      ('wh_auto_competitions', 'array(select id from wh_members where access = ''ops'' or id = c.coach_id)', 'wh_in_charge(''competitions'') || c.coach_id')
    ) v(fn, was, now) loop
    src := pg_get_functiondef(to_regproc('public.' || f.fn));
    if strpos(src, f.now) > 0 then continue; end if;   -- already done
    fresh := replace(src, f.was, f.now);
    if fresh = src then raise exception 'v29: % is not what was expected', f.fn; end if;
    execute fresh;
  end loop;
end $$;

-- Who can read and change what. "(select ...)" asks once per query instead of once per row.
drop policy if exists wh_trainings_all on public.wh_trainings;
drop policy if exists wh_trainings_read on public.wh_trainings;
drop policy if exists wh_trainings_write on public.wh_trainings;
drop policy if exists wh_trainings_own on public.wh_trainings;
create policy wh_trainings_read on public.wh_trainings for select to authenticated using ((select wh_area('workshops')) <> 'none' or trainer_id = (select (wh_me()).id));
create policy wh_trainings_write on public.wh_trainings for all to authenticated using ((select wh_manages('workshops'))) with check ((select wh_manages('workshops')));
create policy wh_trainings_own on public.wh_trainings for update to authenticated using (trainer_id = (select (wh_me()).id)) with check (trainer_id = (select (wh_me()).id));

alter policy wh_content_read on public.wh_content using ((select wh_area('content')) <> 'none' or owner_id = (select (wh_me()).id) or reviewer_id = (select (wh_me()).id));

alter policy wh_competitions_read on public.wh_competitions using ((select wh_area('competitions')) <> 'none' or coach_id = (select (wh_me()).id));
alter policy wh_competition_teams_read on public.wh_competition_teams using ((select wh_area('competitions')) <> 'none' or coach_id = (select (wh_me()).id));
alter policy wh_competitions_write on public.wh_competitions using ((select wh_manages('competitions'))) with check ((select wh_manages('competitions')));
alter policy wh_competition_teams_write on public.wh_competition_teams using ((select wh_manages('competitions'))) with check ((select wh_manages('competitions')));
alter policy wh_competition_entries_write on public.wh_competition_entries using ((select wh_manages('competitions'))) with check ((select wh_manages('competitions')));

alter policy wh_plans_write on public.wh_plans using ((select wh_manages('yearlong'))) with check ((select wh_manages('yearlong')));
alter policy wh_plan_students_write on public.wh_plan_students using ((select wh_manages('yearlong'))) with check ((select wh_manages('yearlong')));

alter policy wh_students_write on public.wh_students using ((select wh_manages('classes'))) with check ((select wh_manages('classes')));
alter policy wh_enrolments_read on public.wh_enrolments using ((select wh_manages('classes') or wh_manages('yearlong')) or trainer_id = (select (wh_me()).id));
alter policy wh_enrolments_write on public.wh_enrolments using ((select wh_manages('classes') or wh_manages('yearlong'))) with check ((select wh_manages('classes') or wh_manages('yearlong')));
alter policy wh_sessions_read on public.wh_sessions using ((select wh_manages('classes') or wh_manages('yearlong')) or trainer_id = (select (wh_me()).id));
alter policy wh_sessions_add on public.wh_sessions with check ((select wh_manages('classes')));
alter policy wh_sessions_edit on public.wh_sessions using ((select wh_manages('classes')) or trainer_id = (select (wh_me()).id)) with check (wh_is_member());
alter policy wh_sessions_delete on public.wh_sessions using ((select wh_manages('classes')));
alter policy wh_availability_write on public.wh_availability using (member_id = (select (wh_me()).id) or (select wh_manages('classes'))) with check (member_id = (select (wh_me()).id) or (select wh_manages('classes')));
alter policy wh_trials_add on public.wh_trials with check ((select wh_manages('sales')));
alter policy wh_trials_read on public.wh_trials using ((select wh_manages('classes') or wh_manages('sales')) or trainer_id = (select (wh_me()).id));
alter policy wh_trials_edit on public.wh_trials using ((select wh_manages('classes') or wh_manages('sales')) or trainer_id = (select (wh_me()).id)) with check (wh_is_member());

alter policy wh_courses_write on public.wh_courses using ((select wh_manages('courses'))) with check ((select wh_manages('courses')));
alter policy wh_programs_write on public.wh_programs using ((select wh_manages('courses') or wh_in_growth())) with check ((select wh_manages('courses') or wh_in_growth()));

alter policy wh_projects_add on public.wh_projects with check ((select wh_manages('projects')));
alter policy wh_projects_edit on public.wh_projects using ((select wh_manages('projects')) or owner_id = (select (wh_me()).id));
alter policy wh_projects_delete on public.wh_projects using ((select wh_manages('projects')));
alter policy wh_tasks_delete on public.wh_tasks using ((select wh_manages('projects')) or reporter_id = (select (wh_me()).id)
  or exists (select 1 from wh_projects p where p.id = wh_tasks.project_id and p.owner_id = (wh_me()).id));

alter policy wh_leads_all on public.wh_leads using ((select wh_manages('sales'))) with check ((select wh_manages('sales')));
alter policy wh_campaigns_all on public.wh_campaigns using ((select wh_manages('marketing'))) with check ((select wh_manages('marketing')));
alter policy wh_mkt_content_all on public.wh_mkt_content using ((select wh_manages('marketing'))) with check ((select wh_manages('marketing')));
alter policy wh_activities_all on public.wh_activities using ((select wh_manages('marketing'))) with check ((select wh_manages('marketing')));
alter policy wh_website_log_all on public.wh_website_log using ((select wh_manages('marketing'))) with check ((select wh_manages('marketing')));
-- =====================================================================
-- v30: six updates asked for on 29 December.
--   * After-school activities and school programs (area "schools"): groups, session logs, weekly and monthly reports
--   * Photos for each class, and files for school programs, in a private bucket only the right people can open
--   * Operations hears when a trainer has finished the day with every report in
--   * Whoever runs the classes hears when a student has 6 classes with reports: time for the mid-course feedback
--   * The trainer is asked for the trial report as soon as the trial ends
-- =====================================================================

-- ---------- The new area. Mirrored in src/data/areas.js. In schools, 'view' means only the schools someone is assigned to.
create or replace function public.wh_area_of(m public.wh_members, p_area text) returns text
language sql immutable set search_path = public as $$
  select case
    when m.id is null then 'none'
    when m.access = 'admin' then 'manage'
    when m.areas ? p_area then m.areas ->> p_area
    when p_area in ('sales', 'marketing') then case when array_append(m.also_teams, m.team) && array['Sales', 'Marketing'] then 'manage' else 'none' end
    when m.access = 'ops' then 'manage'
    when p_area in ('classes', 'schools') then case when m.access = 'trainer' or m.is_trainer then 'view' else 'none' end
    when p_area = 'competitions' then case when m.access = 'trainer' or m.is_trainer or 'Competitions' = any(m.also_teams) then 'view' else 'none' end
    when p_area = 'yearlong' then 'none'
    when p_area = 'content' and m.content_lead then 'manage'
    when p_area in ('workshops', 'content') then case when m.access = 'trainer' or m.is_trainer or m.content_lead or array_append(m.also_teams, m.team) && array['Operations', 'Technical'] then 'view' else 'none' end
    when p_area in ('courses', 'projects') then 'view'
    else 'none' end
$$;
do $$
declare f record; src text; fresh text;
begin
  for f in select * from (values
      ('wh_members_areas', '''content'', ''classes'')', '''content'', ''classes'', ''schools'')'),
      ('wh_members_areas_told', '(''courses'', ''Courses'', ''/courses''),', '(''courses'', ''Courses'', ''/courses''), (''schools'', ''Schools'', ''/schools''),')
    ) v(fn, was, now) loop
    src := pg_get_functiondef(to_regproc('public.' || f.fn));
    if strpos(src, f.now) > 0 then continue; end if;   -- already done
    fresh := replace(src, f.was, f.now);
    if fresh = src then raise exception 'v30: % is not what was expected', f.fn; end if;
    execute fresh;
  end loop;
end $$;

-- ---------- Alerts that go out once
create table if not exists public.wh_told_once (key text primary key, created_at timestamptz not null default now());
alter table public.wh_told_once enable row level security;   -- no policies: only the functions below touch it
revoke all on public.wh_told_once from anon, authenticated;
create or replace function public.wh_once(p_key text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  insert into wh_told_once (key) values (p_key) on conflict do nothing;
  return found;
end $$;
revoke execute on function public.wh_once(text) from public, anon, authenticated;

-- ---------- Schools
create table if not exists public.wh_school_groups (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('activity', 'program')),
  school text not null check (btrim(school) <> ''),
  name text not null check (btrim(name) <> ''),
  grades text not null default '',
  trainer_ids uuid[] not null default '{}',
  days int[] not null default '{}' check (days <@ array[0,1,2,3,4,5,6]),   -- 0 is Monday, as in wh_availability
  start_time time, end_time time,
  start_date date, end_date date,
  students text[] not null default '{}',
  report_every text not null default 'week' check (report_every in ('week', 'month')),
  status text not null default 'Active' check (status in ('Active', 'Paused', 'Finished')),
  note text not null default '',
  created_at timestamptz not null default now(),
  check (end_time > start_time)
);
create table if not exists public.wh_school_logs (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.wh_school_groups(id) on delete cascade,
  trainer_id uuid references public.wh_members(id) on delete set null,
  kind text not null check (kind in ('session', 'week', 'month')),
  date date not null,          -- the day of a session, the Monday of a week, the first of a month
  start_time time, end_time time,
  held boolean not null default true,
  covered text not null default '',
  activities text not null default '',
  next text not null default '',
  attendance jsonb not null default '{}'::jsonb check (jsonb_typeof(attendance) = 'object'),   -- {"Name": "Present"}
  headcount int check (headcount between 0 and 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (group_id, kind, date, trainer_id)
);
create index if not exists wh_school_logs_day on public.wh_school_logs(group_id, date);

create or replace function public.wh_in_school(p_group uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select wh_manages('schools') or exists (select 1 from wh_school_groups g where g.id = p_group and (wh_me()).id = any(g.trainer_ids))
$$;
revoke execute on function public.wh_in_school(uuid) from public, anon;
grant execute on function public.wh_in_school(uuid) to authenticated;

-- A trainer keeps the list of students and the note of their own group. Everything else belongs to whoever is in charge.
create or replace function public.wh_school_groups_before() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.created_at := old.created_at; new.kind := old.kind;
  if auth.uid() is not null and not wh_manages('schools') then
    new := jsonb_populate_record(old, jsonb_build_object('students', to_jsonb(new.students), 'note', new.note));
  end if;
  return new;
end $$;
drop trigger if exists wh_school_groups_before on public.wh_school_groups;
create trigger wh_school_groups_before before update on public.wh_school_groups for each row execute function public.wh_school_groups_before();

create or replace function public.wh_school_groups_after() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform wh_tell(array(select unnest(new.trainer_ids) except select unnest(case when tg_op = 'UPDATE' then old.trainer_ids else '{}' end)),
    'You are assigned to ' || new.name || ', ' || new.school, case new.kind when 'activity' then 'Add attendance and a short report after each session' else 'Add a report every ' || new.report_every end, '/schools/' || new.id);
  return null;
end $$;
drop trigger if exists wh_school_groups_after on public.wh_school_groups;
create trigger wh_school_groups_after after insert or update of trainer_ids on public.wh_school_groups for each row execute function public.wh_school_groups_after();

create or replace function public.wh_school_logs_before() returns trigger
language plpgsql security definer set search_path = public as $$
declare g wh_school_groups; me uuid := (wh_me()).id;
begin
  if tg_op = 'UPDATE' then new.group_id := old.group_id; new.kind := old.kind; new.created_at := old.created_at; end if;
  select * into g from wh_school_groups where id = new.group_id;
  if (g.kind = 'activity') <> (new.kind = 'session') then raise exception 'That kind of report does not belong here.'; end if;
  if tg_op = 'INSERT' then
    new.created_at := now();
    if new.trainer_id is null or not wh_manages('schools') then new.trainer_id := me; end if;
  elsif new.trainer_id is not null and not wh_manages('schools') then new.trainer_id := old.trainer_id;
  end if;
  if new.kind = 'week' then new.date := date_trunc('week', new.date)::date; elsif new.kind = 'month' then new.date := date_trunc('month', new.date)::date; end if;
  if new.held and btrim(new.covered) = '' then raise exception 'Write what was covered first.'; end if;
  if not new.held then new.attendance := '{}'; new.headcount := null; end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists wh_school_logs_before on public.wh_school_logs;
create trigger wh_school_logs_before before insert or update on public.wh_school_logs for each row execute function public.wh_school_logs_before();

-- ---------- Has a trainer finished the day? Classes, trials and after-school sessions all count.
create or replace function public.wh_day_check(p_trainer uuid, p_date date) returns void
language plpgsql security definer set search_path = public as $$
declare
  today date := (now() at time zone 'Asia/Dubai')::date; clubs uuid[]; waiting int; done int; who text;
begin
  if p_trainer is null or p_date > today or p_date < today - 7 then return; end if;
  clubs := array(select g.id from wh_school_groups g where g.kind = 'activity' and g.status = 'Active' and p_trainer = any(g.trainer_ids)
    and (extract(isodow from p_date)::int - 1) = any(g.days) and p_date >= greatest(g.start_date, (g.created_at at time zone 'Asia/Dubai')::date) and p_date <= coalesce(g.end_date, p_date));
  waiting := (select count(*) from wh_sessions where trainer_id = p_trainer and date = p_date and status = 'Scheduled')
        + (select count(*) from wh_trials where trainer_id = p_trainer and date = p_date and status = 'Booked')
        + (select count(*) from unnest(clubs) c where not exists (select 1 from wh_school_logs l where l.group_id = c and l.kind = 'session' and l.date = p_date));
  done := (select count(*) from wh_sessions where trainer_id = p_trainer and date = p_date and status in ('Completed', 'Missed'))
        + (select count(*) from wh_trials where trainer_id = p_trainer and date = p_date and status in ('Done', 'No-show'))
        + (select count(*) from wh_school_logs l join wh_school_groups g on g.id = l.group_id where l.kind = 'session' and l.date = p_date and (l.trainer_id = p_trainer or g.id = any(clubs)));
  if waiting > 0 or done = 0 or not wh_once('day:' || p_trainer || ':' || p_date) then return; end if;
  who := (select name from wh_members where id = p_trainer);
  perform wh_tell(wh_in_charge('classes'),
    who || case when p_date = today then ' has finished for today' else ' has sent all reports for ' || to_char(p_date, 'Dy DD Mon') end,
    done || case when done = 1 then ' class, report is in' else ' classes, all reports are in' end, '/sessions?trainer=' || p_trainer || '&date=' || p_date);
end $$;

create or replace function public.wh_sessions_reported() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int; e wh_enrolments;
begin
  if new.status in ('Completed', 'Missed') and new.status is distinct from old.status then perform wh_day_check(new.trainer_id, new.date); end if;
  if new.status = 'Completed' and btrim(new.feedback) <> '' then
    select count(*) into n from wh_sessions s where s.enrolment_id = new.enrolment_id and s.status = 'Completed' and btrim(s.feedback) <> '';
    select * into e from wh_enrolments where id = new.enrolment_id;
    if n >= 6 and e.midcourse_sent_at is null and e.status = 'Active' and wh_once('mid:' || new.enrolment_id) then
      perform wh_tell(wh_in_charge('classes'), 'Mid-course feedback: ' || (select name from wh_students where id = new.student_id),
        '6 classes done and all 6 reports are in. Check the report and send it to the parents.', '/students/' || new.student_id || '/report');
    end if;
  end if;
  return null;
end $$;
alter table public.wh_enrolments add column if not exists midcourse_sent_at timestamptz;
drop trigger if exists wh_sessions_reported on public.wh_sessions;
create trigger wh_sessions_reported after update of status, feedback on public.wh_sessions for each row execute function public.wh_sessions_reported();

create or replace function public.wh_trials_reported() returns trigger
language plpgsql security definer set search_path = public as $$
begin perform wh_day_check(new.trainer_id, new.date); return null; end $$;
drop trigger if exists wh_trials_reported on public.wh_trials;
create trigger wh_trials_reported after update of status on public.wh_trials for each row
  when (new.status in ('Done', 'No-show') and new.status is distinct from old.status) execute function public.wh_trials_reported();

create or replace function public.wh_school_logs_after() returns trigger
language plpgsql security definer set search_path = public as $$
declare g wh_school_groups; t uuid;
begin
  select * into g from wh_school_groups where id = new.group_id;
  if new.kind = 'session' then
    for t in select unnest(g.trainer_ids) loop perform wh_day_check(t, new.date); end loop;
  else
    perform wh_tell(wh_in_charge('schools'), case new.kind when 'week' then 'Weekly' else 'Monthly' end || ' report: ' || g.name || ', ' || g.school,
      'From ' || coalesce((select name from wh_members where id = new.trainer_id), 'a trainer'), '/schools/' || g.id);
  end if;
  return null;
end $$;
drop trigger if exists wh_school_logs_after on public.wh_school_logs;
create trigger wh_school_logs_after after insert on public.wh_school_logs for each row execute function public.wh_school_logs_after();

-- ---------- Reminders
-- The trainer is asked for a trial report as soon as the trial ends; a class report, and the training head, an hour later.
create or replace function public.wh_auto_feedback_tick() returns integer
language plpgsql security definer set search_path = public as $$
declare
  a wh_automations; s wh_sessions; t wh_trials;
  local_now timestamp := now() at time zone 'Asia/Dubai';
  n integer := 0;
begin
  if local_now::time < '08:00' then return 0; end if;   -- nobody needs this at night
  for a in select * from wh_automations where enabled and trigger = 'feedback_missing' loop
    for s in select * from wh_sessions where status = 'Scheduled' and date >= local_now::date - 7
               and date + end_time + interval '1 hour' <= local_now order by date, start_time loop
      if wh_auto_run(a, wh_auto_session_ctx(s) || jsonb_build_object('default_message', 'No report yet: {student}, {date} at {time}, with {trainer}'),
                     'feedback:' || s.id || ':' || local_now::date) then n := n + 1; end if;
    end loop;
    for t in select * from wh_trials where status = 'Booked' and date >= local_now::date - 7
               and date + end_time + case when a.params -> 'who' = '["trainer"]'::jsonb then interval '0' else interval '1 hour' end <= local_now order by date, start_time loop
      if wh_auto_run(a, jsonb_build_object('kind', 'trial', 'id', t.id, 'title', t.child_name || ' (trial)', 'student', t.child_name || ' (trial)',
                       'trainer_id', t.trainer_id, 'trainer', coalesce((select name from wh_members where id = t.trainer_id), ''),
                       'date', to_char(t.date, 'Dy Mon DD'), 'time', to_char(t.start_time, 'HH24:MI'), 'link', '/sessions?open=' || t.id,
                       'detail', to_char(t.date, 'Dy Mon DD') || ', ' || to_char(t.start_time, 'HH24:MI'),
                       'default_message', 'No report yet: {student}, {date} at {time}, with {trainer}'),
                     'feedback:' || t.id || ':' || local_now::date) then n := n + 1; end if;
    end loop;
  end loop;
  return n;
end $$;

-- After-school: the trainer the same day, whoever is in charge the next. Programs: Friday 2 PM, or 2 PM on the last day of the month.
create or replace function public.wh_auto_schools() returns integer
language plpgsql security definer set search_path = public as $$
declare local_now timestamp := now() at time zone 'Asia/Dubai'; g wh_school_groups; d date; n integer := 0;
begin
  if local_now::time < '08:00' then return 0; end if;
  for g in select * from wh_school_groups where status = 'Active' and cardinality(trainer_ids) > 0 loop
    if g.kind = 'activity' then
      foreach d in array array[local_now::date, local_now::date - 1] loop
        if (extract(isodow from d)::int - 1) = any(g.days) and d >= greatest(g.start_date, (g.created_at at time zone 'Asia/Dubai')::date) and d <= coalesce(g.end_date, d)
           and d + coalesce(g.end_time, '18:00') <= local_now
           and not exists (select 1 from wh_school_logs l where l.group_id = g.id and l.kind = 'session' and l.date = d) then
          if wh_once('club:' || g.id || ':' || d) then
            perform wh_tell(g.trainer_ids, 'Add the report: ' || g.name || ', ' || g.school, to_char(d, 'Dy DD Mon') || ', attendance and what you covered', '/schools/' || g.id || '?add=' || d);
            n := n + 1;
          end if;
          if d < local_now::date and wh_once('clubhead:' || g.id || ':' || d) then
            perform wh_tell(wh_in_charge('schools'), 'No report yet: ' || g.name || ', ' || g.school, to_char(d, 'Dy DD Mon'), '/schools/' || g.id);
            n := n + 1;
          end if;
        end if;
      end loop;
    elsif local_now::time >= '14:00' and local_now::date >= coalesce(g.start_date, local_now::date) and local_now::date <= coalesce(g.end_date, local_now::date)
        and (case g.report_every when 'week' then extract(isodow from local_now) = 5 else local_now::date = (date_trunc('month', local_now) + interval '1 month - 1 day')::date end)
        and not exists (select 1 from wh_school_logs l where l.group_id = g.id and l.kind = g.report_every and l.date = date_trunc(g.report_every, local_now)::date)
        and wh_once('program:' || g.id || ':' || local_now::date) then
      perform wh_tell(g.trainer_ids, 'This ' || g.report_every || '''s report: ' || g.name || ', ' || g.school, 'What you covered, and the slides you used', '/schools/' || g.id || '?add=' || local_now::date);
      n := n + 1;
    end if;
  end loop;
  delete from wh_told_once where created_at < now() - interval '60 days' and key not like 'mid:%';
  return n;
end $$;
select cron.schedule('wh-automations', '*/15 * * * *', $$select public.wh_auto_daily_reports(), public.wh_auto_ask_reports(), public.wh_auto_tick(), public.wh_auto_feedback_tick(), public.wh_auto_competitions(), public.wh_auto_schools()$$);

revoke execute on function public.wh_school_groups_before(), public.wh_school_groups_after(), public.wh_school_logs_before(), public.wh_school_logs_after(),
  public.wh_day_check(uuid, date), public.wh_sessions_reported(), public.wh_trials_reported(), public.wh_auto_feedback_tick(), public.wh_auto_schools() from public, anon, authenticated;

-- ---------- Photos of a class, and files of a school group or one of its reports
create table if not exists public.wh_media (
  id uuid primary key default gen_random_uuid(),
  session_id uuid references public.wh_sessions(id) on delete cascade,
  log_id uuid references public.wh_school_logs(id) on delete cascade,
  group_id uuid references public.wh_school_groups(id) on delete cascade,
  kind text not null check (kind in ('photo', 'file', 'link')),
  name text not null default '',
  url text not null default '',
  path text not null default '',
  size bigint not null default 0,
  mime text not null default '',
  author_id uuid references public.wh_members(id) on delete set null,
  created_at timestamptz not null default now(),
  check (num_nonnulls(session_id, log_id, group_id) = 1),
  check (case when kind = 'link' then url ~* '^https?://' and path = '' else path <> '' and url = '' end)
);
create index if not exists wh_media_session on public.wh_media(session_id);
create index if not exists wh_media_log on public.wh_media(log_id);
create index if not exists wh_media_group on public.wh_media(group_id);

-- Who may open or add the files of a class, a report or a group. Never Sales, never other trainers.
create or replace function public.wh_media_may(p_kind text, p_id uuid, p_write boolean) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((wh_me()).id is not null and case p_kind
    when 'session' then wh_manages('classes') or (not p_write and wh_manages('yearlong')) or exists (select 1 from wh_sessions s where s.id = p_id and s.trainer_id = (wh_me()).id)
    when 'log' then wh_in_school((select l.group_id from wh_school_logs l where l.id = p_id))
    when 'group' then wh_in_school(p_id)
    else false end, false)
$$;
-- The same for a file in storage, named session/<id>/..., log/<id>/... or group/<id>/...
create or replace function public.wh_media_path(p_name text, p_write boolean) returns boolean
language sql stable security definer set search_path = public as $$
  select case when p_name ~ '^(session|log|group)/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[^/]+$'
    then wh_media_may(split_part(p_name, '/', 1), split_part(p_name, '/', 2)::uuid, p_write) else false end
$$;
revoke execute on function public.wh_media_may(text, uuid, boolean), public.wh_media_path(text, boolean) from public, anon;
grant execute on function public.wh_media_may(text, uuid, boolean), public.wh_media_path(text, boolean) to authenticated;

create or replace function public.wh_media_before() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.author_id := (wh_me()).id; new.created_at := now();
  -- A row can only point at a file of the same class, report or group.
  if new.kind <> 'link' and new.path not like (case when new.session_id is not null then 'session/' || new.session_id when new.log_id is not null then 'log/' || new.log_id else 'group/' || new.group_id end) || '/%' then
    raise exception 'That file belongs somewhere else.';
  end if;
  return new;
end $$;
revoke execute on function public.wh_media_before() from public, anon, authenticated;
drop trigger if exists wh_media_before on public.wh_media;
create trigger wh_media_before before insert on public.wh_media for each row execute function public.wh_media_before();

insert into storage.buckets (id, name, public, file_size_limit) values ('wh-media', 'wh-media', false, 52428800) on conflict (id) do nothing;
drop policy if exists wh_media_files_read on storage.objects;
create policy wh_media_files_read on storage.objects for select to authenticated using (bucket_id = 'wh-media'
  and (public.wh_media_path(name, false) or (select case split_part(name, '/', 1) when 'session' then public.wh_manages('classes') else public.wh_manages('schools') end)));
drop policy if exists wh_media_files_add on storage.objects;
create policy wh_media_files_add on storage.objects for insert to authenticated with check (bucket_id = 'wh-media' and public.wh_media_path(name, true));
drop policy if exists wh_media_files_delete on storage.objects;
create policy wh_media_files_delete on storage.objects for delete to authenticated using (bucket_id = 'wh-media'
  and ((owner_id = auth.uid()::text and public.wh_media_path(name, true)) or (select case split_part(name, '/', 1) when 'session' then public.wh_manages('classes') else public.wh_manages('schools') end)));

-- ---------- Who can read and change what
alter table public.wh_school_groups enable row level security;
alter table public.wh_school_logs enable row level security;
alter table public.wh_media enable row level security;
revoke all on public.wh_school_groups, public.wh_school_logs, public.wh_media from anon;
grant select, insert, update, delete on public.wh_school_groups, public.wh_school_logs to authenticated;
grant select, insert, delete on public.wh_media to authenticated;

drop policy if exists wh_school_groups_read on public.wh_school_groups;
create policy wh_school_groups_read on public.wh_school_groups for select to authenticated using ((select wh_manages('schools')) or (select (wh_me()).id) = any(trainer_ids));
drop policy if exists wh_school_groups_write on public.wh_school_groups;
create policy wh_school_groups_write on public.wh_school_groups for all to authenticated using ((select wh_manages('schools'))) with check ((select wh_manages('schools')));
drop policy if exists wh_school_groups_own on public.wh_school_groups;
create policy wh_school_groups_own on public.wh_school_groups for update to authenticated using ((select (wh_me()).id) = any(trainer_ids)) with check ((select (wh_me()).id) = any(trainer_ids));

drop policy if exists wh_school_logs_read on public.wh_school_logs;
create policy wh_school_logs_read on public.wh_school_logs for select to authenticated using (wh_in_school(group_id));
drop policy if exists wh_school_logs_add on public.wh_school_logs;
create policy wh_school_logs_add on public.wh_school_logs for insert to authenticated with check (wh_in_school(group_id));
drop policy if exists wh_school_logs_edit on public.wh_school_logs;
create policy wh_school_logs_edit on public.wh_school_logs for update to authenticated
  using ((select wh_manages('schools')) or (trainer_id = (select (wh_me()).id) and wh_in_school(group_id))) with check (wh_in_school(group_id));
drop policy if exists wh_school_logs_delete on public.wh_school_logs;
create policy wh_school_logs_delete on public.wh_school_logs for delete to authenticated
  using ((select wh_manages('schools')) or (trainer_id = (select (wh_me()).id) and wh_in_school(group_id)));

drop policy if exists wh_media_read on public.wh_media;
create policy wh_media_read on public.wh_media for select to authenticated using (
  wh_media_may(case when session_id is not null then 'session' when log_id is not null then 'log' else 'group' end, coalesce(session_id, log_id, group_id), false));
drop policy if exists wh_media_add on public.wh_media;
create policy wh_media_add on public.wh_media for insert to authenticated with check (
  wh_media_may(case when session_id is not null then 'session' when log_id is not null then 'log' else 'group' end, coalesce(session_id, log_id, group_id), true));
drop policy if exists wh_media_delete on public.wh_media;
create policy wh_media_delete on public.wh_media for delete to authenticated using (
  author_id = (select (wh_me()).id) or case when session_id is not null then (select wh_manages('classes')) else (select wh_manages('schools')) end);

do $$
declare t text;
begin
  foreach t in array array['wh_school_groups', 'wh_school_logs', 'wh_media'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
-- =====================================================================
-- v31: every access option in every area. Levels, lowest first:
--   none    No access       the page is hidden; what is assigned to the person still reaches them
--   own     Own only        only what is theirs (their classes, their enquiries, the projects they are in)
--   view    Can view        sees everything there, changes nothing except what is assigned to them
--   work    Works here      adds and changes everything, can't delete the main records, gets no alerts for the area
--   manage  In charge       everything, and gets the alerts
-- Mirrored in src/data/areas.js: change both together.
-- =====================================================================
do $$   -- until now 'view' meant "own only" in classes and schools; runs once, before the levels change below
begin
  if strpos(pg_get_functiondef('public.wh_area_of(public.wh_members, text)'::regprocedure), '''own''') = 0 then
    update wh_members set areas = areas || case when areas ->> 'classes' = 'view' then '{"classes":"own"}'::jsonb else '{}' end || case when areas ->> 'schools' = 'view' then '{"schools":"own"}'::jsonb else '{}' end
    where 'view' in (areas ->> 'classes', areas ->> 'schools');
  end if;
end $$;

create or replace function public.wh_area_of(m public.wh_members, p_area text) returns text
language sql immutable set search_path = public as $$
  select case
    when m.id is null then 'none'
    when m.access = 'admin' then 'manage'
    when m.areas ? p_area then m.areas ->> p_area
    when p_area in ('sales', 'marketing') then case when m.team = initcap(p_area) and wh_is_head(m.role) then 'manage' when array_append(m.also_teams, m.team) && array['Sales', 'Marketing'] then 'work' else 'none' end
    when m.access = 'ops' then 'manage'
    when p_area in ('classes', 'schools') then case when m.access = 'trainer' or m.is_trainer then 'own' else 'none' end
    when p_area = 'competitions' then case when m.access = 'trainer' or m.is_trainer or 'Competitions' = any(m.also_teams) then 'view' else 'none' end
    when p_area = 'yearlong' then 'none'
    when p_area = 'content' and m.content_lead then 'manage'
    when p_area in ('workshops', 'content') then case when m.access = 'trainer' or m.is_trainer or m.content_lead or array_append(m.also_teams, m.team) && array['Operations', 'Technical'] then 'view' else 'none' end
    when p_area in ('courses', 'projects') then 'view'
    else 'none' end
$$;
-- wh_manages: may add and change everything. wh_leads_area: in charge, may delete. wh_sees: may read everything.
create or replace function public.wh_manages(p_area text) returns boolean
language sql stable security definer set search_path = public as $$ select coalesce(wh_area_of(wh_me(), p_area) in ('work', 'manage'), false) $$;
create or replace function public.wh_leads_area(p_area text) returns boolean
language sql stable security definer set search_path = public as $$ select coalesce(wh_area_of(wh_me(), p_area) = 'manage', false) $$;
create or replace function public.wh_sees(p_area text) returns boolean
language sql stable security definer set search_path = public as $$ select coalesce(wh_area_of(wh_me(), p_area) in ('view', 'work', 'manage'), false) $$;
create or replace function public.wh_in_delivery() returns boolean
language sql stable security definer set search_path = public as $$ select wh_sees('content') $$;

-- What is "mine" where a row doesn't say it by itself.
create or replace function public.wh_my_projects() returns setof uuid
language sql stable security definer set search_path = public as $$
  select id from wh_projects where owner_id = (select (wh_me()).id)
  union select project_id from wh_tasks where (select (wh_me()).id) in (assignee_id, reporter_id) and project_id is not null
$$;
create or replace function public.wh_my_courses() returns setof uuid
language sql stable security definer set search_path = public as $$
  select course_id from wh_enrolments where trainer_id = (select (wh_me()).id)
  union select e.course_id from wh_sessions s join wh_enrolments e on e.id = s.enrolment_id where s.trainer_id = (select (wh_me()).id)
  union select c from wh_trials t, unnest(array[t.course_id, t.fit_course_id]) c where t.trainer_id = (select (wh_me()).id) and c is not null
$$;
create or replace function public.wh_my_leads() returns setof uuid
language sql stable security definer set search_path = public as $$
  select id from wh_leads where owner_id = (select (wh_me()).id) and (select wh_area('sales')) = 'own'
$$;
-- Someone who works with a student (their trainer, their coach, whoever runs the area), and someone who may only read.
create or replace function public.wh_works_with_student(p_student uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select wh_manages('classes') or wh_manages('yearlong') or wh_manages('competitions')
    or exists (select 1 from wh_enrolments e where e.student_id = p_student and e.trainer_id = (wh_me()).id and (wh_me()).id is not null)
    or exists (select 1 from wh_competition_entries n where n.student_id = p_student and n.status <> 'Withdrawn' and wh_coaches_entry(n.competition_id, n.team_id))
$$;
create or replace function public.wh_can_see_student(p_student uuid) returns boolean
language sql stable security definer set search_path = public as $$ select wh_sees('classes') or wh_sees('yearlong') or wh_works_with_student(p_student) $$;
create or replace function public.wh_media_may(p_kind text, p_id uuid, p_write boolean) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((wh_me()).id is not null and case p_kind
    when 'session' then wh_manages('classes') or (not p_write and (wh_sees('classes') or wh_sees('yearlong'))) or exists (select 1 from wh_sessions s where s.id = p_id and s.trainer_id = (wh_me()).id)
    when 'log' then (not p_write and wh_sees('schools')) or wh_in_school((select l.group_id from wh_school_logs l where l.id = p_id))
    when 'group' then (not p_write and wh_sees('schools')) or wh_in_school(p_id)
    else false end, false)
$$;
revoke execute on function public.wh_leads_area(text), public.wh_sees(text), public.wh_my_projects(), public.wh_my_courses(), public.wh_my_leads(), public.wh_works_with_student(uuid) from public, anon;
grant execute on function public.wh_leads_area(text), public.wh_sees(text), public.wh_my_projects(), public.wh_my_courses(), public.wh_my_leads(), public.wh_works_with_student(uuid) to authenticated;

do $$
declare f record; src text; fresh text;
begin
  for f in select * from (values
      ('wh_report_link', 'if not wh_can_see_student(p_student)', 'if not wh_works_with_student(p_student)'),
      ('wh_trials_before', 'sales boolean := wh_manages(''sales'')', 'sales boolean := wh_manages(''sales'') or coalesce(case when tg_op = ''UPDATE'' then old.lead_id else new.lead_id end in (select wh_my_leads()), false)')
    ) v(fn, was, now) loop
    src := pg_get_functiondef(to_regproc('public.' || f.fn));
    if strpos(src, f.now) > 0 then continue; end if;   -- already done
    fresh := replace(src, f.was, f.now);
    if fresh = src then raise exception 'v31: % is not what was expected', f.fn; end if;
    execute fresh;
  end loop;
end $$;

-- Only the owner changes areas, and only to levels that exist.
create or replace function public.wh_members_areas() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.areas is not distinct from old.areas then return new; end if;
  if tg_op = 'INSERT' and new.areas = '{}'::jsonb then return new; end if;
  if auth.uid() is not null and not wh_is_owner() then raise exception 'Only the owner can change access to an area.'; end if;
  if jsonb_typeof(new.areas) <> 'object' then raise exception 'That access level does not exist.'; end if;
  if exists (select 1 from jsonb_each_text(new.areas) a where a.value is null or a.value not in ('none', 'own', 'view', 'work', 'manage')
      or a.key not in ('workshops', 'competitions', 'yearlong', 'classes', 'schools', 'courses', 'content', 'projects', 'sales', 'marketing')) then
    raise exception 'That access level does not exist.';
  end if;
  return new;
end $$;

create or replace function public.wh_members_areas_told() returns trigger
language plpgsql security definer set search_path = public as $$
declare a record; was text; is_now text;
begin
  for a in select * from (values ('workshops', 'Workshops', '/workshops'), ('competitions', 'Competitions', '/competitions'), ('yearlong', 'Year-long', '/year-long'),
      ('classes', 'Classes and students', '/sessions'), ('schools', 'Schools', '/schools'), ('courses', 'Courses', '/courses'), ('content', 'Content', '/content'), ('projects', 'Projects', '/projects'),
      ('sales', 'Sales', '/sales'), ('marketing', 'Marketing', '/marketing')) v(area, label, link) loop
    was := wh_area_of(old, a.area); is_now := wh_area_of(new, a.area);
    if was = is_now then continue; end if;
    if is_now = 'manage' then perform wh_tell(array[new.id], 'You are now in charge of ' || a.label, '', a.link);
    elsif is_now = 'work' then perform wh_tell(array[new.id], 'You now work in ' || a.label, '', a.link);
    elsif was in ('work', 'manage') then perform wh_tell(array[new.id], 'You no longer look after ' || a.label, '', '/');
    end if;
  end loop;
  return null;
end $$;

-- Reading. "(select ...)" asks once per query instead of once per row.
alter policy wh_trainings_read on public.wh_trainings using ((select wh_sees('workshops')) or trainer_id = (select (wh_me()).id));
alter policy wh_content_read on public.wh_content using ((select wh_sees('content')) or owner_id = (select (wh_me()).id) or reviewer_id = (select (wh_me()).id));
alter policy wh_competitions_read on public.wh_competitions using ((select wh_sees('competitions')) or coach_id = (select (wh_me()).id));
alter policy wh_competition_teams_read on public.wh_competition_teams using ((select wh_sees('competitions')) or coach_id = (select (wh_me()).id));
alter policy wh_enrolments_read on public.wh_enrolments using ((select wh_sees('classes') or wh_sees('yearlong')) or trainer_id = (select (wh_me()).id));
alter policy wh_sessions_read on public.wh_sessions using ((select wh_sees('classes') or wh_sees('yearlong')) or trainer_id = (select (wh_me()).id));
alter policy wh_trials_read on public.wh_trials using ((select wh_sees('classes') or wh_sees('sales')) or trainer_id = (select (wh_me()).id) or lead_id in (select wh_my_leads()));
alter policy wh_school_groups_read on public.wh_school_groups using ((select wh_sees('schools')) or (select (wh_me()).id) = any(trainer_ids));
alter policy wh_school_logs_read on public.wh_school_logs using ((select wh_sees('schools')) or wh_in_school(group_id));
-- People who book classes or talk to parents still need the course names.
alter policy wh_courses_read on public.wh_courses using ((select wh_sees('courses') or wh_sees('classes') or wh_sees('yearlong') or wh_area('sales') <> 'none' or wh_area('marketing') <> 'none') or id in (select wh_my_courses()));
alter policy wh_projects_read on public.wh_projects using ((select wh_sees('projects')) or owner_id = (select (wh_me()).id) or id in (select wh_my_projects()));
alter policy wh_tasks_read on public.wh_tasks using ((select wh_sees('projects')) or project_id in (select wh_my_projects()) or (select (wh_me()).id) in (assignee_id, reporter_id));
-- Comments, history and files follow the task they are on.
alter policy wh_comments_read on public.wh_comments using (task_id in (select id from wh_tasks));
alter policy wh_attachments_read on public.wh_attachments using (task_id in (select id from wh_tasks));
alter policy wh_activity_read on public.wh_activity using (task_id in (select id from wh_tasks));
alter policy wh_comments_add on public.wh_comments with check (wh_is_member() and task_id in (select id from wh_tasks));
alter policy wh_attachments_add on public.wh_attachments with check (wh_is_member() and task_id in (select id from wh_tasks));
alter policy wh_files_read on storage.objects using (bucket_id = 'wh-files' and wh_is_member() and split_part(name, '/', 1) in (select id::text from wh_tasks));
drop policy if exists wh_leads_read on public.wh_leads;
create policy wh_leads_read on public.wh_leads for select to authenticated using ((select wh_sees('sales')) or (owner_id = (select (wh_me()).id) and (select wh_area('sales')) = 'own'));
drop policy if exists wh_campaigns_read on public.wh_campaigns;
create policy wh_campaigns_read on public.wh_campaigns for select to authenticated using ((select wh_sees('marketing')));
drop policy if exists wh_mkt_content_read on public.wh_mkt_content;
create policy wh_mkt_content_read on public.wh_mkt_content for select to authenticated using ((select wh_sees('marketing')) or (owner_id = (select (wh_me()).id) and (select wh_area('marketing')) = 'own'));
drop policy if exists wh_activities_read on public.wh_activities;
create policy wh_activities_read on public.wh_activities for select to authenticated using ((select wh_sees('marketing')) or (owner_id = (select (wh_me()).id) and (select wh_area('marketing')) = 'own'));
drop policy if exists wh_website_log_read on public.wh_website_log;
create policy wh_website_log_read on public.wh_website_log for select to authenticated using ((select wh_sees('marketing')) or (done_by = (select (wh_me()).id) and (select wh_area('marketing')) = 'own'));
drop policy if exists wh_targets_read on public.wh_targets;
create policy wh_targets_read on public.wh_targets for select to authenticated using ((select wh_sees('sales') or wh_sees('marketing')));
drop policy if exists wh_team_reports_read on public.wh_team_reports;
create policy wh_team_reports_read on public.wh_team_reports for select to authenticated using ((select wh_sees('sales') or wh_sees('marketing')));

-- Changing what is yours, where "own only" is new.
do $$
declare r record; mine text;
begin
  for r in select * from (values ('wh_leads', 'owner_id', 'sales'), ('wh_mkt_content', 'owner_id', 'marketing'), ('wh_activities', 'owner_id', 'marketing'), ('wh_website_log', 'done_by', 'marketing')) v(t, col, area) loop
    mine := format('(%I = (select (wh_me()).id) and (select wh_area(%L)) = ''own'')', r.col, r.area);
    execute format('drop policy if exists %I on public.%I', r.t || '_own_add', r.t);
    execute format('create policy %I on public.%I for insert to authenticated with check %s', r.t || '_own_add', r.t, mine);
    execute format('drop policy if exists %I on public.%I', r.t || '_own_edit', r.t);
    execute format('create policy %I on public.%I for update to authenticated using %s with check %s', r.t || '_own_edit', r.t, mine, mine);
  end loop;
end $$;
alter policy wh_trials_add on public.wh_trials with check ((select wh_manages('sales')) or lead_id in (select wh_my_leads()));
alter policy wh_trials_edit on public.wh_trials using ((select wh_manages('classes') or wh_manages('sales')) or trainer_id = (select (wh_me()).id) or lead_id in (select wh_my_leads())) with check (wh_is_member());
-- A task is changed by whoever works in Projects, the project's lead, and whoever it is given to or came from.
create or replace function public.wh_may_change_task(p_project uuid, p_parent uuid, p_assignee uuid, p_reporter uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select wh_manages('projects') or coalesce((wh_me()).id in (p_assignee, p_reporter), false)
    or exists (select 1 from wh_projects p where p.id = p_project and (p.owner_id is null or p.owner_id = (wh_me()).id))
    or exists (select 1 from wh_tasks t where t.id = p_parent and t.type <> 'Epic' and t.assignee_id = (wh_me()).id)
$$;
revoke execute on function public.wh_may_change_task(uuid, uuid, uuid, uuid) from public, anon;
grant execute on function public.wh_may_change_task(uuid, uuid, uuid, uuid) to authenticated;
alter policy wh_tasks_edit on public.wh_tasks using (wh_is_member() and wh_may_change_task(project_id, parent_id, assignee_id, reporter_id)) with check (wh_is_member());

-- Deleting the main records is for whoever is in charge. "Restrictive" adds to the policies above instead of widening them.
do $$
declare r record;
begin
  for r in select * from (values ('wh_trainings', 'workshops'), ('wh_competitions', 'competitions'), ('wh_plans', 'yearlong'), ('wh_students', 'classes'), ('wh_sessions', 'classes'),
      ('wh_school_groups', 'schools'), ('wh_courses', 'courses'), ('wh_content', 'content'), ('wh_projects', 'projects'), ('wh_leads', 'sales'),
      ('wh_campaigns', 'marketing'), ('wh_mkt_content', 'marketing'), ('wh_activities', 'marketing'), ('wh_website_log', 'marketing')) v(t, area) loop
    execute format('drop policy if exists %I on public.%I', r.t || '_lead_deletes', r.t);
    execute format('create policy %I on public.%I as restrictive for delete to authenticated using ((select wh_leads_area(%L)))', r.t || '_lead_deletes', r.t, r.area);
  end loop;
end $$;
drop policy if exists wh_enrolments_lead_deletes on public.wh_enrolments;
create policy wh_enrolments_lead_deletes on public.wh_enrolments as restrictive for delete to authenticated using ((select wh_leads_area('classes') or wh_leads_area('yearlong')));
alter policy wh_tasks_delete on public.wh_tasks using ((select wh_leads_area('projects')) or reporter_id = (select (wh_me()).id)
  or exists (select 1 from wh_projects p where p.id = wh_tasks.project_id and p.owner_id = (wh_me()).id));

-- Anyone who can open Projects may start one that they lead themselves. Only whoever works in Projects starts one for
-- someone else or changes who leads it. The lead runs that one project; the people in charge of Projects see and change all of them.
alter policy wh_projects_add on public.wh_projects with check ((select wh_manages('projects')) or ((select wh_area('projects')) <> 'none' and owner_id = (select (wh_me()).id)));
alter policy wh_projects_edit on public.wh_projects with check ((select wh_manages('projects')) or owner_id = (select (wh_me()).id));
create or replace function public.wh_projects_tell() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.owner_id is null then return new; end if;
  if tg_op = 'INSERT' then
    perform wh_tell(array_remove(wh_in_charge('projects') || array(select id from wh_members where is_owner), new.owner_id),
      'New project: ' || new.name, 'Led by ' || (select name from wh_members where id = new.owner_id), '/projects/' || new.id);
  elsif new.owner_id is not distinct from old.owner_id then return new;
  end if;
  perform wh_tell(array[new.owner_id], 'You now lead: ' || new.name, 'You can add issues and tasks and give them to people.', '/projects/' || new.id);
  return new;
end $$;
revoke execute on function public.wh_projects_tell() from public, anon, authenticated;
drop trigger if exists wh_projects_tell on public.wh_projects;
create trigger wh_projects_tell after insert or update of owner_id on public.wh_projects for each row execute function wh_projects_tell();

-- =====================================================================
-- v32: Requests. Heads ask for access or for something new in WorkHub; only the owner approves.
--   access   Approve gives the person that level at once (status goes straight to Live)
--   feature  Approve puts it on the list to build; it turns Live when it is in the app
-- =====================================================================
create table if not exists public.wh_requests (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.wh_members(id) on delete cascade,
  kind text not null default 'feature' check (kind in ('access', 'feature')),
  area text not null default '' check (area in ('', 'workshops', 'competitions', 'yearlong', 'classes', 'schools', 'courses', 'content', 'projects', 'sales', 'marketing')),
  level text not null default '' check (level in ('', 'own', 'view', 'work', 'manage')),
  title text not null check (btrim(title) <> '' and length(title) <= 200),
  detail text not null default '' check (length(detail) <= 3000),
  status text not null default 'New' check (status in ('New', 'Approved', 'Live', 'Declined')),
  answer text not null default '' check (length(answer) <= 1000),
  decided_at timestamptz,
  live_at timestamptz,
  created_at timestamptz not null default now(),
  check (kind = 'feature' or (area <> '' and level <> ''))
);
create index if not exists wh_requests_member on public.wh_requests(member_id);

-- A head: an ops admin or admin, someone whose title says so, or whoever is in charge of an area. Mirrors mayRequest in src/data/requests.js.
create or replace function public.wh_may_request() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select m.access in ('ops', 'admin') or wh_is_head(m.role)
      or exists (select 1 from unnest(array['workshops', 'competitions', 'yearlong', 'classes', 'schools', 'courses', 'content', 'projects', 'sales', 'marketing']) a where wh_area_of(m, a) = 'manage')
    from wh_members m where m.id = (select (wh_me()).id)), false)
$$;
revoke execute on function public.wh_may_request() from public, anon;
grant execute on function public.wh_may_request() to authenticated;

create or replace function public.wh_requests_before() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then
      new.member_id := (wh_me()).id; new.status := 'New'; new.answer := ''; new.decided_at := null; new.live_at := null; new.created_at := now();
    end if;
    return new;
  end if;
  new.member_id := old.member_id; new.kind := old.kind; new.created_at := old.created_at;
  if auth.uid() is not null then
    if wh_is_owner() then
      if old.kind = 'feature' then new.title := old.title; end if; new.detail := old.detail; new.area := old.area;
      if old.kind = 'access' and old.status = 'Live' and new.status <> 'Live' then raise exception 'This access was already given. Change it on the Access page.'; end if;
    elsif old.member_id = (wh_me()).id and old.status = 'New' then
      new.status := 'New'; new.answer := old.answer; new.decided_at := null; new.live_at := null;
      return new;
    else raise exception 'Only the owner decides on requests.';
    end if;
  end if;
  if new.status is distinct from old.status then
    if new.kind = 'access' and new.status = 'Approved' then new.status := 'Live'; end if;
    new.decided_at := case when new.status = 'New' then null else coalesce(old.decided_at, now()) end;
    new.live_at := case when new.status = 'Live' then now() end;
  end if;
  return new;
end $$;
revoke execute on function public.wh_requests_before() from public, anon, authenticated;
drop trigger if exists wh_requests_before on public.wh_requests;
create trigger wh_requests_before before insert or update on public.wh_requests for each row execute function wh_requests_before();

create or replace function public.wh_requests_after() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform wh_tell(array(select id from wh_members where is_owner), 'Request from ' || (select name from wh_members where id = new.member_id) || ': ' || new.title, left(new.detail, 200), '/requests');
  elsif new.status is distinct from old.status then
    if new.kind = 'access' and new.status = 'Live' then
      update wh_members set areas = areas || jsonb_build_object(new.area, new.level) where id = new.member_id and access <> 'admin';
    end if;
    if new.status <> 'New' then
      perform wh_tell(array[new.member_id], case new.status when 'Approved' then 'Approved: ' when 'Live' then case new.kind when 'access' then 'Approved, you have it now: ' else 'Now in WorkHub: ' end else 'Not approved: ' end || new.title, new.answer, '/requests');
    end if;
  end if;
  return null;
end $$;
revoke execute on function public.wh_requests_after() from public, anon, authenticated;
drop trigger if exists wh_requests_after on public.wh_requests;
create trigger wh_requests_after after insert or update on public.wh_requests for each row execute function wh_requests_after();

alter table public.wh_requests enable row level security;
revoke all on public.wh_requests from anon;
grant select, insert, update, delete on public.wh_requests to authenticated;
drop policy if exists wh_requests_read on public.wh_requests;
create policy wh_requests_read on public.wh_requests for select to authenticated using (member_id = (select (wh_me()).id) or (select wh_is_owner()));
drop policy if exists wh_requests_add on public.wh_requests;
create policy wh_requests_add on public.wh_requests for insert to authenticated with check (member_id = (select (wh_me()).id) and (select wh_may_request()));
drop policy if exists wh_requests_edit on public.wh_requests;
create policy wh_requests_edit on public.wh_requests for update to authenticated
  using ((select wh_is_owner()) or (member_id = (select (wh_me()).id) and status = 'New')) with check ((select wh_is_owner()) or member_id = (select (wh_me()).id));
drop policy if exists wh_requests_delete on public.wh_requests;
create policy wh_requests_delete on public.wh_requests for delete to authenticated using ((select wh_is_owner()) or (member_id = (select (wh_me()).id) and status = 'New'));

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'wh_requests') then
    alter publication supabase_realtime add table public.wh_requests;
  end if;
end $$;

-- v33 class length (migration workhub_v33_class_length)
-- =====================================================================
-- v33: change how long the classes of a student's course are, at the start or midway.
-- The course keeps its hours, so the number of classes changes with the length.
-- Empty course_hours and class_minutes mean "as the course says".
-- =====================================================================
alter table public.wh_enrolments
  add column if not exists course_hours numeric(7,2) check (course_hours > 0 and course_hours <= 2000),
  add column if not exists class_minutes int check (class_minutes between 15 and 480);

-- One step: everything is saved or nothing, and each trainer gets one alert, not one for each class.
-- p_lengths: [{"id": session, "minutes": 60}], p_cancel: classes that are not needed any more.
create or replace function public.wh_set_class_length(p_enrolment uuid, p_minutes int, p_hours numeric, p_planned int, p_lengths jsonb default '[]', p_cancel uuid[] default '{}') returns void
language plpgsql security definer set search_path = public as $$
declare
  e wh_enrolments; l record; n int; shut int; who uuid; first_day date; first_id uuid;
  child text; size text := case when p_minutes % 60 = 0 then (p_minutes / 60)::text || case when p_minutes = 60 then ' hour' else ' hours' end when p_minutes > 60 then round(p_minutes / 60.0, 2)::real::text || ' hours' else p_minutes || ' minutes' end;
  today date := (now() at time zone 'Asia/Dubai')::date;
begin
  if not coalesce(wh_manages('classes'), false) then raise exception 'Only people who work in Classes can change the class length.'; end if;
  select * into e from wh_enrolments where id = p_enrolment for update;
  if e.id is null then raise exception 'This course was not found.'; end if;
  if exists (select 1 from (select (x->>'id')::uuid id from jsonb_array_elements(coalesce(p_lengths, '[]')) x union select unnest(coalesce(p_cancel, '{}'))) t
             left join wh_sessions s on s.id = t.id and s.enrolment_id = e.id and s.status = 'Scheduled' where s.id is null) then
    raise exception 'The classes changed in the meantime. Close this window and open it again.';
  end if;
  update wh_enrolments set class_minutes = p_minutes, course_hours = p_hours, sessions_planned = p_planned where id = e.id;
  perform set_config('wh.length', 'on', true);
  update wh_sessions set status = 'Cancelled' where id = any(coalesce(p_cancel, '{}'));
  -- Shorter ones first, so that two classes in a row never overlap on the way.
  for l in select s.id, s.start_time, (x->>'minutes')::int minutes from jsonb_array_elements(coalesce(p_lengths, '[]')) x join wh_sessions s on s.id = (x->>'id')::uuid order by 3 loop
    if l.minutes not between 15 and 480 or l.start_time + make_interval(mins => l.minutes) <= l.start_time then raise exception 'A class would end after midnight. Choose a shorter length.'; end if;
    update wh_sessions set end_time = l.start_time + make_interval(mins => l.minutes) where id = l.id;
  end loop;
  perform set_config('wh.length', 'off', true);
  child := coalesce((select name from wh_students where id = e.student_id), 'student');
  for who in select distinct trainer_id from wh_sessions where trainer_id is not null and date >= today and (id = any(coalesce(p_cancel, '{}')) or id in (select (x->>'id')::uuid from jsonb_array_elements(coalesce(p_lengths, '[]')) x)) loop
    select count(*) filter (where status = 'Scheduled'), count(*) filter (where status = 'Cancelled') into n, shut from wh_sessions
      where trainer_id = who and date >= today and (id = any(coalesce(p_cancel, '{}')) or id in (select (x->>'id')::uuid from jsonb_array_elements(coalesce(p_lengths, '[]')) x));
    first_id := null;
    select id, date into first_id, first_day from wh_sessions where trainer_id = who and date >= today and status = 'Scheduled' and id in (select (x->>'id')::uuid from jsonb_array_elements(coalesce(p_lengths, '[]')) x) order by date, start_time limit 1;
    perform wh_tell(array[who], 'Class length changed: ' || child,
      concat_ws(' ', case when n > 0 then 'Classes are ' || size || ' from ' || to_char(first_day, 'Dy DD Mon') || '.' end,
        case when shut > 0 then shut || case when shut = 1 then ' class is' else ' classes are' end || ' cancelled, because the course hours are covered.' end),
      '/sessions' || coalesce('?open=' || first_id, ''));
  end loop;
end $$;
revoke execute on function public.wh_set_class_length(uuid, int, numeric, int, jsonb, uuid[]) from public, anon;
grant execute on function public.wh_set_class_length(uuid, int, numeric, int, jsonb, uuid[]) to authenticated;

create or replace function public.wh_sessions_changed() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  today date := (now() at time zone 'Asia/Dubai')::date;
  child text := coalesce((select name from wh_students where id = new.student_id), 'student');
  slot text := to_char(new.date, 'Dy DD Mon') || ' at ' || to_char(new.start_time, 'HH24:MI');
  was text := to_char(old.date, 'Dy DD Mon') || ' at ' || to_char(old.start_time, 'HH24:MI');
  link text := '/sessions?open=' || new.id;
begin
  if coalesce(current_setting('wh.length', true), 'off') = 'on' then return new; end if;   -- wh_set_class_length sends one alert for all of them
  if old.status <> 'Scheduled' or greatest(old.date, new.date) < today then return new; end if;   -- history is only being corrected
  if new.status = 'Cancelled' then
    perform wh_tell(array[old.trainer_id], 'Class cancelled: ' || child, was, '/sessions');
  elsif new.status = 'Scheduled' and new.trainer_id is distinct from old.trainer_id then
    perform wh_tell(array[old.trainer_id], 'Class moved to another trainer: ' || child, was, '/sessions');
    perform wh_tell(array[new.trainer_id], 'New class for you: ' || child, concat_ws(', ', slot, nullif(new.location, '')), link);
  elsif new.status = 'Scheduled' and (new.date, new.start_time, new.end_time) is distinct from (old.date, old.start_time, old.end_time) then
    perform wh_tell(array[new.trainer_id], 'Class time changed: ' || child, 'Now ' || slot || ', was ' || was, link);
  elsif new.status = 'Scheduled' and new.location is distinct from old.location and new.location <> '' then
    perform wh_tell(array[new.trainer_id], 'Class place changed: ' || child, slot || ', now at ' || new.location, link);
  end if;
  return new;
end $$;
revoke execute on function public.wh_sessions_changed() from public, anon, authenticated;

-- =====================================================================
-- v34: where leads come from and what they cost.
--   * Marketing connects lead sheets (one tab each) and says which channel and program each one is for
--   * their rows become leads in the Sales lead log, with the ad they came from
--   * ad spend is uploaded once a week; cost per lead is worked out from the two
-- Nothing that already used wh_leads or wh_campaigns changes.
create table if not exists public.wh_lead_sheets (
  id uuid primary key default gen_random_uuid(),
  label text not null check (trim(label) <> ''),
  channel text not null default 'Others' check (channel in ('Meta Insta/FB','Meta WhatsApp','Google Ads','Websites','Others')),
  program_id uuid references public.wh_programs(id) on delete set null,
  campaign_id uuid references public.wh_campaigns(id) on delete set null,
  owner_id uuid references public.wh_members(id) on delete set null,   -- who gets the new leads
  kind text not null default 'link' check (kind in ('link','file')),
  spreadsheet_id text not null default '',
  spreadsheet_name text not null default '',
  tab text not null default '',
  gid text not null default '',
  mapping jsonb not null default '{}'::jsonb,                          -- lead field -> column header
  since date not null default (current_date - 28),                     -- older rows are left out
  active boolean not null default true,
  member_id uuid references public.wh_members(id) on delete set null,  -- whose Google account opens it
  last_synced_at timestamptz,
  last_error text not null default '',
  rows_read int not null default 0,
  created_at timestamptz not null default now()
);

alter table public.wh_leads
  add column if not exists email text not null default '',
  add column if not exists channel text not null default 'Others',
  add column if not exists sheet_id uuid references public.wh_lead_sheets(id) on delete set null,
  add column if not exists ad_campaign text not null default '',
  add column if not exists adset_name text not null default '',
  add column if not exists ad_name text not null default '',
  add column if not exists platform text not null default '',
  add column if not exists details jsonb not null default '{}'::jsonb;
alter table public.wh_leads drop constraint if exists wh_leads_channel_check;
alter table public.wh_leads add constraint wh_leads_channel_check check (channel in ('Meta Insta/FB','Meta WhatsApp','Google Ads','Websites','Others'));
create index if not exists wh_leads_sheet on public.wh_leads(sheet_id);
-- Leads typed in before this: only what is certain gets a channel.
update public.wh_leads set channel = 'Websites' where channel = 'Others' and source = 'Website';

-- Every sheet row ever taken in. A lead that Sales deletes does not come back, and one that sits in two sheets counts once.
create table if not exists public.wh_lead_seen (
  external_id text primary key,
  sheet_id uuid references public.wh_lead_sheets(id) on delete set null,
  seen_at timestamptz not null default now()
);
alter table public.wh_lead_seen enable row level security; -- no policies: only wh_import_leads uses it
revoke all on public.wh_lead_seen from anon, authenticated;

create table if not exists public.wh_ad_spend (
  id uuid primary key default gen_random_uuid(),
  week_start date not null check (extract(isodow from week_start) = 1),
  channel text not null check (channel in ('Meta Insta/FB','Meta WhatsApp','Google Ads','Websites','Others')),
  program_id uuid references public.wh_programs(id) on delete set null,
  campaign_id uuid references public.wh_campaigns(id) on delete set null,
  ad_campaign text not null default '',
  ad_name text not null default '',
  amount numeric(12,2) not null check (amount >= 0),
  results int not null default 0 check (results >= 0),                 -- leads the ad platform says it brought
  file_name text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists wh_ad_spend_week on public.wh_ad_spend(week_start, channel);

-- ---------- who may do what: Marketing's records, which Sales can read ----------
do $$
declare t text;
begin
  foreach t in array array['wh_lead_sheets','wh_ad_spend'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists %I on public.%I', t || '_read', t);
    execute format('create policy %I on public.%I for select to authenticated using ((select wh_sees(''sales'') or wh_sees(''marketing'')))', t || '_read', t);
    execute format('drop policy if exists %I on public.%I', t || '_all', t);
    execute format('create policy %I on public.%I for all to authenticated using ((select wh_manages(''marketing''))) with check ((select wh_manages(''marketing'')))', t || '_all', t);
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

/* The "how did you hear about us" that goes with a channel, so everything that counts by source keeps working. */
create or replace function public.wh_channel_source(p_channel text, p_platform text) returns text
language sql immutable set search_path = public as $$
  select case p_channel
    when 'Meta Insta/FB' then case when lower(p_platform) in ('fb', 'facebook') then 'Facebook' else 'Instagram' end
    when 'Meta WhatsApp' then 'WhatsApp' when 'Google Ads' then 'Google Ads' when 'Websites' then 'Website' else 'Other' end
$$;

-- The person who connects a sheet is the one whose Google account reads it.
create or replace function public.wh_lead_sheets_before() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if; -- the sync itself
  if tg_op = 'INSERT' then new.member_id := (wh_me()).id; else new.member_id := old.member_id; end if;
  return new;
end $$;
revoke execute on function public.wh_lead_sheets_before() from public, anon, authenticated;
drop trigger if exists wh_lead_sheets_before on public.wh_lead_sheets;
create trigger wh_lead_sheets_before before insert or update on public.wh_lead_sheets for each row execute function public.wh_lead_sheets_before();

-- Correcting a sheet's channel, program or campaign corrects its leads, except where Sales has chosen something else.
create or replace function public.wh_lead_sheets_after() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.program_id is distinct from old.program_id then
    update wh_leads set program_id = new.program_id where sheet_id = new.id and program_id is not distinct from old.program_id;
  end if;
  if new.campaign_id is distinct from old.campaign_id then
    update wh_leads set campaign_id = new.campaign_id where sheet_id = new.id and campaign_id is not distinct from old.campaign_id;
  end if;
  if new.channel is distinct from old.channel then
    update wh_leads set channel = new.channel, source = case when source = wh_channel_source(old.channel, platform) then wh_channel_source(new.channel, platform) else source end
      where sheet_id = new.id and channel = old.channel;
  end if;
  return null;
end $$;
revoke execute on function public.wh_lead_sheets_after() from public, anon, authenticated;
drop trigger if exists wh_lead_sheets_after on public.wh_lead_sheets;
create trigger wh_lead_sheets_after after update of program_id, campaign_id, channel on public.wh_lead_sheets for each row execute function public.wh_lead_sheets_after();

-- Rows of one sheet become leads. It only ever adds: what Sales did with a lead is never changed.
-- A lead that Sales already typed in (same phone and program, within two weeks) gets the ad details instead of a second copy.
create or replace function public.wh_import_leads(p_sheet uuid, p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  s wh_lead_sheets; r record; added int := 0; matched int := 0; known int := 0; twin uuid;
  day date := (now() at time zone 'Asia/Dubai')::date;
begin
  if auth.uid() is not null and not wh_manages('marketing') then raise exception 'Only Marketing can bring in leads from a sheet.'; end if;
  select * into s from wh_lead_sheets where id = p_sheet for update;
  if s.id is null then raise exception 'This sheet is no longer connected.'; end if;
  for r in select * from jsonb_to_recordset(p_rows) as x(external_id text, date date, parent_name text, student_name text, grade text, phone text, email text,
      ad_campaign text, adset_name text, ad_name text, platform text, details jsonb) loop
    continue when coalesce(r.external_id, '') = '' or coalesce(r.date, day) < s.since;
    insert into wh_lead_seen (external_id, sheet_id) values (r.external_id, s.id) on conflict do nothing;
    if not found then known := known + 1; continue; end if;
    twin := null;
    if length(regexp_replace(coalesce(r.phone, ''), '\D', '', 'g')) >= 7 then
      select l.id into twin from wh_leads l
        where l.sheet_id is null and l.ad_name = '' and right(regexp_replace(l.phone, '\D', '', 'g'), 9) = right(regexp_replace(r.phone, '\D', '', 'g'), 9)
          and (l.program_id is null or s.program_id is null or l.program_id = s.program_id)
          and abs(l.enquiry_date - coalesce(r.date, day)) <= 14
        order by l.created_at limit 1;
    end if;
    if twin is not null then
      update wh_leads set sheet_id = s.id, channel = s.channel, ad_campaign = coalesce(r.ad_campaign, ''), adset_name = coalesce(r.adset_name, ''), ad_name = coalesce(r.ad_name, ''),
        platform = coalesce(r.platform, ''), details = coalesce(r.details, '{}'), email = case when email = '' then coalesce(r.email, '') else email end,
        program_id = coalesce(program_id, s.program_id), campaign_id = coalesce(campaign_id, s.campaign_id) where id = twin;
      matched := matched + 1;
    else
      insert into wh_leads (enquiry_date, parent_name, student_name, grade, phone, email, program_id, source, channel, campaign_id, owner_id, status, next_follow_up, sheet_id, ad_campaign, adset_name, ad_name, platform, details)
      values (coalesce(r.date, day), coalesce(nullif(r.parent_name, ''), nullif(r.email, ''), nullif(r.phone, ''), 'No name'), coalesce(r.student_name, ''), coalesce(r.grade, ''), coalesce(r.phone, ''), coalesce(r.email, ''),
        s.program_id, wh_channel_source(s.channel, r.platform), s.channel, s.campaign_id, s.owner_id, 'New', day, s.id,
        coalesce(r.ad_campaign, ''), coalesce(r.adset_name, ''), coalesce(r.ad_name, ''), coalesce(r.platform, ''), coalesce(r.details, '{}'));
      added := added + 1;
    end if;
  end loop;
  update wh_lead_sheets set last_synced_at = now(), last_error = '', rows_read = jsonb_array_length(p_rows) where id = s.id;
  return jsonb_build_object('added', added, 'matched', matched, 'known', known);
end $$;
revoke execute on function public.wh_import_leads(uuid, jsonb) from public, anon;
grant execute on function public.wh_import_leads(uuid, jsonb) to authenticated, service_role;

-- A week's spend. Uploading a campaign's week again replaces it, so nothing is counted twice.
create or replace function public.wh_save_ad_spend(p_rows jsonb) returns int
language plpgsql set search_path = public as $$
declare n int;
begin
  if not wh_manages('marketing') then raise exception 'Only Marketing can add ad spend.'; end if;
  -- Meta's two channels count as one here: a campaign put under the wrong one is corrected by uploading it again.
  delete from wh_ad_spend o using jsonb_to_recordset(p_rows) as x(week_start date, channel text, program_id uuid, ad_campaign text)
    where o.week_start = x.week_start and o.ad_campaign = coalesce(x.ad_campaign, '')
      and case when o.ad_campaign = '' then o.channel = x.channel and o.program_id is not distinct from x.program_id
               else o.channel = x.channel or (o.channel like 'Meta%' and x.channel like 'Meta%') end;
  insert into wh_ad_spend (week_start, channel, program_id, campaign_id, ad_campaign, ad_name, amount, results, file_name)
    select week_start, channel, program_id, campaign_id, coalesce(ad_campaign, ''), coalesce(ad_name, ''), amount, coalesce(results, 0), coalesce(file_name, '')
    from jsonb_to_recordset(p_rows) as x(week_start date, channel text, program_id uuid, campaign_id uuid, ad_campaign text, ad_name text, amount numeric, results int, file_name text);
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.wh_save_ad_spend(jsonb) from public, anon;
grant execute on function public.wh_save_ad_spend(jsonb) to authenticated;

-- Look at the connected sheets every ten minutes.
create or replace function public.wh_lead_sheets_refresh() returns void
language plpgsql security definer set search_path = public as $$
declare u text; s text;
begin
  select replace(value, 'wh-google', 'wh-leads') into u from wh_settings where key = 'google_url';
  select value into s from wh_settings where key = 'cron_secret';
  if u is null or s is null or not exists (select 1 from wh_lead_sheets where active and kind = 'link') then return; end if;
  perform net.http_post(url := u, body := '{"job":"sync"}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-wh-cron', s), timeout_milliseconds := 20000);
end $$;
revoke execute on function public.wh_lead_sheets_refresh() from public, anon, authenticated;
select cron.unschedule(jobid) from cron.job where jobname = 'wh-lead-sheets';
select cron.schedule('wh-lead-sheets', '*/10 * * * *', $$select public.wh_lead_sheets_refresh()$$);

-- =====================================================================
-- v35: every alert opens the exact thing it is about, and a trainer's finished day names the students.
-- Only the links (and one text) inside the functions change, so the text is replaced in what is live.
-- =====================================================================
do $do$
declare r record; def text; fresh text;
begin
  for r in select * from (values
    ('wh_auto_session_ctx', $a$'/students/' || s.student_id$a$, $b$'/sessions?open=' || s.id$b$),
    ('wh_auto_lead_ctx', $a$'/sales?tab=leads'$a$, $b$'/sales?lead=' || l.id$b$),
    ('wh_auto_tick', $a$'link', '/daily'$a$, $b$'link', '/daily?date=' || d0 || '&show=report'$b$),
    ('wh_trials_after', $a$'the enquiry was deleted'), '/sessions')$a$, $b$'the enquiry was deleted'), '/sessions' || coalesce('?date=' || old.date, ''))$b$),
    ('wh_trials_after', $a$new.child_name, '', '/sessions')$a$, $b$new.child_name, slot, '/sessions' || coalesce('?date=' || new.date, ''))$b$),
    ('wh_trials_after', $a$'/sessions')$a$, $b$'/sessions?open=' || new.id)$b$),
    ('wh_trials_after', $a$'/sales')$a$, $b$'/sales' || coalesce('?lead=' || new.lead_id, ''))$b$),
    ('wh_asks_after', $a$' finished: ' || new.title, '', '/daily')$a$, $b$' finished: ' || new.title, '', '/daily?show=' || new.id)$b$),
    ('wh_requests_after', $a$'/requests')$a$, $b$'/requests?show=' || new.id)$b$),
    ('wh_sessions_changed', $a$'Class cancelled: ' || child, was, '/sessions')$a$, $b$'Class cancelled: ' || child, was, link)$b$),
    ('wh_sessions_changed', $a$'Class moved to another trainer: ' || child, was, '/sessions')$a$, $b$'Class moved to another trainer: ' || child, was, '/sessions?date=' || old.date)$b$),
    ('wh_day_check', $a$' classes, all reports are in' end, '/sessions?trainer='$a$, $b$' classes, all reports are in' end || coalesce(': ' || (select string_agg(x.n, ', ' order by x.t) from (
      select st.name n, s.start_time t from wh_sessions s join wh_students st on st.id = s.student_id where s.trainer_id = p_trainer and s.date = p_date and s.status in ('Completed', 'Missed')
      union all select child_name || ' (trial)', start_time from wh_trials where trainer_id = p_trainer and date = p_date and status in ('Done', 'No-show')) x), ''), '/sessions?trainer='$b$)
  ) v(fn, old_text, new_text) loop
    def := pg_get_functiondef(('public.' || r.fn)::regproc);
    fresh := replace(def, r.old_text, r.new_text);
    if fresh <> def then execute fresh;
    elsif strpos(def, r.new_text) = 0 then raise exception '% does not have the text to change', r.fn;
    end if;
  end loop;
  -- The two to-do alerts for the person who has to do it.
  def := pg_get_functiondef('public.wh_asks_after'::regproc);
  fresh := regexp_replace(def, $a$nullif\(new\.note, ''\)\), '/daily'\)$a$, $b$nullif(new.note, '')), '/daily?show=' || new.id)$b$, 'g');
  if fresh <> def then execute fresh; end if;
end $do$;

-- Alerts already sent: point them at their item too, where it is certain which one that is.
update public.wh_notifications n set link = '/sessions?open=' || s.id from public.wh_sessions s
  where n.link = '/students/' || s.student_id and n.member_id = s.trainer_id and n.created_at = s.created_at;
update public.wh_notifications n set link = '/sessions?open=' || x.id from (
    select n2.id nid, min(s.id::text) id from public.wh_notifications n2 join public.wh_sessions s on s.status = 'Cancelled' and s.trainer_id = n2.member_id
      and n2.body = to_char(s.date, 'Dy DD Mon') || ' at ' || to_char(s.start_time, 'HH24:MI') join public.wh_students st on st.id = s.student_id and n2.title = 'Class cancelled: ' || st.name
    where n2.link = '/sessions' group by n2.id having count(*) = 1) x where x.nid = n.id;
update public.wh_notifications n set link = '/sessions?open=' || t.id from public.wh_trials t
  where n.link = '/sessions' and n.title = 'Trial to book: ' || t.child_name and n.created_at = t.created_at;
update public.wh_notifications n set link = '/requests?show=' || r.id from public.wh_requests r
  where n.link = '/requests' and ((n.title like 'Request from %' and n.created_at = r.created_at) or (n.member_id = r.member_id and n.title = 'Approved: ' || r.title and n.created_at = r.decided_at));

-- =====================================================================
-- v36: Batches. A group of students who take the same course together, with one trainer, at the same time.
-- Every student keeps their own class rows, so reports, hours and parents' reports stay per child.
-- What ties them together is batch_id: a trainer may have many rows at one time when they are the same batch.
-- =====================================================================
create table if not exists public.wh_batches (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> '' and length(name) <= 120),
  course_id uuid not null references public.wh_courses(id) on delete cascade,
  trainer_id uuid references public.wh_members(id) on delete set null,
  days int[] not null default '{}' check (days <@ array[0,1,2,3,4,5,6]),
  start_time time not null,
  end_time time not null,
  location text not null default '' check (length(location) <= 500),
  status text not null default 'Active' check (status in ('Active', 'Finished')),
  note text not null default '' check (length(note) <= 1000),
  created_at timestamptz not null default now(),
  check (end_time > start_time)
);
alter table public.wh_enrolments add column if not exists batch_id uuid references public.wh_batches(id) on delete set null;
alter table public.wh_sessions add column if not exists batch_id uuid references public.wh_batches(id);
create index if not exists wh_enrolments_batch on public.wh_enrolments(batch_id) where batch_id is not null;
create index if not exists wh_sessions_batch on public.wh_sessions(batch_id, date) where batch_id is not null;

-- Same rules as classes: who may read classes reads batches, the trainer reads their own, and who works in Classes changes them.
alter table public.wh_batches enable row level security;
revoke all on public.wh_batches from anon;
grant select, insert, update, delete on public.wh_batches to authenticated;
drop policy if exists wh_batches_read on public.wh_batches;
create policy wh_batches_read on public.wh_batches for select to authenticated
  using ((select wh_sees('classes') or wh_sees('yearlong')) or trainer_id = (select (wh_me()).id)
    or exists (select 1 from public.wh_sessions s where s.batch_id = wh_batches.id and s.trainer_id = (select (wh_me()).id)));
drop policy if exists wh_batches_add on public.wh_batches;
create policy wh_batches_add on public.wh_batches for insert to authenticated with check ((select wh_manages('classes')));
drop policy if exists wh_batches_edit on public.wh_batches;
create policy wh_batches_edit on public.wh_batches for update to authenticated using ((select wh_manages('classes'))) with check ((select wh_manages('classes')));
drop policy if exists wh_batches_delete on public.wh_batches;
create policy wh_batches_delete on public.wh_batches for delete to authenticated using ((select wh_leads_area('classes')));

-- Is the trainer busy? The rows of the same batch on that day don't count.
drop function if exists public.wh_trainer_taken(uuid, date, time, time, uuid);
create or replace function public.wh_trainer_taken(p_trainer uuid, p_date date, p_start time, p_end time, p_not uuid, p_batch uuid default null) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('wh_book:' || p_trainer || ':' || p_date, 0));
  return exists (select 1 from wh_sessions s where s.trainer_id = p_trainer and s.date = p_date and s.id <> p_not
                   and (p_batch is null or s.batch_id is distinct from p_batch)
                   and s.status in ('Scheduled','Completed') and s.start_time < p_end and p_start < s.end_time)
      or exists (select 1 from wh_trials t where t.trainer_id = p_trainer and t.date = p_date and t.id <> p_not
                   and t.status in ('Booked','Done') and t.start_time < p_end and p_start < t.end_time);
end $$;
revoke execute on function public.wh_trainer_taken(uuid, date, time, time, uuid, uuid) from public, anon, authenticated;

create or replace function public.wh_sessions_before() returns trigger
language plpgsql security definer set search_path = public as $$
declare e wh_enrolments;
begin
  if tg_op = 'UPDATE' and not wh_manages('classes') then
    new.enrolment_id := old.enrolment_id; new.student_id := old.student_id; new.trainer_id := old.trainer_id;
    new.date := old.date; new.start_time := old.start_time; new.end_time := old.end_time; new.batch_id := old.batch_id;
  end if;
  -- One student moved on their own is no longer in the class of the batch.
  if tg_op = 'UPDATE' and old.batch_id is not null and new.batch_id = old.batch_id and coalesce(current_setting('wh.batch', true), 'off') <> 'on'
     and (new.date, new.start_time, new.trainer_id) is distinct from (old.date, old.start_time, old.trainer_id) then new.batch_id := null; end if;
  select * into e from wh_enrolments where id = new.enrolment_id;
  new.student_id := e.student_id;
  if new.trainer_id is null then new.trainer_id := e.trainer_id; end if;
  if new.feedback is distinct from coalesce(case when tg_op = 'UPDATE' then old.feedback end, '') and new.feedback <> '' then new.feedback_at := now(); end if;
  if new.status in ('Scheduled','Completed') and new.trainer_id is not null
     and wh_trainer_taken(new.trainer_id, new.date, new.start_time, new.end_time, new.id, new.batch_id) then
    raise exception 'This trainer already has a session or a trial at that time.';
  end if;
  return new;
end $$;
revoke execute on function public.wh_sessions_before() from public, anon, authenticated;

-- Classes of the batch that are still to come.
create or replace function public.wh_batch_ahead(p_batch uuid) returns setof public.wh_sessions
language sql stable security definer set search_path = public as $$
  select * from wh_sessions where batch_id = p_batch and status = 'Scheduled' and date + start_time > now() at time zone 'Asia/Dubai'
$$;
revoke execute on function public.wh_batch_ahead(uuid) from public, anon, authenticated;

/* Put students in a batch. A student who already takes the course keeps that enrolment, and classes they already have at the
   batch's time join it. Then everybody gets the classes the batch has booked, as far as their course goes.
   p_plan: {"planned": 12, "minutes": 90, "hours": 18} for students who are new to the course. Returns the classes booked. */
create or replace function public.wh_batch_add(p_batch uuid, p_students uuid[], p_plan jsonb default '{}', p_tell boolean default true) returns int
language plpgsql security definer set search_path = public as $$
declare b wh_batches; child uuid; e wh_enrolments; other text; booked int := 0; n int; room int; c record; names text;
begin
  if not coalesce(wh_manages('classes'), false) then raise exception 'Only people who work in Classes can change a batch.'; end if;
  select * into b from wh_batches where id = p_batch for update;
  if b.id is null then raise exception 'This batch was not found.'; end if;
  if b.status <> 'Active' then raise exception 'This batch is finished. Make it active first.'; end if;
  if b.trainer_id is null then raise exception 'Choose a trainer for this batch first.'; end if;
  perform set_config('wh.length', 'on', true); perform set_config('wh.auto', 'on', true); perform set_config('wh.batch', 'on', true);
  foreach child in array p_students loop
    e := null;
    select * into e from wh_enrolments where student_id = child and course_id = b.course_id and status in ('Active', 'Paused') order by (batch_id = p_batch) desc nulls last, (status = 'Active') desc, created_at desc limit 1 for update;
    if e.batch_id = p_batch then continue; end if;
    select x.name into other from wh_batches x where x.id = e.batch_id and x.status = 'Active';
    if found then raise exception '% is already in the batch %. Remove them there first.', (select name from wh_students where id = child), other; end if;
    if e.id is null then
      insert into wh_enrolments (student_id, course_id, trainer_id, sessions_planned, class_minutes, course_hours, start_date, status, batch_id)
        values (child, b.course_id, b.trainer_id, coalesce((p_plan->>'planned')::int, (select nullif(sessions_planned, 0) from wh_courses where id = b.course_id), 12),
          (p_plan->>'minutes')::int, (p_plan->>'hours')::numeric, (now() at time zone 'Asia/Dubai')::date, 'Active', p_batch);
    else
      update wh_enrolments set batch_id = p_batch, trainer_id = b.trainer_id, status = 'Active' where id = e.id;
      update wh_sessions set batch_id = p_batch where enrolment_id = e.id and batch_id is null and status = 'Scheduled' and date + start_time > now() at time zone 'Asia/Dubai'
        and trainer_id = b.trainer_id and start_time = b.start_time and (extract(isodow from date)::int - 1) = any(b.days);
    end if;
  end loop;
  -- Everybody in the batch gets the same classes. This also fills the gap when a student with booked classes joined last.
  for e in select * from wh_enrolments where batch_id = p_batch and status = 'Active' order by created_at, id loop
    room := e.sessions_planned - (select count(*) from wh_sessions where enrolment_id = e.id and status in ('Scheduled', 'Completed'));
    for c in select date, start_time, max(end_time) end_time, (array_agg(trainer_id))[1] trainer_id, (array_agg(location))[1] location from wh_batch_ahead(p_batch) group by 1, 2 order by 1, 2 loop
      exit when room <= 0;
      if exists (select 1 from wh_sessions s where s.enrolment_id = e.id and s.date = c.date and s.status in ('Scheduled', 'Completed')) then continue; end if;
      insert into wh_sessions (enrolment_id, student_id, trainer_id, date, start_time, end_time, location, status, batch_id, booking_notify)
        values (e.id, e.student_id, c.trainer_id, c.date, c.start_time, c.end_time, c.location, 'Scheduled', p_batch, case when p_tell then 'parent' else 'none' end);
      booked := booked + 1; room := room - 1;
    end loop;
  end loop;
  perform set_config('wh.length', 'off', true); perform set_config('wh.auto', 'off', true); perform set_config('wh.batch', 'off', true);
  select string_agg(name, ', ' order by name), count(*) into names, n from wh_students where id = any(p_students);
  perform wh_tell(array[b.trainer_id], case when n = 1 then 'New student in ' else 'New students in ' end || b.name, left(names, 200), '/sessions?batch=' || b.id);
  return booked;
end $$;
revoke execute on function public.wh_batch_add(uuid, uuid[], jsonb, boolean) from public, anon;
grant execute on function public.wh_batch_add(uuid, uuid[], jsonb, boolean) to authenticated;

/* Take one student out: the classes still to come are cancelled, everything that happened stays. */
create or replace function public.wh_batch_remove(p_batch uuid, p_enrolment uuid) returns int
language plpgsql security definer set search_path = public as $$
declare b wh_batches; child text; n int;
begin
  if not coalesce(wh_manages('classes'), false) then raise exception 'Only people who work in Classes can change a batch.'; end if;
  select * into b from wh_batches where id = p_batch;
  select s.name into child from wh_enrolments e join wh_students s on s.id = e.student_id where e.id = p_enrolment and e.batch_id = p_batch;
  if child is null then raise exception 'This student is not in the batch any more.'; end if;
  perform set_config('wh.length', 'on', true);
  update wh_sessions set status = 'Cancelled' where id in (select id from wh_batch_ahead(p_batch) where enrolment_id = p_enrolment);
  get diagnostics n = row_count;
  perform set_config('wh.length', 'off', true);
  update wh_enrolments set batch_id = null where id = p_enrolment;
  perform wh_tell(array[b.trainer_id], child || ' left ' || b.name, case when n > 0 then n || case when n = 1 then ' class' else ' classes' end || ' cancelled for this student only' else '' end, '/sessions?batch=' || b.id);
  return n;
end $$;
revoke execute on function public.wh_batch_remove(uuid, uuid) from public, anon;
grant execute on function public.wh_batch_remove(uuid, uuid) to authenticated;

/* Book the classes of a batch, for every student in it. Days the trainer is busy are left out and named.
   Returns {"dates": 8, "classes": 24, "busy": ["2027-01-08"], "full": 1}; full: students whose course is already completely booked. */
create or replace function public.wh_batch_book(p_batch uuid, p_from date, p_weeks int, p_tell text default 'both') returns jsonb
language plpgsql security definer set search_path = public as $$
declare b wh_batches; d date; e wh_enrolments; busy jsonb := '[]'; days_booked int := 0; n int := 0; today_n int; first_day date; full_n int;
begin
  if not coalesce(wh_manages('classes'), false) then raise exception 'Only people who work in Classes can book classes.'; end if;
  if p_weeks not between 1 and 52 then raise exception 'Choose 1 to 52 weeks.'; end if;
  if p_from < (now() at time zone 'Asia/Dubai')::date then raise exception 'Choose today or a later day.'; end if;
  if p_tell not in ('both', 'trainer', 'parent', 'none') then raise exception 'Unknown alert choice.'; end if;
  select * into b from wh_batches where id = p_batch for update;
  if b.id is null then raise exception 'This batch was not found.'; end if;
  if b.status <> 'Active' then raise exception 'This batch is finished. Make it active first.'; end if;
  if b.trainer_id is null then raise exception 'Choose a trainer for this batch first.'; end if;
  if b.days = '{}' then raise exception 'Choose the days of this batch first.'; end if;
  select count(*) into full_n from wh_enrolments x where x.batch_id = p_batch and x.status = 'Active'
    and x.sessions_planned <= (select count(*) from wh_sessions where enrolment_id = x.id and status in ('Scheduled', 'Completed'));
  perform set_config('wh.auto', 'on', true);
  for d in select g::date from generate_series(p_from, p_from + p_weeks * 7 - 1, interval '1 day') g where (extract(isodow from g)::int - 1) = any(b.days) loop
    if wh_trainer_taken(b.trainer_id, d, b.start_time, b.end_time, b.id, b.id) then busy := busy || to_jsonb(d::text); continue; end if;
    today_n := 0;
    for e in select * from wh_enrolments x where x.batch_id = p_batch and x.status = 'Active'
        and x.sessions_planned > (select count(*) from wh_sessions where enrolment_id = x.id and status in ('Scheduled', 'Completed'))
        and not exists (select 1 from wh_sessions where enrolment_id = x.id and date = d and status in ('Scheduled', 'Completed')) order by x.created_at, x.id loop
      insert into wh_sessions (enrolment_id, student_id, trainer_id, date, start_time, end_time, location, status, batch_id, booking_notify)
        values (e.id, e.student_id, b.trainer_id, d, b.start_time, b.end_time, b.location, 'Scheduled', p_batch, case when p_tell in ('both', 'parent') then 'parent' else 'none' end);
      today_n := today_n + 1;
    end loop;
    if today_n > 0 then n := n + today_n; days_booked := days_booked + 1; first_day := coalesce(first_day, d); end if;
  end loop;
  perform set_config('wh.auto', 'off', true);
  if n > 0 and p_tell in ('both', 'trainer') then
    perform wh_tell(array[b.trainer_id], 'Classes booked for ' || b.name, days_booked || case when days_booked = 1 then ' class, ' else ' classes, first ' end || to_char(first_day, 'Dy DD Mon') || ' at ' || to_char(b.start_time, 'HH24:MI'), '/sessions?batch=' || b.id);
  end if;
  return jsonb_build_object('dates', days_booked, 'classes', n, 'busy', busy, 'full', full_n);
end $$;
revoke execute on function public.wh_batch_book(uuid, date, int, text) from public, anon;
grant execute on function public.wh_batch_book(uuid, date, int, text) to authenticated;

/* Move or cancel one class of the batch for everybody. p_new: {"date","start","end","trainer","location"}, or null to cancel. */
create or replace function public.wh_batch_class(p_batch uuid, p_date date, p_start time, p_new jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare b wh_batches; ids uuid[]; old_trainer uuid; who uuid; n int; was text := to_char(p_date, 'Dy DD Mon') || ' at ' || to_char(p_start, 'HH24:MI'); slot text;
begin
  if not coalesce(wh_manages('classes'), false) then raise exception 'Only people who work in Classes can change a class.'; end if;
  select * into b from wh_batches where id = p_batch;
  select array_agg(id), (array_agg(trainer_id))[1] into ids, old_trainer from wh_sessions where batch_id = p_batch and date = p_date and start_time = p_start and status = 'Scheduled';
  if ids is null then raise exception 'The class changed in the meantime. Close this window and open it again.'; end if;
  perform set_config('wh.length', 'on', true); perform set_config('wh.batch', 'on', true);
  if p_new is null then update wh_sessions set status = 'Cancelled' where id = any(ids);
  else
    update wh_sessions set date = (p_new->>'date')::date, start_time = (p_new->>'start')::time, end_time = (p_new->>'end')::time, trainer_id = (p_new->>'trainer')::uuid, location = coalesce(p_new->>'location', '') where id = any(ids);
  end if;
  get diagnostics n = row_count;
  perform set_config('wh.length', 'off', true); perform set_config('wh.batch', 'off', true);
  if p_date < (now() at time zone 'Asia/Dubai')::date then return n; end if;
  if p_new is null then perform wh_tell(array[old_trainer], 'Class cancelled: ' || b.name, was, '/sessions?batch=' || b.id); return n; end if;
  who := (p_new->>'trainer')::uuid;
  slot := concat_ws(', ', to_char((p_new->>'date')::date, 'Dy DD Mon') || ' at ' || left(p_new->>'start', 5), nullif(p_new->>'location', ''));
  if who is distinct from old_trainer then
    perform wh_tell(array[old_trainer], 'Class moved to another trainer: ' || b.name, was, '/sessions?date=' || p_date);
    perform wh_tell(array[who], 'New class for you: ' || b.name, slot, '/sessions?batch=' || b.id);
  else perform wh_tell(array[who], 'Class changed: ' || b.name, 'Now ' || slot || ', was ' || was, '/sessions?batch=' || b.id);
  end if;
  return n;
end $$;
revoke execute on function public.wh_batch_class(uuid, date, time, jsonb) from public, anon;
grant execute on function public.wh_batch_class(uuid, date, time, jsonb) to authenticated;

/* Change the batch. The classes still to come at the old time follow with the new time, trainer and place; the days count for classes booked from now on. */
create or replace function public.wh_batch_save(p_batch uuid, p_new jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare o wh_batches; b wh_batches; ids uuid[]; n int := 0;
begin
  if not coalesce(wh_manages('classes'), false) then raise exception 'Only people who work in Classes can change a batch.'; end if;
  select * into o from wh_batches where id = p_batch for update;
  if o.id is null then raise exception 'This batch was not found.'; end if;
  select array_agg(id) into ids from wh_batch_ahead(p_batch) where start_time = o.start_time;
  update wh_batches set name = p_new->>'name', trainer_id = (p_new->>'trainer')::uuid, days = array(select jsonb_array_elements_text(p_new->'days')::int), start_time = (p_new->>'start')::time, end_time = (p_new->>'end')::time,
    location = coalesce(p_new->>'location', ''), status = coalesce(p_new->>'status', status), note = coalesce(p_new->>'note', '') where id = p_batch returning * into b;
  if b.status = 'Finished' and exists (select 1 from wh_batch_ahead(p_batch)) then raise exception 'This batch still has classes booked. Cancel them first.'; end if;
  if b.trainer_id is distinct from o.trainer_id then update wh_enrolments set trainer_id = b.trainer_id where batch_id = p_batch and status in ('Active', 'Paused'); end if;
  if ids is not null and (b.start_time, b.end_time, b.trainer_id, b.location) is distinct from (o.start_time, o.end_time, o.trainer_id, o.location) then
    perform set_config('wh.length', 'on', true); perform set_config('wh.batch', 'on', true);
    update wh_sessions set start_time = b.start_time, end_time = b.end_time, trainer_id = b.trainer_id, location = b.location where id = any(ids);
    get diagnostics n = row_count;
    perform set_config('wh.length', 'off', true); perform set_config('wh.batch', 'off', true);
    if b.trainer_id is distinct from o.trainer_id then
      perform wh_tell(array[o.trainer_id], b.name || ' has another trainer now', '', '/sessions');
      perform wh_tell(array[b.trainer_id], 'New batch for you: ' || b.name, to_char(b.start_time, 'HH24:MI') || ' to ' || to_char(b.end_time, 'HH24:MI'), '/sessions?batch=' || b.id);
    else perform wh_tell(array[b.trainer_id], 'Batch changed: ' || b.name, concat_ws(', ', 'Classes are now ' || to_char(b.start_time, 'HH24:MI') || ' to ' || to_char(b.end_time, 'HH24:MI'), nullif(b.location, '')), '/sessions?batch=' || b.id);
    end if;
  end if;
  return n;
end $$;
revoke execute on function public.wh_batch_save(uuid, jsonb) from public, anon;
grant execute on function public.wh_batch_save(uuid, jsonb) to authenticated;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'wh_batches') then
    alter publication supabase_realtime add table public.wh_batches;
  end if;
end $$;

-- =====================================================================
-- v37: Leave. Approved leave in UWR Leave (TimeOff) shows in WorkHub by itself.
-- UWR Leave is in the same database. WorkHub only reads its tables (requests, decisions, staff, settings) and changes nothing there.
-- Kept here: who is away and from when to when. Never the kind of leave or the reason, those stay in UWR Leave.
-- =====================================================================
create table if not exists public.wh_leave (
  id uuid primary key,                          -- the request in UWR Leave
  member_id uuid not null references public.wh_members(id) on delete cascade,
  start_date date not null,
  end_date date not null,
  from_time time not null default '00:00',      -- half a day off: only until, or only from, the middle of the working day
  to_time time not null default '24:00',
  created_at timestamptz not null default now(),
  check (end_date >= start_date)
);
create index if not exists wh_leave_member on public.wh_leave(member_id, start_date);

-- A trainer reads their own, and who can see all classes reads everybody's. Only wh_sync_leave writes.
alter table public.wh_leave enable row level security;
revoke all on public.wh_leave from anon, authenticated;
grant select on public.wh_leave to authenticated;
drop policy if exists wh_leave_read on public.wh_leave;
create policy wh_leave_read on public.wh_leave for select to authenticated
  using ((select wh_sees('classes')) or member_id = (select (wh_me()).id));

create or replace function public.wh_on_leave(p_trainer uuid, p_date date, p_start time, p_end time) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from wh_leave where member_id = p_trainer and p_date between start_date and end_date and from_time < p_end and p_start < to_time)
$$;
revoke execute on function public.wh_on_leave(uuid, date, time, time) from public, anon, authenticated;

-- The approved leave of trainers, as UWR Leave has it right now. Half a day splits at the middle of the working hours set there.
create or replace function public.wh_leave_now() returns table (id uuid, member_id uuid, start_date date, end_date date, from_time time, to_time time)
language plpgsql stable security definer set search_path = public as $$
declare mid time;
begin
  select (v->>'start')::time + ((v->>'end')::time - (v->>'start')::time) / 2 into mid from settings where k = 'hours';
  mid := coalesce(mid, '13:00');
  return query select r.id, m.id, r.start_d, r.end_d, case when r.extra->>'half' = 'pm' then mid else time '00:00' end, case when r.extra->>'half' = 'am' then mid else time '24:00' end
    from requests r join staff s on s.id = r.staff_id and not coalesce(s.archived, false)
    cross join lateral (select x.id from wh_members x where (x.access = 'trainer' or x.is_trainer) and (x.user_id = s.id or lower(x.email) = lower(s.email))
      order by (x.user_id = s.id) desc nulls last limit 1) m
    where r.cancelled_at is null and r.end_d >= (now() at time zone 'Asia/Dubai')::date - 31 and req_status(r.id) = 'Approved';
end $$;
revoke execute on function public.wh_leave_now() from public, anon, authenticated;

/* Copies it into wh_leave, every minute. A cancelled, reopened or moved leave follows.
   When new or moved leave falls on something already booked, whoever is in charge of Classes gets one alert. Returns the rows changed. */
create or replace function public.wh_sync_leave() returns int
language plpgsql security definer set search_path = public as $$
declare
  today date := (now() at time zone 'Asia/Dubai')::date; l record; total int := 0; booked int; clubs int; what text;
begin
  -- A WorkHub without UWR Leave next to it has nothing to copy.
  if to_regclass('public.requests') is null or not pg_try_advisory_xact_lock(hashtextextended('wh_sync_leave', 0)) then return 0; end if;
  delete from wh_leave where id not in (select n.id from wh_leave_now() n);
  get diagnostics total = row_count;
  for l in
    insert into wh_leave as w (id, member_id, start_date, end_date, from_time, to_time) select * from wh_leave_now()
    on conflict (id) do update set member_id = excluded.member_id, start_date = excluded.start_date, end_date = excluded.end_date, from_time = excluded.from_time, to_time = excluded.to_time
      where (w.member_id, w.start_date, w.end_date, w.from_time, w.to_time) is distinct from (excluded.member_id, excluded.start_date, excluded.end_date, excluded.from_time, excluded.to_time)
    returning w.*
  loop
    total := total + 1;
    -- A class of a batch is one class, however many students are in it.
    select count(distinct coalesce(batch_id::text || date || start_time, id::text)) into booked from wh_sessions
      where trainer_id = l.member_id and status = 'Scheduled' and date >= today and date between l.start_date and l.end_date and l.from_time < end_time and start_time < l.to_time;
    select booked + count(*) into booked from wh_trials
      where trainer_id = l.member_id and status = 'Booked' and date >= today and date between l.start_date and l.end_date and l.from_time < end_time and start_time < l.to_time;
    select count(distinct g.id) into clubs from wh_school_groups g, generate_series(greatest(l.start_date, today), l.end_date, interval '1 day') d
      where g.kind = 'activity' and g.status = 'Active' and l.member_id = any(g.trainer_ids) and (extract(isodow from d)::int - 1) = any(g.days)
        and d::date >= coalesce(g.start_date, d::date) and d::date <= coalesce(g.end_date, d::date)
        and l.from_time < coalesce(g.end_time, '24:00') and coalesce(g.start_time, '00:00') < l.to_time;
    what := concat_ws(' and ', case when booked > 0 then booked || case when booked = 1 then ' class' else ' classes' end end,
      case when clubs > 0 then clubs || ' after-school ' || case when clubs = 1 then 'group' else 'groups' end end);
    if what <> '' and wh_once(concat_ws(':', 'leave', l.id, l.member_id, l.start_date, l.end_date, l.from_time, l.to_time)) then
      perform wh_tell(wh_in_charge('classes'), (select name from wh_members where id = l.member_id) || ' is on leave with classes booked',
        case when l.start_date = l.end_date then to_char(l.start_date, 'Dy DD Mon') else to_char(l.start_date, 'Dy DD Mon') || ' to ' || to_char(l.end_date, 'Dy DD Mon') end
          || '. Find another trainer or day for ' || what || '.', '/availability?show=' || l.id);
    end if;
  end loop;
  return total;
end $$;
revoke execute on function public.wh_sync_leave() from public, anon, authenticated;

/* Nobody is booked while they are on leave. What was booked before the leave stays until somebody moves it, and can still be edited.
   These run after wh_sessions_before and wh_trials_before (triggers go by name), so the trainer is filled in. */
create or replace function public.wh_sessions_leave() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status <> 'Scheduled' or not wh_on_leave(new.trainer_id, new.date, new.start_time, new.end_time) then return new; end if;
  if tg_op = 'UPDATE' and old.status = 'Scheduled' and (new.trainer_id, new.date) is not distinct from (old.trainer_id, old.date)
     and wh_on_leave(old.trainer_id, old.date, old.start_time, old.end_time) then return new; end if;
  -- A student joining a batch gets the classes the batch already has.
  if tg_op = 'INSERT' and new.batch_id is not null and exists (select 1 from wh_sessions where batch_id = new.batch_id and date = new.date and start_time = new.start_time
     and trainer_id = new.trainer_id and status = 'Scheduled') then return new; end if;
  raise exception '% is on leave on %. Choose another trainer or day.', (select name from wh_members where id = new.trainer_id), to_char(new.date, 'FMDD Mon');
end $$;
revoke execute on function public.wh_sessions_leave() from public, anon, authenticated;
drop trigger if exists wh_sessions_leave on public.wh_sessions;
create trigger wh_sessions_leave before insert or update of trainer_id, date, start_time, end_time, status on public.wh_sessions for each row execute function public.wh_sessions_leave();

create or replace function public.wh_trials_leave() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status <> 'Booked' or new.trainer_id is null or not wh_on_leave(new.trainer_id, new.date, new.start_time, new.end_time) then return new; end if;
  if tg_op = 'UPDATE' and old.status = 'Booked' and (new.trainer_id, new.date) is not distinct from (old.trainer_id, old.date)
     and wh_on_leave(old.trainer_id, old.date, old.start_time, old.end_time) then return new; end if;
  raise exception '% is on leave on %. Choose another trainer or day.', (select name from wh_members where id = new.trainer_id), to_char(new.date, 'FMDD Mon');
end $$;
revoke execute on function public.wh_trials_leave() from public, anon, authenticated;
drop trigger if exists wh_trials_leave on public.wh_trials;
create trigger wh_trials_leave before insert or update of trainer_id, date, start_time, end_time, status on public.wh_trials for each row execute function public.wh_trials_leave();

/* Book the classes of a batch, for every student in it. Days the trainer is busy or on leave are left out and named.
   Returns {"dates": 8, "classes": 24, "busy": ["2027-01-08"], "leave": [], "full": 1}; full: students whose course is already completely booked. */
create or replace function public.wh_batch_book(p_batch uuid, p_from date, p_weeks int, p_tell text default 'both') returns jsonb
language plpgsql security definer set search_path = public as $$
declare b wh_batches; d date; e wh_enrolments; busy jsonb := '[]'; away jsonb := '[]'; days_booked int := 0; n int := 0; today_n int; first_day date; full_n int;
begin
  if not coalesce(wh_manages('classes'), false) then raise exception 'Only people who work in Classes can book classes.'; end if;
  if p_weeks not between 1 and 52 then raise exception 'Choose 1 to 52 weeks.'; end if;
  if p_from < (now() at time zone 'Asia/Dubai')::date then raise exception 'Choose today or a later day.'; end if;
  if p_tell not in ('both', 'trainer', 'parent', 'none') then raise exception 'Unknown alert choice.'; end if;
  select * into b from wh_batches where id = p_batch for update;
  if b.id is null then raise exception 'This batch was not found.'; end if;
  if b.status <> 'Active' then raise exception 'This batch is finished. Make it active first.'; end if;
  if b.trainer_id is null then raise exception 'Choose a trainer for this batch first.'; end if;
  if b.days = '{}' then raise exception 'Choose the days of this batch first.'; end if;
  select count(*) into full_n from wh_enrolments x where x.batch_id = p_batch and x.status = 'Active'
    and x.sessions_planned <= (select count(*) from wh_sessions where enrolment_id = x.id and status in ('Scheduled', 'Completed'));
  perform set_config('wh.auto', 'on', true);
  for d in select g::date from generate_series(p_from, p_from + p_weeks * 7 - 1, interval '1 day') g where (extract(isodow from g)::int - 1) = any(b.days) loop
    if wh_on_leave(b.trainer_id, d, b.start_time, b.end_time) then away := away || to_jsonb(d::text); continue; end if;
    if wh_trainer_taken(b.trainer_id, d, b.start_time, b.end_time, b.id, b.id) then busy := busy || to_jsonb(d::text); continue; end if;
    today_n := 0;
    for e in select * from wh_enrolments x where x.batch_id = p_batch and x.status = 'Active'
        and x.sessions_planned > (select count(*) from wh_sessions where enrolment_id = x.id and status in ('Scheduled', 'Completed'))
        and not exists (select 1 from wh_sessions where enrolment_id = x.id and date = d and status in ('Scheduled', 'Completed')) order by x.created_at, x.id loop
      insert into wh_sessions (enrolment_id, student_id, trainer_id, date, start_time, end_time, location, status, batch_id, booking_notify)
        values (e.id, e.student_id, b.trainer_id, d, b.start_time, b.end_time, b.location, 'Scheduled', p_batch, case when p_tell in ('both', 'parent') then 'parent' else 'none' end);
      today_n := today_n + 1;
    end loop;
    if today_n > 0 then n := n + today_n; days_booked := days_booked + 1; first_day := coalesce(first_day, d); end if;
  end loop;
  perform set_config('wh.auto', 'off', true);
  if n > 0 and p_tell in ('both', 'trainer') then
    perform wh_tell(array[b.trainer_id], 'Classes booked for ' || b.name, days_booked || case when days_booked = 1 then ' class, ' else ' classes, first ' end || to_char(first_day, 'Dy DD Mon') || ' at ' || to_char(b.start_time, 'HH24:MI'), '/sessions?batch=' || b.id);
  end if;
  return jsonb_build_object('dates', days_booked, 'classes', n, 'busy', busy, 'leave', away, 'full', full_n);
end $$;
revoke execute on function public.wh_batch_book(uuid, date, int, text) from public, anon;
grant execute on function public.wh_batch_book(uuid, date, int, text) to authenticated;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'wh_leave') then
    alter publication supabase_realtime add table public.wh_leave;
  end if;
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('wh-leave', '* * * * *', 'select public.wh_sync_leave()');
  end if;
end $$;
select public.wh_sync_leave();

-- v38: A colour chosen for a bar in the timeline, for a task or a whole project. Empty = the usual colour (by type or by team).
-- Who may change it follows the existing rules for changing the task or the project.
alter table public.wh_tasks add column if not exists color text not null default ''
  check (color in ('', 'blue', 'teal', 'green', 'yellow', 'orange', 'red', 'pink', 'purple', 'grey'));
alter table public.wh_projects add column if not exists color text not null default ''
  check (color in ('', 'blue', 'teal', 'green', 'yellow', 'orange', 'red', 'pink', 'purple', 'grey'));

-- v39: The app says "task" everywhere instead of "issue". The same for the texts of alerts and the ready-made automations.
do $$
declare x record; def text;
begin
  for x in select * from (values
    ('wh_auto_tasks_event', 'New issue: {title}', 'New task: {title}'),
    ('wh_projects_tell', 'You can add issues and tasks and give them to people.', 'You can add tasks and give them to people.')) v(fn, old, new)
  loop
    select pg_get_functiondef(p.oid) into strict def from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = x.fn;
    if position(x.old in def) > 0 then execute replace(def, x.old, x.new); end if;
  end loop;
end $$;
update public.wh_automations set name = replace(replace(name, 'Issue done', 'Task done'), 'Overdue issue', 'Overdue task')
  where name like 'Issue done%' or name like 'Overdue issue%';

-- =====================================================================
-- v40: Performance. What each trainer did, counted by the database; points lost for reports that are missing or late;
-- a weekly check by the manager, with reminders until it is done; ratings from parents and clients, asked for and stored automatically.
--   Reading: a person sees their own numbers. The owner sees everybody's, a manager those of the people they lead (wh_can_rate).
--   A trainer never sees who rated them: only averages and comments, once 3 have answered.
-- =====================================================================

-- ---------- Who leads whom. The same people who may give a trainer a to-do (wh_can_ask), plus a person's own manager.
create or replace function public.wh_can_rate(p_member uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select m.id <> me.id and not m.is_owner and (me.is_owner or m.manager_id = me.id
      or (me.access = 'ops' and wh_is_head(me.role) and (m.access = 'trainer' or m.is_trainer)))
    from (select * from wh_me()) me, wh_members m where m.id = p_member), false)
$$;
revoke execute on function public.wh_can_rate(uuid) from public, anon;
grant execute on function public.wh_can_rate(uuid) to authenticated;

-- Who is reminded about someone: their own manager, else the head of training, else the owner.
create or replace function public.wh_raters(p_member uuid) returns uuid[]
language sql stable security definer set search_path = public as $$
  with m as (select * from wh_members where id = p_member),
    heads as (select h.id from wh_members h, m where h.access = 'ops' and wh_is_head(h.role) and h.id <> m.id and (m.access = 'trainer' or m.is_trainer))
  select case when (select manager_id from m) is not null then array[(select manager_id from m)]
    when exists (select 1 from heads) then array(select id from heads) else array(select id from wh_members where is_owner) end
$$;
revoke execute on function public.wh_raters(uuid) from public, anon, authenticated;

-- Points count from this day on: nobody loses points for the time before the rules were known.
insert into public.wh_settings (key, value) values ('points_from', greatest(date '2027-01-01', (now() at time zone 'Asia/Dubai')::date)::text) on conflict (key) do nothing;

-- ---------- When a class report first came in. feedback_at moves when somebody corrects the text, this does not.
alter table public.wh_sessions add column if not exists reported_at timestamptz;
create or replace function public.wh_sessions_first_report() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.reported_at := case when tg_op = 'UPDATE' then old.reported_at end;
  if new.status = 'Scheduled' then new.reported_at := null;
  elsif new.reported_at is null and (new.status = 'Missed' or (new.status = 'Completed' and btrim(new.feedback) <> '')) then new.reported_at := now(); end if;
  return new;
end $$;
revoke execute on function public.wh_sessions_first_report() from public, anon, authenticated;
-- Quietly: the classes themselves did not change, so no alert and no calendar update.
alter table public.wh_sessions disable trigger user;
update public.wh_sessions set reported_at = feedback_at where reported_at is null and feedback_at is not null and status in ('Completed', 'Missed');
alter table public.wh_sessions enable trigger user;
drop trigger if exists wh_sessions_first_report on public.wh_sessions;
create trigger wh_sessions_first_report before insert or update on public.wh_sessions for each row execute function public.wh_sessions_first_report();

-- ---------- The weekly check: how the week went, and one thing to work on.
create table if not exists public.wh_checks (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.wh_members(id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  by_id uuid references public.wh_members(id) on delete set null,
  work int not null check (work between 1 and 5),
  trend text not null default 'Same' check (trend in ('Better', 'Same', 'Slipping')),
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (member_id, week_start)
);
create or replace function public.wh_checks_before() returns trigger
language plpgsql security definer set search_path = public as $$
declare week date := date_trunc('week', now() at time zone 'Asia/Dubai')::date;
begin
  if tg_op = 'UPDATE' then new.member_id := old.member_id; new.week_start := old.week_start; new.created_at := old.created_at; end if;
  if new.week_start not in (week, week - 7) then raise exception 'A weekly check can be filled in for this week and last week.'; end if;
  if new.work <= 2 and btrim(new.note) = '' then raise exception 'Write what to work on when the rating is 1 or 2.'; end if;
  new.by_id := (wh_me()).id; new.updated_at := now();
  return new;
end $$;
create or replace function public.wh_checks_after() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform wh_tell(array[new.member_id], 'Your weekly check is in: ' || new.work || ' of 5', new.note, '/performance?show=' || new.id);
  return null;
end $$;
revoke execute on function public.wh_checks_before(), public.wh_checks_after() from public, anon, authenticated;
drop trigger if exists wh_checks_before on public.wh_checks;
create trigger wh_checks_before before insert or update on public.wh_checks for each row execute function public.wh_checks_before();
drop trigger if exists wh_checks_after on public.wh_checks;
create trigger wh_checks_after after insert on public.wh_checks for each row execute function public.wh_checks_after();

alter table public.wh_checks enable row level security;
revoke all on public.wh_checks from anon, authenticated;
grant select, insert, update on public.wh_checks to authenticated;
drop policy if exists wh_checks_read on public.wh_checks;
create policy wh_checks_read on public.wh_checks for select to authenticated using (member_id = (select (wh_me()).id) or wh_can_rate(member_id));
drop policy if exists wh_checks_add on public.wh_checks;
create policy wh_checks_add on public.wh_checks for insert to authenticated with check (wh_can_rate(member_id));
drop policy if exists wh_checks_edit on public.wh_checks;
create policy wh_checks_edit on public.wh_checks for update to authenticated using (wh_can_rate(member_id)) with check (wh_can_rate(member_id));

-- ---------- Ratings from parents and clients
alter table public.wh_school_groups add column if not exists contact_name text not null default '', add column if not exists contact_email text not null default '';
alter table public.wh_trainings add column if not exists contact_name text not null default '', add column if not exists contact_email text not null default '';
alter table public.wh_projects add column if not exists contact_name text not null default '', add column if not exists contact_email text not null default '';

create table if not exists public.wh_ratings (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,                      -- what it is about, so nobody is asked twice for the same thing
  kind text not null check (kind in ('Class 6', 'End of course', 'Competition', 'Program')),
  about text not null default '',                -- the course, competition, program or project
  trainer_ids uuid[] not null default '{}',
  student_id uuid references public.wh_students(id) on delete cascade,
  enrolment_id uuid references public.wh_enrolments(id) on delete cascade,
  due_at timestamptz not null default now() + interval '1 hour',   -- time to undo a class that was completed by mistake
  sends int not null default 0,
  last_sent_at timestamptz,
  claimed_at timestamptz,
  problem text not null default '',              -- why the link could not be sent
  enjoy int check (enjoy between 1 and 5),
  teach int check (teach between 1 and 5),
  ready int check (ready between 1 and 5),
  next text not null default '' check (next in ('', 'Yes', 'Maybe', 'No')),
  comment text not null default '',
  answered_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists wh_ratings_trainers on public.wh_ratings using gin (trainer_ids);
create index if not exists wh_ratings_student on public.wh_ratings(student_id);
create index if not exists wh_ratings_enrolment on public.wh_ratings(enrolment_id);
-- The private links, apart from the ratings: only the server reads them, so nobody at UWR can answer for a parent.
create table if not exists public.wh_rating_links (
  rating_id uuid primary key references public.wh_ratings(id) on delete cascade,
  token text not null unique default encode(extensions.gen_random_bytes(18), 'hex'),
  created_at timestamptz not null default now()
);
alter table public.wh_rating_links enable row level security;
revoke all on public.wh_rating_links from anon, authenticated;
alter table public.wh_ratings enable row level security;
revoke all on public.wh_ratings from anon, authenticated;
grant select on public.wh_ratings to authenticated;
drop policy if exists wh_ratings_read on public.wh_ratings;
create policy wh_ratings_read on public.wh_ratings for select to authenticated
  using ((select wh_is_owner()) or (not (select (wh_me()).id) = any(trainer_ids) and exists (select 1 from unnest(trainer_ids) t where wh_can_rate(t))));

create or replace function public.wh_rating_ask(p_key text, p_kind text, p_about text, p_trainers uuid[], p_student uuid default null, p_enrolment uuid default null, p_due timestamptz default null) returns boolean
language plpgsql security definer set search_path = public as $$
declare rid uuid;
begin
  if coalesce(cardinality(array_remove(p_trainers, null)), 0) = 0 then return false; end if;
  insert into wh_ratings (key, kind, about, trainer_ids, student_id, enrolment_id, due_at)
    values (p_key, p_kind, coalesce(p_about, ''), array_remove(p_trainers, null), p_student, p_enrolment, coalesce(p_due, now() + interval '1 hour'))
    on conflict (key) do nothing returning id into rid;
  if rid is null then return false; end if;
  insert into wh_rating_links (rating_id) values (rid);
  return true;
end $$;

-- After the 6th class, and after the last one. A course of 7 classes or less is only rated at its end.
create or replace function public.wh_sessions_rating() returns trigger
language plpgsql security definer set search_path = public as $$
declare e wh_enrolments; n int; course text;
begin
  select * into e from wh_enrolments where id = new.enrolment_id;
  if e.status = 'Cancelled' then return null; end if;
  select count(*) into n from wh_sessions where enrolment_id = e.id and status = 'Completed';
  course := (select name from wh_courses where id = e.course_id);
  if e.sessions_planned > 0 and n >= e.sessions_planned then
    perform wh_rating_ask('end:' || e.id, 'End of course', course, array[coalesce(e.trainer_id, new.trainer_id)], e.student_id, e.id);
  elsif n >= 6 and (e.sessions_planned = 0 or e.sessions_planned > 7) then
    perform wh_rating_ask('six:' || e.id, 'Class 6', course, array[coalesce(e.trainer_id, new.trainer_id)], e.student_id, e.id);
  end if;
  return null;
end $$;
drop trigger if exists wh_sessions_rating on public.wh_sessions;
create trigger wh_sessions_rating after update of status on public.wh_sessions for each row
  when (new.status = 'Completed' and old.status is distinct from new.status) execute function public.wh_sessions_rating();

create or replace function public.wh_enrolments_rating() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from wh_sessions where enrolment_id = new.id and status = 'Completed') then
    perform wh_rating_ask('end:' || new.id, 'End of course', (select name from wh_courses where id = new.course_id), array[new.trainer_id], new.student_id, new.id);
  end if;
  return null;
end $$;
drop trigger if exists wh_enrolments_rating on public.wh_enrolments;
create trigger wh_enrolments_rating after update of status on public.wh_enrolments for each row
  when (new.status = 'Completed' and old.status is distinct from new.status) execute function public.wh_enrolments_rating();

-- A school program, a workshop or a client project that is finished: the contact there rates it.
create or replace function public.wh_program_rating() returns trigger
language plpgsql security definer set search_path = public as $$
declare r jsonb := to_jsonb(new);
begin
  if tg_table_name = 'wh_school_groups' and r->>'status' = 'Finished' then
    perform wh_rating_ask('school:' || new.id, 'Program', concat_ws(', ', r->>'name', r->>'school'), array(select jsonb_array_elements_text(r->'trainer_ids')::uuid));
  elsif tg_table_name = 'wh_trainings' and r->>'status' = 'Delivered' then
    perform wh_rating_ask('workshop:' || new.id, 'Program', r->>'title', array[(r->>'trainer_id')::uuid]);
  elsif tg_table_name = 'wh_projects' and r->>'status' = 'Completed' and r->>'contact_email' <> '' then
    perform wh_rating_ask('project:' || new.id, 'Program', r->>'name', array[(r->>'owner_id')::uuid]);
  end if;
  return null;
end $$;
do $$
declare t text;
begin
  foreach t in array array['wh_school_groups', 'wh_trainings', 'wh_projects'] loop
    execute format('drop trigger if exists wh_program_rating on public.%I', t);
    execute format('create trigger wh_program_rating after update of status on public.%I for each row when (old.status is distinct from new.status) execute function public.wh_program_rating()', t);
  end loop;
end $$;

-- What a rating needs to be sent: the address, or the reason there is none.
create or replace function public.wh_rating_to(r public.wh_ratings, out name text, out email text, out problem text)
language plpgsql stable security definer set search_path = public as $$
declare s wh_students; x uuid;
begin
  problem := '';
  if r.student_id is not null then
    select * into s from wh_students where id = r.student_id;
    name := s.guardian_name; email := btrim(coalesce(s.guardian_email, ''));
    if not s.notify_guardian then problem := 'Messages to this parent are switched off'; end if;
  else
    x := split_part(r.key, ':', 2)::uuid;
    case split_part(r.key, ':', 1)
      when 'school' then select g.contact_name, btrim(g.contact_email) into name, email from wh_school_groups g where g.id = x;
      when 'workshop' then select g.contact_name, btrim(g.contact_email) into name, email from wh_trainings g where g.id = x;
      else select g.contact_name, btrim(g.contact_email) into name, email from wh_projects g where g.id = x;
    end case;
  end if;
  if problem = '' and coalesce(email, '') !~ '^[^@\s,;<>"]+@[^@\s,;<>"]+\.[^@\s,;<>"]+$' then
    problem := case when r.student_id is not null then 'No email of the parent' else 'No email of the contact' end;
  end if;
end $$;

-- The ratings to send now, taken so that no other run sends them too. First after class, then reminders after 3 and 7 days, only by day.
create or replace function public.wh_ratings_due(p_max int default 20) returns table (id uuid, token text, kind text, about text, child text, trainers text, name text, email text, sends int)
language plpgsql security definer set search_path = public as $$
begin
  if (now() at time zone 'Asia/Dubai')::time not between '09:00' and '20:00' then return; end if;
  return query
  with due as (
    select r.id rid, t.name to_name, t.email to_email from wh_ratings r, lateral wh_rating_to(r) t
    where r.answered_at is null and t.problem = '' and (r.claimed_at is null or r.claimed_at < now() - interval '1 hour') and r.sends < 3
      and case when r.sends = 0 then r.due_at <= now() and r.due_at > now() - interval '14 days'
               else r.last_sent_at <= now() - case when r.sends = 1 then interval '3 days' else interval '4 days' end end
    order by r.due_at limit greatest(0, least(p_max, 50)) for update of r skip locked),
  taken as (update wh_ratings r set claimed_at = now() from due where r.id = due.rid returning r.*, due.to_name, due.to_email)
  select k.id, l.token, k.kind, k.about, coalesce((select s.name from wh_students s where s.id = k.student_id), ''),
    coalesce((select string_agg(m.name, ' and ' order by m.name) from wh_members m where m.id = any(k.trainer_ids)), ''), coalesce(k.to_name, ''), k.to_email, k.sends
  from taken k join wh_rating_links l on l.rating_id = k.id;
end $$;
create or replace function public.wh_rating_sent(p_id uuid, p_problem text default '') returns void
language sql security definer set search_path = public as $$
  update wh_ratings set claimed_at = case when p_problem = '' then null else now() end, problem = left(p_problem, 200),
    sends = sends + case when p_problem = '' then 1 else 0 end, last_sent_at = case when p_problem = '' then now() else last_sent_at end where id = p_id
$$;

-- The owner's Google connection cannot send: told once a week, not every 15 minutes.
create or replace function public.wh_rating_trouble() returns void
language plpgsql security definer set search_path = public as $$
begin
  if wh_once('ratingmail:' || date_trunc('week', now())::date) then
    perform wh_tell(array(select id from wh_members where is_owner), 'Rating emails are waiting', 'Connect Google again on Integrations so WorkHub can send them.', '/integrations');
  end if;
end $$;

-- The page behind the link. Shows no more than the first name until it is answered; the certificate opens after the rating.
create or replace function public.wh_rating_open(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('kind', r.kind, 'about', r.about, 'child', split_part(coalesce(s.name, ''), ' ', 1), 'answered', r.answered_at is not null,
    'trainers', coalesce((select jsonb_agg(m.name order by m.name) from wh_members m where m.id = any(r.trainer_ids)), '[]'),
    'certificate', case when r.answered_at is not null and r.kind = 'End of course' then jsonb_build_object('name', s.name, 'course', r.about,
      'classes', (select count(*) from wh_sessions x where x.enrolment_id = r.enrolment_id and x.status = 'Completed'),
      'date', (select max(x.date) from wh_sessions x where x.enrolment_id = r.enrolment_id and x.status = 'Completed')) end)
  from wh_rating_links l join wh_ratings r on r.id = l.rating_id left join wh_students s on s.id = r.student_id where l.token = p_token
$$;
create or replace function public.wh_rating_answer(p_token text, p_enjoy int, p_teach int, p_ready int, p_next text, p_comment text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r wh_ratings; who uuid[]; child text; t uuid;
begin
  if p_enjoy is null or p_teach is null or p_ready is null or least(p_enjoy, p_teach, p_ready) < 1 or greatest(p_enjoy, p_teach, p_ready) > 5 then raise exception 'Choose 1 to 5 stars for each question.'; end if;
  update wh_ratings x set enjoy = p_enjoy, teach = p_teach, ready = p_ready, next = case when p_next in ('Yes', 'Maybe', 'No') then p_next else '' end,
      comment = left(btrim(coalesce(p_comment, '')), 1000), answered_at = now(), claimed_at = null, problem = ''
    from wh_rating_links l where l.token = p_token and x.id = l.rating_id and x.answered_at is null returning x.* into r;
  if r.id is not null then
    who := array(select id from wh_members where is_owner);
    foreach t in array r.trainer_ids loop who := who || wh_raters(t); end loop;
    -- Nobody hears about a rating of their own classes.
    who := array(select distinct w from unnest(who) w where not w = any(r.trainer_ids));
    child := coalesce((select name from wh_students where id = r.student_id), r.about);
    if least(p_enjoy, p_teach, p_ready) <= 2 then
      perform wh_tell(who, 'Low rating: ' || child, concat_ws('. ', 'Call them within one working day', r.about, nullif(r.comment, '')), '/performance?view=ratings&show=' || r.id);
    elsif r.next in ('Maybe', 'No') then
      perform wh_tell(who, case r.next when 'No' then 'Will not continue: ' else 'Not sure about the next course: ' end || child, concat_ws('. ', r.about, nullif(r.comment, '')), '/performance?view=ratings&show=' || r.id);
    end if;
  end if;
  return wh_rating_open(p_token);
end $$;

-- What a trainer reads about themselves: averages and comments without names or dates, once 3 have answered.
create or replace function public.wh_my_ratings() returns jsonb
language sql stable security definer set search_path = public as $$
  with mine as (select * from wh_ratings where (wh_me()).id = any(trainer_ids) and answered_at > now() - interval '180 days')
  select case when count(*) < 3 then jsonb_build_object('n', count(*)) else jsonb_build_object('n', count(*),
    'enjoy', round(avg(enjoy), 1), 'teach', round(avg(teach), 1), 'ready', round(avg(ready), 1),
    'comments', coalesce(jsonb_agg(comment order by md5(id::text)) filter (where comment <> ''), '[]')) end from mine
$$;

-- ---------- The numbers of one person from one day to another. The page turns them into points (src/data/performance.js).
create or replace function public.wh_facts(p_member uuid, p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  today date := (now() at time zone 'Asia/Dubai')::date;
  since date := greatest(p_from, (select value::date from wh_settings where key = 'points_from'));
  till date := least(p_to, today);
  f jsonb;
begin
  -- Classes, trials and school visits. Everybody in a batch at the same time is one class.
  with all_of as (
    select coalesce(batch_id::text || date || start_time, id::text) slot, status = 'Completed' done, extract(epoch from end_time - start_time) / 3600 hrs
      from wh_sessions where trainer_id = p_member and date between p_from and p_to and status <> 'Cancelled'
    union all select id::text, status = 'Done', extract(epoch from end_time - start_time) / 3600 from wh_trials where trainer_id = p_member and date between p_from and p_to and status in ('Booked', 'Done', 'No-show')
    union all select l.id::text, true, coalesce(extract(epoch from l.end_time - l.start_time) / 3600, 0) from wh_school_logs l where l.trainer_id = p_member and l.date between p_from and p_to and l.kind = 'session' and l.held),
  slots as (select slot, bool_or(done) done, max(hrs) hrs from all_of group by slot)
  select jsonb_build_object('classes', count(*) filter (where done), 'booked', count(*), 'hours', round(coalesce(sum(hrs) filter (where done), 0)::numeric, 1)) into f from slots;

  -- Reports: on time is the same day, late is after it, missing is not there at all once the day is over.
  with asked as (
    select '/sessions?open=' || id link, date, start_time start_at, end_time end_at, (reported_at at time zone 'Asia/Dubai')::date came, id from wh_sessions
      where trainer_id = p_member and date between since and till and status <> 'Cancelled'
    union all select '/sessions?open=' || id, date, start_time, end_time, case when status = 'No-show' then date when status = 'Done' then coalesce((report_at at time zone 'Asia/Dubai')::date, date) end, id from wh_trials
      where trainer_id = p_member and date between since and till and status in ('Booked', 'Done', 'No-show')
    union all select '/schools/' || g.id || '?add=' || d::date, d::date, coalesce(g.start_time, '09:00'), coalesce(g.end_time, '18:00'), (select min((l.created_at at time zone 'Asia/Dubai')::date) from wh_school_logs l where l.group_id = g.id and l.kind = 'session' and l.date = d::date), g.id
      from wh_school_groups g, generate_series(since, till, interval '1 day') d
      where g.kind = 'activity' and g.status = 'Active' and p_member = any(g.trainer_ids) and (extract(isodow from d)::int - 1) = any(g.days)
        and d::date >= greatest(g.start_date, (g.created_at at time zone 'Asia/Dubai')::date) and d::date <= coalesce(g.end_date, d::date)
    -- The weekly or monthly report of a school program, due on the last day of the week or month.
    union all select '/schools/' || g.id || '?add=' || w.from_day, w.last_day, '09:00', '18:00', (select min((l.created_at at time zone 'Asia/Dubai')::date) from wh_school_logs l where l.group_id = g.id and l.kind = g.report_every and l.date = w.from_day), g.id
      from wh_school_groups g, lateral (select d::date from_day, (d + ('1 ' || g.report_every)::interval)::date - 1 last_day from generate_series(date_trunc(g.report_every, since::timestamp), till::timestamp, ('1 ' || g.report_every)::interval) d) w
      where g.kind = 'program' and g.status = 'Active' and p_member = any(g.trainer_ids) and w.last_day between since and till
        and w.last_day >= greatest(g.start_date, (g.created_at at time zone 'Asia/Dubai')::date) and w.from_day <= coalesce(g.end_date, w.from_day)),
  -- Nobody owes a report for a day they were on leave.
  told as (select *, case when came is null then 'missing' when came <= date then 'ok' else 'late' end how from asked where came is not null or (date < today and not wh_on_leave(p_member, date, start_at, end_at)))
  select f || jsonb_build_object('reports', jsonb_build_object('due', count(*), 'late', count(*) filter (where how = 'late'), 'missing', count(*) filter (where how = 'missing'),
    'open', coalesce(jsonb_agg(jsonb_build_object('id', id, 'date', date, 'to', link) order by date) filter (where how = 'missing'), '[]'))) into f from told;

  -- The daily report on working days, leave left out.
  select f || jsonb_build_object('daily', jsonb_build_object('due', count(*), 'sent', count(r.id))) into f
    from generate_series(since, least(p_to, today - 1), interval '1 day') d left join wh_daily_reports r on r.member_id = p_member and r.date = d::date and r.submitted_at is not null
    where extract(isodow from d) < 6 and not exists (select 1 from wh_leave v where v.member_id = p_member and d::date between v.start_date and v.end_date);
  -- Availability, one week at a time.
  select f || jsonb_build_object('weeks', jsonb_build_object('due', count(*), 'filled', count(*) filter (where exists (select 1 from wh_availability a where a.member_id = p_member and a.week_start = w::date)))) into f
    from generate_series(date_trunc('week', since::timestamp), till::timestamp, interval '7 days') w where w::date >= since
      and not exists (select 1 from wh_leave v where v.member_id = p_member and v.start_date <= w::date and v.end_date >= w::date + 4);

  -- To-dos of their own, to-dos given to them, and project tasks. Open ones count once their date has passed. Never which ones, only how many.
  with lines as (
    select l.x, coalesce(l.x->>'level', '0') lvl, lead(coalesce(l.x->>'level', '0')) over (partition by t.id order by l.i) below
      from wh_todo_lists t, jsonb_array_elements(t.lines) with ordinality l(x, i) where t.member_id = p_member),
  jobs as (
    select left(coalesce(x->>'doneAt', ''), 10) done, coalesce(x->>'due', '') due from lines where coalesce(btrim(x->>'text'), '') <> '' and (below is null or below <= lvl)
    union all select coalesce((done_at at time zone 'Asia/Dubai')::date::text, ''), coalesce(due::text, '') from wh_asks where member_id = p_member
    union all select case when status = 'Done' then coalesce(due::text, '') else '' end, coalesce(due::text, '') from wh_tasks where assignee_id = p_member and type <> 'Epic' and due is not null)
  select f || jsonb_build_object('todos', jsonb_build_object('done', count(*) filter (where done between p_from::text and p_to::text),
    'open', count(*) filter (where done = '' and due between p_from::text and least(p_to, today - 1)::text))) into f from jobs;

  select f || jsonb_build_object('competitions', count(*)) into f from wh_competitions c
    where (c.coach_id = p_member or exists (select 1 from wh_competition_teams t where t.competition_id = c.id and t.coach_id = p_member))
      and coalesce(c.end_date, c.event_date, c.register_by, p_to) >= p_from;

  -- Trials of three months: a parent has 30 days to decide.
  select f || jsonb_build_object('trials', jsonb_build_object('taught', count(*), 'joined', count(t.student_id),
      'decided', count(*) filter (where t.student_id is not null or t.date < today - 30 or l.status = 'Lost'))) into f
    from wh_trials t left join wh_leads l on l.id = t.lead_id where t.trainer_id = p_member and t.status = 'Done' and t.date between p_to - 90 and p_to;
  -- Students who finished a course in the last four months, and took another one.
  with ended as (
    select e.*, (select max(date) from wh_sessions s where s.enrolment_id = e.id and s.status = 'Completed') last_day from wh_enrolments e where e.trainer_id = p_member and e.status = 'Completed'),
  went as (select last_day, exists (select 1 from wh_enrolments x where x.student_id = ended.student_id and x.id <> ended.id and x.created_at > ended.created_at and x.status <> 'Cancelled') again from ended where last_day between p_to - 120 and p_to)
  select f || jsonb_build_object('courses', jsonb_build_object('ended', count(*) filter (where again or last_day < today - 30), 'again', count(*) filter (where again))) into f from went;
  select f || jsonb_build_object('attendance', jsonb_build_object('came', count(*) filter (where status = 'Completed'), 'of', count(*))) into f
    from wh_sessions where trainer_id = p_member and date between p_from and till and status in ('Completed', 'Missed');

  select f || jsonb_build_object('checks', jsonb_build_object('n', count(*), 'avg', round(avg(work), 2))) into f from wh_checks where member_id = p_member and week_start between p_from - 6 and p_to;
  select f || jsonb_build_object('parents', jsonb_build_object('n', count(*), 'avg', case when count(*) >= 3 then round(avg((enjoy + teach + ready) / 3.0), 2) end)) into f
    from wh_ratings where p_member = any(trainer_ids) and (answered_at at time zone 'Asia/Dubai')::date between p_to - 90 and p_to;
  return f || jsonb_build_object('since', since);
end $$;

-- Trainers who teach something. Somebody marked as a trainer without students is left out.
create or replace function public.wh_teaches(p_member uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from wh_members m where m.id = p_member and not m.is_owner and (m.access = 'trainer' or m.is_trainer)) and (
    exists (select 1 from wh_enrolments where trainer_id = p_member and status = 'Active') or exists (select 1 from wh_sessions where trainer_id = p_member and status <> 'Cancelled')
    or exists (select 1 from wh_trials where trainer_id = p_member and status <> 'Cancelled') or exists (select 1 from wh_school_groups where p_member = any(trainer_ids)))
$$;
create or replace function public.wh_performance(p_month date) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('memberId', m.id, 'month', wh_facts(m.id, a.day, (a.day + interval '1 month - 1 day')::date),
      'week', wh_facts(m.id, a.week, a.week + 6), 'lastWeek', wh_facts(m.id, a.week - 7, a.week - 1)) order by m.name), '[]')
  from wh_members m, (select date_trunc('month', p_month)::date as day, date_trunc('week', now() at time zone 'Asia/Dubai')::date as week) a
  where (m.id = (wh_me()).id and (m.access = 'trainer' or m.is_trainer)) or (wh_can_rate(m.id) and wh_teaches(m.id))
$$;

-- ---------- Reminders. Every 15 minutes; each alert goes out once.
create or replace function public.wh_taught_in(p_member uuid, p_week date) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from wh_sessions where trainer_id = p_member and status <> 'Cancelled' and date between p_week and least(p_week + 6, (now() at time zone 'Asia/Dubai')::date))
    or exists (select 1 from wh_trials where trainer_id = p_member and status in ('Booked', 'Done') and date between p_week and least(p_week + 6, (now() at time zone 'Asia/Dubai')::date))
    or exists (select 1 from wh_school_logs where trainer_id = p_member and held and date between p_week and p_week + 6)
$$;
create or replace function public.wh_auto_performance() returns integer
language plpgsql security definer set search_path = public as $$
declare
  local_now timestamp := now() at time zone 'Asia/Dubai'; today date := local_now::date; dow int := extract(isodow from local_now); week date := date_trunc('week', local_now)::date;
  since date := (select value::date from wh_settings where key = 'points_from'); x record; m record; f jsonb; n int := 0; lost text; gone int := 0; who text := '';
begin
  -- The manager's weekly check: from Thursday afternoon, then every working day until it is done. The owner hears on Monday what is still open.
  if dow <= 5 and local_now::time >= (case when dow = 4 then time '14:00' else time '10:00' end) then
    if dow < 4 then week := week - 7; end if;
    if week + 6 >= since then
      for x in select r.id rater, count(*) left_n, string_agg(t.name, ', ' order by t.name) names from wh_members t, unnest(wh_raters(t.id)) r(id)
          where wh_teaches(t.id) and wh_taught_in(t.id, week) and not exists (select 1 from wh_checks c where c.member_id = t.id and c.week_start = week) group by r.id loop
        if wh_once('check:' || x.rater || ':' || today) then
          perform wh_tell(array[x.rater], 'Weekly check: ' || x.left_n || case when x.left_n = 1 then ' trainer left' else ' trainers left' end, x.names, '/performance?view=check&week=' || week);
          n := n + 1;
        end if;
        if dow = 1 and not (select is_owner from wh_members where id = x.rater) and wh_once('checklate:' || x.rater || ':' || week) then
          perform wh_tell(array(select id from wh_members where is_owner), 'Weekly check not finished by ' || (select name from wh_members where id = x.rater), 'Still open: ' || x.names, '/performance?view=check&week=' || week);
          n := n + 1;
        end if;
      end loop;
    end if;
  end if;
  -- Monday morning: each trainer hears how last week went, and the owner gets one line about everybody.
  if dow = 1 and local_now::time >= '08:00' and today - 1 >= since and wh_once('weekly:' || today) then
    for m in select * from wh_members where wh_teaches(id) loop
      f := wh_facts(m.id, today - 7, today - 1);
      lost := concat_ws(', ', case when (f->'reports'->>'missing')::int > 0 then (f->'reports'->>'missing') || ' class reports missing' end,
        case when (f->'reports'->>'late')::int > 0 then (f->'reports'->>'late') || ' late' end,
        case when (f->'weeks'->>'filled')::int < (f->'weeks'->>'due')::int then 'availability not filled in' end);
      if lost <> '' then
        perform wh_tell(array[m.id], 'You lost points last week', lost || case when (f->'reports'->>'missing')::int > 0 then '. Send what is missing to get half of it back.' else '.' end, '/performance');
      elsif (f->'reports'->>'due')::int > 0 then
        perform wh_tell(array[m.id], 'Last week: every report on time', 'No points lost.', '/performance');
      end if;
      if (f->'reports'->>'missing')::int > 0 then gone := gone + (f->'reports'->>'missing')::int; who := concat_ws(', ', nullif(who, ''), m.name || ' ' || (f->'reports'->>'missing')); end if;
      n := n + 1;
    end loop;
    perform wh_tell(array(select id from wh_members where is_owner), case when gone = 0 then 'Trainers last week: every report is in' else 'Trainers last week: ' || gone || case when gone = 1 then ' report missing' else ' reports missing' end end, who, '/performance');
  end if;
  return n;
end $$;

-- Asks for the ratings after a competition, tidies up, and wakes the sender when something is due.
create or replace function public.wh_ratings_tick() returns integer
language plpgsql security definer set search_path = public as $$
declare today date := (now() at time zone 'Asia/Dubai')::date; c record; r wh_ratings; t record; u text; s text; n int := 0;
begin
  for c in select k.id cid, k.name, e.student_id, coalesce(tm.coach_id, k.coach_id) coach from wh_competitions k join wh_competition_entries e on e.competition_id = k.id and e.status = 'Registered'
      left join wh_competition_teams tm on tm.id = e.team_id where coalesce(k.end_date, k.event_date) between today - 7 and today - 1
      and k.id::text || e.student_id not in (select split_part(key, ':', 2) || split_part(key, ':', 3) from wh_ratings where kind = 'Competition') loop
    if wh_rating_ask('comp:' || c.cid || ':' || c.student_id, 'Competition', c.name, array[c.coach], c.student_id, null, now()) then n := n + 1; end if;
  end loop;
  -- A class that was marked completed by mistake: not sent yet, so not asked.
  delete from wh_ratings x where x.sends = 0 and x.answered_at is null and x.enrolment_id is not null
    and (select count(*) from wh_sessions where enrolment_id = x.enrolment_id and status = 'Completed')
      < (select case when x.kind = 'Class 6' then 6 when e.status = 'Completed' then 1 else greatest(1, e.sessions_planned) end from wh_enrolments e where e.id = x.enrolment_id);
  -- Why a link could not go out, and one alert to the people who can fill in the address.
  for r in select * from wh_ratings where answered_at is null and sends = 0 and due_at <= now() and due_at > now() - interval '14 days' loop
    select * into t from wh_rating_to(r);
    if t.problem is distinct from r.problem and (t.problem <> '' or r.problem in ('No email of the parent', 'No email of the contact', 'Messages to this parent are switched off')) then update wh_ratings set problem = t.problem where id = r.id; end if;
    if t.problem like 'No email%' and wh_once('mail:' || r.id) then
      perform wh_tell(wh_in_charge(case when r.student_id is null then 'schools' else 'classes' end), 'Add an email: ' || coalesce((select name from wh_students where id = r.student_id), r.about), 'The rating link for ' || r.about || ' could not be sent.',
        case split_part(r.key, ':', 1) when 'school' then '/schools/' || split_part(r.key, ':', 2) when 'workshop' then '/workshops?open=' || split_part(r.key, ':', 2) when 'project' then '/projects/' || split_part(r.key, ':', 2) else '/students/' || r.student_id end);
    end if;
  end loop;
  if (now() at time zone 'Asia/Dubai')::time between '09:00' and '20:00' and exists (select 1 from wh_ratings x where x.answered_at is null and x.sends < 3 and x.due_at <= now() and x.problem not like 'No email%' and x.problem not like 'Messages to%') then
    select value into u from wh_settings where key = 'rating_url'; select value into s from wh_settings where key = 'cron_secret';
    if u is not null and s is not null then
      perform net.http_post(url := u, body := '{"job":"send"}'::jsonb, headers := jsonb_build_object('Content-Type', 'application/json', 'x-wh-cron', s), timeout_milliseconds := 20000);
    end if;
  end if;
  return n;
end $$;
insert into public.wh_settings (key, value) values ('rating_url', 'https://aeymjfdezcaqthyruxuw.supabase.co/functions/v1/wh-rating') on conflict (key) do nothing;

revoke execute on function public.wh_rating_ask(text, text, text, uuid[], uuid, uuid, timestamptz), public.wh_sessions_rating(), public.wh_enrolments_rating(), public.wh_program_rating(),
  public.wh_rating_to(public.wh_ratings), public.wh_ratings_due(int), public.wh_rating_sent(uuid, text), public.wh_rating_trouble(), public.wh_rating_open(text), public.wh_rating_answer(text, int, int, int, text, text),
  public.wh_my_ratings(), public.wh_facts(uuid, date, date), public.wh_teaches(uuid), public.wh_performance(date), public.wh_taught_in(uuid, date), public.wh_auto_performance(), public.wh_ratings_tick() from public, anon, authenticated;
grant execute on function public.wh_my_ratings(), public.wh_performance(date) to authenticated;
grant execute on function public.wh_ratings_due(int), public.wh_rating_sent(uuid, text), public.wh_rating_trouble(), public.wh_rating_open(text), public.wh_rating_answer(text, int, int, int, text, text) to service_role;

do $$
declare t text;
begin
  foreach t in array array['wh_checks', 'wh_ratings'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = t) then execute format('alter publication supabase_realtime add table public.%I', t); end if;
  end loop;
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('wh-performance', '*/15 * * * *', 'select public.wh_auto_performance(), public.wh_ratings_tick()');
  end if;
end $$;

-- =====================================================================
-- v41: Competition training with attendance, and batches with several trainers.
--   A batch is for a course or for a competition. It has one main trainer and, if needed, other trainers.
--   A class of a course batch still has one row for each student; co_trainer_ids are the others who teach it.
--   A competition training is one row for the whole group (wh_practices), with who came in it.
-- =====================================================================
alter table public.wh_batches alter column course_id drop not null;
alter table public.wh_batches add column if not exists competition_id uuid references public.wh_competitions(id) on delete cascade;
alter table public.wh_batches add column if not exists co_trainer_ids uuid[] not null default '{}';
alter table public.wh_batches drop constraint if exists wh_batches_for_one;
alter table public.wh_batches add constraint wh_batches_for_one check (num_nonnulls(course_id, competition_id) = 1);
alter table public.wh_sessions add column if not exists co_trainer_ids uuid[] not null default '{}';
alter table public.wh_competition_entries add column if not exists batch_id uuid references public.wh_batches(id) on delete set null;
create index if not exists wh_competition_entries_batch on public.wh_competition_entries(batch_id) where batch_id is not null;

create table if not exists public.wh_practices (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.wh_competitions(id) on delete cascade,
  -- Who trains: a batch, a team, or everybody in the competition.
  batch_id uuid references public.wh_batches(id),
  team_id uuid references public.wh_competition_teams(id) on delete set null,
  date date not null,
  start_time time not null,
  end_time time not null,
  trainer_ids uuid[] not null check (cardinality(trainer_ids) between 1 and 12),
  location text not null default '' check (length(location) <= 500),
  status text not null default 'Scheduled' check (status in ('Scheduled', 'Done', 'Cancelled')),
  attendance jsonb not null default '{}' check (jsonb_typeof(attendance) = 'object'),   -- student id: Present, Late or Absent
  note text not null default '' check (length(note) <= 2000),
  marked_by uuid references public.wh_members(id) on delete set null,
  created_by uuid references public.wh_members(id) on delete set null,
  created_at timestamptz not null default now(),
  check (end_time > start_time),
  check (batch_id is null or team_id is null)
);
create index if not exists wh_practices_comp on public.wh_practices(competition_id, date);
create index if not exists wh_practices_batch on public.wh_practices(batch_id) where batch_id is not null;
create index if not exists wh_practices_date on public.wh_practices(date);
-- ---------- A trainer is busy with a class they help in, and with a competition training.
create or replace function public.wh_trainer_taken(p_trainer uuid, p_date date, p_start time, p_end time, p_not uuid, p_batch uuid default null) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('wh_book:' || p_trainer || ':' || p_date, 0));
  return exists (select 1 from wh_sessions s where (s.trainer_id = p_trainer or p_trainer = any(s.co_trainer_ids)) and s.date = p_date and s.id <> p_not
                   and (p_batch is null or s.batch_id is distinct from p_batch)
                   and s.status in ('Scheduled','Completed') and s.start_time < p_end and p_start < s.end_time)
      or exists (select 1 from wh_trials t where t.trainer_id = p_trainer and t.date = p_date and t.id <> p_not
                   and t.status in ('Booked','Done') and t.start_time < p_end and p_start < t.end_time)
      or exists (select 1 from wh_practices x where p_trainer = any(x.trainer_ids) and x.date = p_date and x.id <> p_not
                   and (p_batch is null or x.batch_id is distinct from p_batch)
                   and x.status in ('Scheduled','Done') and x.start_time < p_end and p_start < x.end_time);
end $$;

-- Of these trainers, the ones who can take this time: not the main trainer, not on leave, not booked elsewhere.
create or replace function public.wh_free_of(p_who uuid[], p_main uuid, p_date date, p_start time, p_end time, p_batch uuid) returns uuid[]
language plpgsql security definer set search_path = public as $$
declare t uuid; free uuid[] := '{}';
begin
  foreach t in array coalesce(p_who, '{}') loop
    if t is null or t = p_main or t = any(free) or wh_on_leave(t, p_date, p_start, p_end) or wh_trainer_taken(t, p_date, p_start, p_end, p_batch, p_batch) then continue; end if;
    free := free || t;
  end loop;
  return free;
end $$;

create or replace function public.wh_in_batch(p_batch uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from wh_batches b where b.id = p_batch and (b.trainer_id = (wh_me()).id or (wh_me()).id = any(b.co_trainer_ids)))
$$;

create or replace function public.wh_batches_before() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and (new.course_id, new.competition_id) is distinct from (old.course_id, old.competition_id) then raise exception 'Make a new batch for another course or competition.'; end if;
  new.co_trainer_ids := array(select x from unnest(new.co_trainer_ids) with ordinality u(x, i) where x is not null and x is distinct from new.trainer_id and exists (select 1 from wh_members where id = x) group by x order by min(i));
  if new.competition_id is not null and new.trainer_id is null and tg_op = 'INSERT' then raise exception 'Choose the trainer of this batch.'; end if;
  return new;
end $$;
drop trigger if exists wh_batches_before on public.wh_batches;
create trigger wh_batches_before before insert or update on public.wh_batches for each row execute function public.wh_batches_before();

-- ---------- Competition training.
create or replace function public.wh_practices_before() returns trigger
language plpgsql security definer set search_path = public as $$
declare me uuid := (wh_me()).id; t uuid; b wh_batches; k text; v text;
begin
  if tg_op = 'INSERT' then new.created_by := me; new.marked_by := null;
  else
    new.competition_id := old.competition_id; new.created_by := old.created_by; new.created_at := old.created_at; new.marked_by := old.marked_by;
    -- A trainer marks who came. When, where and with whom is changed by whoever runs the competitions, or by the trainer who added it.
    if auth.uid() is not null and not wh_manages('competitions') then
      new.trainer_ids := old.trainer_ids; new.batch_id := old.batch_id; new.team_id := old.team_id;
      if old.created_by is distinct from me then
        new.date := old.date; new.start_time := old.start_time; new.end_time := old.end_time; new.location := old.location;
        if new.status = 'Cancelled' then new.status := old.status; end if;
      end if;
    end if;
  end if;
  if new.batch_id is not null then
    select * into b from wh_batches where id = new.batch_id;
    if b.competition_id is distinct from new.competition_id then raise exception 'That batch is not for this competition.'; end if;
  end if;
  if new.team_id is not null and not exists (select 1 from wh_competition_teams where id = new.team_id and competition_id = new.competition_id) then raise exception 'That team is not in this competition.'; end if;
  if tg_op = 'INSERT' or new.trainer_ids is distinct from old.trainer_ids then
    new.trainer_ids := array(select x from unnest(new.trainer_ids) with ordinality u(x, i) where exists (select 1 from wh_members where id = x) group by x order by min(i));
    if cardinality(new.trainer_ids) = 0 then raise exception 'Choose at least one trainer.'; end if;
  end if;
  if new.attendance is distinct from (case when tg_op = 'UPDATE' then old.attendance else '{}'::jsonb end) then
    for k, v in select * from jsonb_each_text(new.attendance) loop
      if tg_op = 'UPDATE' and old.attendance ->> k is not distinct from v then continue; end if;
      if v not in ('Present', 'Late', 'Absent') or not exists (select 1 from wh_competition_entries where competition_id = new.competition_id and student_id::text = k) then
        raise exception 'Mark Present, Late or Absent for students of this competition.';
      end if;
    end loop;
    new.marked_by := me;
  end if;
  if new.status = 'Done' then
    if new.attendance = '{}' then raise exception 'Mark who came first.'; end if;
    if new.date > (now() at time zone 'Asia/Dubai')::date then raise exception 'This training is still to come.'; end if;
  end if;
  if new.status = 'Scheduled' and (tg_op = 'INSERT' or (new.date, new.start_time, new.end_time, new.trainer_ids, new.status) is distinct from (old.date, old.start_time, old.end_time, old.trainer_ids, old.status)) then
    foreach t in array new.trainer_ids loop
      if wh_on_leave(t, new.date, new.start_time, new.end_time) and not (tg_op = 'UPDATE' and old.date = new.date and t = any(old.trainer_ids)) then
        raise exception '% is on leave on %. Choose another trainer or day.', (select name from wh_members where id = t), to_char(new.date, 'FMDD Mon'); end if;
      if wh_trainer_taken(t, new.date, new.start_time, new.end_time, new.id) then
        raise exception '% already has something at that time on %.', (select name from wh_members where id = t), to_char(new.date, 'FMDD Mon'); end if;
    end loop;
  end if;
  return new;
end $$;
drop trigger if exists wh_practices_before on public.wh_practices;
create trigger wh_practices_before before insert or update on public.wh_practices for each row execute function public.wh_practices_before();

-- Each trainer hears once about everything booked or changed together.
create or replace function public.wh_practices_told() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record; today date := (now() at time zone 'Asia/Dubai')::date; t uuid;
begin
  if tg_op = 'INSERT' then
    for r in select x.who, c.name, count(*) n, min(a.date + a.start_time) first_at, (array_agg(a.id order by a.date, a.start_time))[1] id
        from added a join wh_competitions c on c.id = a.competition_id, unnest(a.trainer_ids) x(who) where a.status = 'Scheduled' and a.date >= today group by 1, 2 loop
      perform wh_tell(array[r.who], case when r.n = 1 then 'Competition training for you: ' else r.n || ' competition trainings for you: ' end || r.name,
        case when r.n = 1 then '' else 'First ' end || to_char(r.first_at, 'Dy DD Mon') || ' at ' || to_char(r.first_at, 'HH24:MI'), '/sessions?practice=' || r.id);
    end loop;
  else
    for r in select x.who, c.name, count(*) n, bool_or(a.status = 'Cancelled') off, bool_or(x.who <> all(g.trainer_ids)) fresh, bool_or(x.who <> all(a.trainer_ids)) gone,
          min(a.date + a.start_time) at, (array_agg(a.id order by a.date, a.start_time))[1] id
        from added a join old_rows g on g.id = a.id join wh_competitions c on c.id = a.competition_id, lateral (select distinct w from unnest(a.trainer_ids || g.trainer_ids) w) x(who)
        where g.status = 'Scheduled' and a.status in ('Scheduled', 'Cancelled') and greatest(a.date, g.date) >= today
          and ((a.status, a.date, a.start_time, a.end_time, a.location) is distinct from (g.status, g.date, g.start_time, g.end_time, g.location) or (x.who = any(a.trainer_ids)) is distinct from (x.who = any(g.trainer_ids)))
        group by 1, 2 loop
      perform wh_tell(array[r.who], case when r.off then 'Competition training cancelled: ' when r.gone then 'You are not in this training any more: ' when r.fresh then 'Competition training for you: ' else 'Competition training changed: ' end || r.name,
        case when r.n > 1 then r.n || ' trainings, first ' else '' end || to_char(r.at, 'Dy DD Mon') || ' at ' || to_char(r.at, 'HH24:MI'), case when r.off or r.gone then '/sessions' else '/sessions?practice=' || r.id end);
    end loop;
    for r in select a.* from added a join old_rows g on g.id = a.id where a.status = 'Done' and g.status <> 'Done' loop
      foreach t in array r.trainer_ids loop perform wh_day_check(t, r.date); end loop;
    end loop;
  end if;
  return null;
end $$;
drop trigger if exists wh_practices_added on public.wh_practices;
create trigger wh_practices_added after insert on public.wh_practices referencing new table as added for each statement execute function public.wh_practices_told();
drop trigger if exists wh_practices_changed on public.wh_practices;
create trigger wh_practices_changed after update on public.wh_practices referencing old table as old_rows new table as added for each statement execute function public.wh_practices_told();

-- A competition batch gets another time, place or trainer: the trainings already booked follow, like the classes of a course batch.
create or replace function public.wh_batches_practices() returns trigger
language plpgsql security definer set search_path = public as $$
declare now_at timestamp := now() at time zone 'Asia/Dubai';
begin
  if new.status = 'Finished' and exists (select 1 from wh_practices where batch_id = new.id and status = 'Scheduled' and date + start_time > now_at) then
    raise exception 'This batch still has trainings booked. Cancel them first.'; end if;
  if (new.start_time, new.end_time, new.trainer_id, new.co_trainer_ids, new.location) is distinct from (old.start_time, old.end_time, old.trainer_id, old.co_trainer_ids, old.location) and new.trainer_id is not null then
    update wh_practices set start_time = new.start_time, end_time = new.end_time, location = new.location,
        trainer_ids = new.trainer_id || wh_free_of(new.co_trainer_ids, new.trainer_id, date, new.start_time, new.end_time, new.id)
      where batch_id = new.id and status = 'Scheduled' and date + start_time > now_at and start_time = old.start_time;
  end if;
  return null;
end $$;
drop trigger if exists wh_batches_practices on public.wh_batches;
create trigger wh_batches_practices after update on public.wh_batches for each row when (new.competition_id is not null) execute function public.wh_batches_practices();

-- Put students in a competition batch. Who is not in the competition yet is added to it, still to register.
create or replace function public.wh_batch_enter(p_batch uuid, p_students uuid[]) returns int
language plpgsql security definer set search_path = public as $$
declare b wh_batches; other record; n int; names text;
begin
  if not coalesce(wh_manages('competitions'), false) then raise exception 'Only people who work in Competitions can change this batch.'; end if;
  select * into b from wh_batches where id = p_batch for update;
  if b.competition_id is null then raise exception 'This batch was not found.'; end if;
  if b.status <> 'Active' then raise exception 'This batch is finished. Make it active first.'; end if;
  select s.name child, x.name batch into other from wh_competition_entries e join wh_batches x on x.id = e.batch_id and x.status = 'Active' join wh_students s on s.id = e.student_id
    where e.competition_id = b.competition_id and e.student_id = any(p_students) and e.batch_id <> p_batch limit 1;
  if found then raise exception '% is already in the batch %. Remove them there first.', other.child, other.batch; end if;
  insert into wh_competition_entries (competition_id, student_id, batch_id) select b.competition_id, x, p_batch from (select distinct unnest(p_students) x) q
    on conflict (competition_id, student_id) do update set batch_id = p_batch, status = case when wh_competition_entries.status = 'Withdrawn' then 'To register' else wh_competition_entries.status end;
  get diagnostics n = row_count;
  select string_agg(name, ', ' order by name) into names from wh_students where id = any(p_students);
  perform wh_tell(b.trainer_id || b.co_trainer_ids, case when n = 1 then 'New student in ' else 'New students in ' end || b.name, left(names, 200), '/sessions?batch=' || b.id);
  return n;
end $$;
create or replace function public.wh_competition_entries_before() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and (new.competition_id, new.student_id) is distinct from (old.competition_id, old.student_id) then
    raise exception 'Remove the student and add them to the other competition instead.';
  end if;
  if new.team_id is not null and not exists (select 1 from wh_competition_teams where id = new.team_id and competition_id = new.competition_id) then
    raise exception 'That team is not in this competition.';
  end if;
  if tg_op = 'UPDATE' and new.batch_id is distinct from old.batch_id and auth.uid() is not null and not wh_manages('competitions') then new.batch_id := old.batch_id; end if;
  if new.batch_id is not null and not exists (select 1 from wh_batches where id = new.batch_id and competition_id = new.competition_id) then
    raise exception 'That batch is not for this competition.';
  end if;
  return new;
end $$;
-- ---------- Classes of a course batch: the other trainers come along.
create or replace function public.wh_sessions_before() returns trigger
language plpgsql security definer set search_path = public as $$
declare e wh_enrolments;
begin
  if tg_op = 'UPDATE' and not wh_manages('classes') then
    new.enrolment_id := old.enrolment_id; new.student_id := old.student_id; new.trainer_id := old.trainer_id;
    new.date := old.date; new.start_time := old.start_time; new.end_time := old.end_time; new.batch_id := old.batch_id;
    new.co_trainer_ids := old.co_trainer_ids;
  end if;
  -- One student moved on their own is no longer in the class of the batch.
  if tg_op = 'UPDATE' and old.batch_id is not null and new.batch_id = old.batch_id and coalesce(current_setting('wh.batch', true), 'off') <> 'on'
     and (new.date, new.start_time, new.trainer_id) is distinct from (old.date, old.start_time, old.trainer_id) then new.batch_id := null; new.co_trainer_ids := '{}'; end if;
  select * into e from wh_enrolments where id = new.enrolment_id;
  new.student_id := e.student_id;
  if new.trainer_id is null then new.trainer_id := e.trainer_id; end if;
  new.co_trainer_ids := array_remove(new.co_trainer_ids, new.trainer_id);
  if new.feedback is distinct from coalesce(case when tg_op = 'UPDATE' then old.feedback end, '') and new.feedback <> '' then new.feedback_at := now(); end if;
  if new.status in ('Scheduled','Completed') and new.trainer_id is not null
     and wh_trainer_taken(new.trainer_id, new.date, new.start_time, new.end_time, new.id, new.batch_id) then
    raise exception 'This trainer already has a session or a trial at that time.';
  end if;
  return new;
end $$;
create or replace function public.wh_batch_add(p_batch uuid, p_students uuid[], p_plan jsonb default '{}', p_tell boolean default true) returns int
language plpgsql security definer set search_path = public as $$
declare b wh_batches; child uuid; e wh_enrolments; other text; booked int := 0; n int; room int; c record; names text;
begin
  if not coalesce(wh_manages('classes'), false) then raise exception 'Only people who work in Classes can change a batch.'; end if;
  select * into b from wh_batches where id = p_batch for update;
  if b.id is null then raise exception 'This batch was not found.'; end if;
  if b.status <> 'Active' then raise exception 'This batch is finished. Make it active first.'; end if;
  if b.course_id is null then raise exception 'This batch is for a competition.'; end if;
  if b.trainer_id is null then raise exception 'Choose a trainer for this batch first.'; end if;
  perform set_config('wh.length', 'on', true); perform set_config('wh.auto', 'on', true); perform set_config('wh.batch', 'on', true);
  foreach child in array p_students loop
    e := null;
    select * into e from wh_enrolments where student_id = child and course_id = b.course_id and status in ('Active', 'Paused') order by (batch_id = p_batch) desc nulls last, (status = 'Active') desc, created_at desc limit 1 for update;
    if e.batch_id = p_batch then continue; end if;
    select x.name into other from wh_batches x where x.id = e.batch_id and x.status = 'Active';
    if found then raise exception '% is already in the batch %. Remove them there first.', (select name from wh_students where id = child), other; end if;
    if e.id is null then
      insert into wh_enrolments (student_id, course_id, trainer_id, sessions_planned, class_minutes, course_hours, start_date, status, batch_id)
        values (child, b.course_id, b.trainer_id, coalesce((p_plan->>'planned')::int, (select nullif(sessions_planned, 0) from wh_courses where id = b.course_id), 12),
          (p_plan->>'minutes')::int, (p_plan->>'hours')::numeric, (now() at time zone 'Asia/Dubai')::date, 'Active', p_batch);
    else
      update wh_enrolments set batch_id = p_batch, trainer_id = b.trainer_id, status = 'Active' where id = e.id;
      update wh_sessions set batch_id = p_batch where enrolment_id = e.id and batch_id is null and status = 'Scheduled' and date + start_time > now() at time zone 'Asia/Dubai'
        and trainer_id = b.trainer_id and start_time = b.start_time and (extract(isodow from date)::int - 1) = any(b.days);
    end if;
  end loop;
  -- Everybody in the batch gets the same classes. This also fills the gap when a student with booked classes joined last.
  for e in select * from wh_enrolments where batch_id = p_batch and status = 'Active' order by created_at, id loop
    room := e.sessions_planned - (select count(*) from wh_sessions where enrolment_id = e.id and status in ('Scheduled', 'Completed'));
    for c in select date, start_time, max(end_time) end_time, (array_agg(trainer_id))[1] trainer_id, (array_agg(location))[1] location, max(co_trainer_ids) co from wh_batch_ahead(p_batch) group by 1, 2 order by 1, 2 loop
      exit when room <= 0;
      if exists (select 1 from wh_sessions s where s.enrolment_id = e.id and s.date = c.date and s.status in ('Scheduled', 'Completed')) then continue; end if;
      insert into wh_sessions (enrolment_id, student_id, trainer_id, date, start_time, end_time, location, status, batch_id, booking_notify, co_trainer_ids)
        values (e.id, e.student_id, c.trainer_id, c.date, c.start_time, c.end_time, c.location, 'Scheduled', p_batch, case when p_tell then 'parent' else 'none' end, c.co);
      booked := booked + 1; room := room - 1;
    end loop;
  end loop;
  perform set_config('wh.length', 'off', true); perform set_config('wh.auto', 'off', true); perform set_config('wh.batch', 'off', true);
  select string_agg(name, ', ' order by name), count(*) into names, n from wh_students where id = any(p_students);
  perform wh_tell(b.trainer_id || b.co_trainer_ids, case when n = 1 then 'New student in ' else 'New students in ' end || b.name, left(names, 200), '/sessions?batch=' || b.id);
  return booked;
end $$;
create or replace function public.wh_batch_remove(p_batch uuid, p_enrolment uuid) returns int
language plpgsql security definer set search_path = public as $$
declare b wh_batches; child text; n int;
begin
  if not coalesce(wh_manages('classes'), false) then raise exception 'Only people who work in Classes can change a batch.'; end if;
  select * into b from wh_batches where id = p_batch;
  select s.name into child from wh_enrolments e join wh_students s on s.id = e.student_id where e.id = p_enrolment and e.batch_id = p_batch;
  if child is null then raise exception 'This student is not in the batch any more.'; end if;
  perform set_config('wh.length', 'on', true);
  update wh_sessions set status = 'Cancelled' where id in (select id from wh_batch_ahead(p_batch) where enrolment_id = p_enrolment);
  get diagnostics n = row_count;
  perform set_config('wh.length', 'off', true);
  update wh_enrolments set batch_id = null where id = p_enrolment;
  perform wh_tell(b.trainer_id || b.co_trainer_ids, child || ' left ' || b.name, case when n > 0 then n || case when n = 1 then ' class' else ' classes' end || ' cancelled for this student only' else '' end, '/sessions?batch=' || b.id);
  return n;
end $$;
create or replace function public.wh_batch_book(p_batch uuid, p_from date, p_weeks int, p_tell text default 'both') returns jsonb
language plpgsql security definer set search_path = public as $$
declare b wh_batches; d date; e wh_enrolments; busy jsonb := '[]'; away jsonb := '[]'; days_booked int := 0; n int := 0; today_n int; first_day date; full_n int; co uuid[]; without jsonb := '[]';
begin
  if not coalesce(wh_manages('classes'), false) then raise exception 'Only people who work in Classes can book classes.'; end if;
  if p_weeks not between 1 and 52 then raise exception 'Choose 1 to 52 weeks.'; end if;
  if p_from < (now() at time zone 'Asia/Dubai')::date then raise exception 'Choose today or a later day.'; end if;
  if p_tell not in ('both', 'trainer', 'parent', 'none') then raise exception 'Unknown alert choice.'; end if;
  select * into b from wh_batches where id = p_batch for update;
  if b.id is null then raise exception 'This batch was not found.'; end if;
  if b.status <> 'Active' then raise exception 'This batch is finished. Make it active first.'; end if;
  if b.trainer_id is null then raise exception 'Choose a trainer for this batch first.'; end if;
  if b.days = '{}' then raise exception 'Choose the days of this batch first.'; end if;
  select count(*) into full_n from wh_enrolments x where x.batch_id = p_batch and x.status = 'Active'
    and x.sessions_planned <= (select count(*) from wh_sessions where enrolment_id = x.id and status in ('Scheduled', 'Completed'));
  perform set_config('wh.auto', 'on', true);
  for d in select g::date from generate_series(p_from, p_from + p_weeks * 7 - 1, interval '1 day') g where (extract(isodow from g)::int - 1) = any(b.days) loop
    if wh_on_leave(b.trainer_id, d, b.start_time, b.end_time) then away := away || to_jsonb(d::text); continue; end if;
    if wh_trainer_taken(b.trainer_id, d, b.start_time, b.end_time, b.id, b.id) then busy := busy || to_jsonb(d::text); continue; end if;
    today_n := 0; co := wh_free_of(b.co_trainer_ids, b.trainer_id, d, b.start_time, b.end_time, b.id);
    for e in select * from wh_enrolments x where x.batch_id = p_batch and x.status = 'Active'
        and x.sessions_planned > (select count(*) from wh_sessions where enrolment_id = x.id and status in ('Scheduled', 'Completed'))
        and not exists (select 1 from wh_sessions where enrolment_id = x.id and date = d and status in ('Scheduled', 'Completed')) order by x.created_at, x.id loop
      insert into wh_sessions (enrolment_id, student_id, trainer_id, date, start_time, end_time, location, status, batch_id, booking_notify, co_trainer_ids)
        values (e.id, e.student_id, b.trainer_id, d, b.start_time, b.end_time, b.location, 'Scheduled', p_batch, case when p_tell in ('both', 'parent') then 'parent' else 'none' end, co);
      today_n := today_n + 1;
    end loop;
    if today_n > 0 then n := n + today_n; days_booked := days_booked + 1; first_day := coalesce(first_day, d);
      select without || coalesce(jsonb_agg(jsonb_build_object('who', x, 'date', d::text)), '[]') into without from unnest(b.co_trainer_ids) x where x <> all(co); end if;
  end loop;
  perform set_config('wh.auto', 'off', true);
  if n > 0 and p_tell in ('both', 'trainer') then
    perform wh_tell(b.trainer_id || b.co_trainer_ids, 'Classes booked for ' || b.name, days_booked || case when days_booked = 1 then ' class, ' else ' classes, first ' end || to_char(first_day, 'Dy DD Mon') || ' at ' || to_char(b.start_time, 'HH24:MI'), '/sessions?batch=' || b.id);
  end if;
  return jsonb_build_object('dates', days_booked, 'classes', n, 'busy', busy, 'leave', away, 'full', full_n, 'without', without);
end $$;
create or replace function public.wh_batch_class(p_batch uuid, p_date date, p_start time, p_new jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare b wh_batches; ids uuid[]; old_trainer uuid; old_co uuid[]; co uuid[]; who uuid; n int; was text := to_char(p_date, 'Dy DD Mon') || ' at ' || to_char(p_start, 'HH24:MI'); slot text;
begin
  if not coalesce(wh_manages('classes'), false) then raise exception 'Only people who work in Classes can change a class.'; end if;
  select * into b from wh_batches where id = p_batch;
  select array_agg(id), (array_agg(trainer_id))[1], max(co_trainer_ids) into ids, old_trainer, old_co from wh_sessions where batch_id = p_batch and date = p_date and start_time = p_start and status = 'Scheduled';
  if ids is null then raise exception 'The class changed in the meantime. Close this window and open it again.'; end if;
  perform set_config('wh.length', 'on', true); perform set_config('wh.batch', 'on', true);
  if p_new is null then update wh_sessions set status = 'Cancelled' where id = any(ids);
  else
    -- A window opened before this version sends no other trainers: the ones the class has stay.
    co := wh_free_of(case when p_new ? 'co' then array(select jsonb_array_elements_text(p_new->'co')::uuid) else old_co end, (p_new->>'trainer')::uuid, (p_new->>'date')::date, (p_new->>'start')::time, (p_new->>'end')::time, p_batch);
    update wh_sessions set co_trainer_ids = co, date = (p_new->>'date')::date, start_time = (p_new->>'start')::time, end_time = (p_new->>'end')::time, trainer_id = (p_new->>'trainer')::uuid, location = coalesce(p_new->>'location', '') where id = any(ids);
  end if;
  get diagnostics n = row_count;
  perform set_config('wh.length', 'off', true); perform set_config('wh.batch', 'off', true);
  if p_date < (now() at time zone 'Asia/Dubai')::date then return n; end if;
  if p_new is null then perform wh_tell(old_trainer || old_co, 'Class cancelled: ' || b.name, was, '/sessions?batch=' || b.id); return n; end if;
  who := (p_new->>'trainer')::uuid;
  slot := concat_ws(', ', to_char((p_new->>'date')::date, 'Dy DD Mon') || ' at ' || left(p_new->>'start', 5), nullif(p_new->>'location', ''));
  if who is distinct from old_trainer then
    perform wh_tell(array[old_trainer], 'Class moved to another trainer: ' || b.name, was, '/sessions?date=' || p_date);
    perform wh_tell(array[who], 'New class for you: ' || b.name, slot, '/sessions?batch=' || b.id);
  else perform wh_tell(array[who], 'Class changed: ' || b.name, 'Now ' || slot || ', was ' || was, '/sessions?batch=' || b.id);
  end if;
  perform wh_tell(array(select x from unnest(co) x where x <> all(old_co) and x is distinct from old_trainer), 'New class for you: ' || b.name, slot, '/sessions?batch=' || b.id);
  perform wh_tell(array(select x from unnest(co) x where x = any(old_co)), 'Class changed: ' || b.name, 'Now ' || slot || ', was ' || was, '/sessions?batch=' || b.id);
  perform wh_tell(array(select x from unnest(old_co) x where x <> all(co) and x is distinct from who), 'You are not in this class any more: ' || b.name, was, '/sessions?date=' || p_date);
  return n;
end $$;
create or replace function public.wh_batch_save(p_batch uuid, p_new jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare o wh_batches; b wh_batches; ids uuid[]; n int := 0;
begin
  if not coalesce(wh_manages('classes'), false) then raise exception 'Only people who work in Classes can change a batch.'; end if;
  select * into o from wh_batches where id = p_batch for update;
  if o.id is null then raise exception 'This batch was not found.'; end if;
  select array_agg(id) into ids from wh_batch_ahead(p_batch) where start_time = o.start_time;
  update wh_batches set name = p_new->>'name', trainer_id = (p_new->>'trainer')::uuid,
    co_trainer_ids = case when p_new ? 'co' then array(select jsonb_array_elements_text(p_new->'co')::uuid) else co_trainer_ids end, days = array(select jsonb_array_elements_text(p_new->'days')::int), start_time = (p_new->>'start')::time, end_time = (p_new->>'end')::time,
    location = coalesce(p_new->>'location', ''), status = coalesce(p_new->>'status', status), note = coalesce(p_new->>'note', '') where id = p_batch returning * into b;
  if b.status = 'Finished' and exists (select 1 from wh_batch_ahead(p_batch)) then raise exception 'This batch still has classes booked. Cancel them first.'; end if;
  if b.trainer_id is distinct from o.trainer_id then update wh_enrolments set trainer_id = b.trainer_id where batch_id = p_batch and status in ('Active', 'Paused'); end if;
  if ids is not null and (b.start_time, b.end_time, b.trainer_id, b.location, b.co_trainer_ids) is distinct from (o.start_time, o.end_time, o.trainer_id, o.location, o.co_trainer_ids) then
    perform set_config('wh.length', 'on', true); perform set_config('wh.batch', 'on', true);
    update wh_sessions set start_time = b.start_time, end_time = b.end_time, trainer_id = b.trainer_id, location = b.location,
      co_trainer_ids = wh_free_of(b.co_trainer_ids, b.trainer_id, date, b.start_time, b.end_time, b.id) where id = any(ids);
    get diagnostics n = row_count;
    perform set_config('wh.length', 'off', true); perform set_config('wh.batch', 'off', true);
    if b.trainer_id is distinct from o.trainer_id then
      perform wh_tell(array[o.trainer_id], b.name || ' has another trainer now', '', '/sessions');
      perform wh_tell(array[b.trainer_id], 'New batch for you: ' || b.name, to_char(b.start_time, 'HH24:MI') || ' to ' || to_char(b.end_time, 'HH24:MI'), '/sessions?batch=' || b.id);
    elsif (b.start_time, b.end_time, b.location) is distinct from (o.start_time, o.end_time, o.location) then perform wh_tell(b.trainer_id || array(select x from unnest(b.co_trainer_ids) x where x = any(o.co_trainer_ids)), 'Batch changed: ' || b.name, concat_ws(', ', 'Classes are now ' || to_char(b.start_time, 'HH24:MI') || ' to ' || to_char(b.end_time, 'HH24:MI'), nullif(b.location, '')), '/sessions?batch=' || b.id);
    end if;
  end if;
  perform wh_tell(array(select x from unnest(b.co_trainer_ids) x where x <> all(o.co_trainer_ids) and x is distinct from o.trainer_id), 'New batch for you: ' || b.name, to_char(b.start_time, 'HH24:MI') || ' to ' || to_char(b.end_time, 'HH24:MI'), '/sessions?batch=' || b.id);
  perform wh_tell(array(select x from unnest(o.co_trainer_ids) x where x <> all(b.co_trainer_ids) and x is distinct from b.trainer_id), b.name || ' has other trainers now', '', '/sessions');
  return n;
end $$;

-- ---------- Who sees what. The other trainers of a batch see its students, like the main trainer; a trainer of a competition training sees the students in it.
create or replace function public.wh_works_with_student(p_student uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select wh_manages('classes') or wh_manages('yearlong') or wh_manages('competitions')
    or exists (select 1 from wh_enrolments e where e.student_id = p_student and e.trainer_id = (wh_me()).id and (wh_me()).id is not null)
    or exists (select 1 from wh_enrolments e where e.student_id = p_student and e.batch_id is not null and wh_in_batch(e.batch_id))
    or exists (select 1 from wh_sessions s where s.student_id = p_student and (wh_me()).id = any(s.co_trainer_ids) and s.status <> 'Cancelled' and s.date >= current_date - 14)
    or exists (select 1 from wh_competition_entries n where n.student_id = p_student and n.status <> 'Withdrawn' and (wh_coaches_entry(n.competition_id, n.team_id) or (n.batch_id is not null and wh_in_batch(n.batch_id))
      or exists (select 1 from wh_practices p where p.competition_id = n.competition_id and (wh_me()).id = any(p.trainer_ids) and p.status <> 'Cancelled' and p.date >= current_date - 14
        and case when p.batch_id is not null then p.batch_id = n.batch_id when p.team_id is not null then p.team_id = n.team_id else true end)))
$$;
-- The competitions of the batches and trainings that are mine.
create or replace function public.wh_my_competitions() returns setof uuid
language sql stable security definer set search_path = public as $$
  select competition_id from wh_batches where competition_id is not null and (trainer_id = (wh_me()).id or (wh_me()).id = any(co_trainer_ids))
  union select competition_id from wh_practices where (wh_me()).id = any(trainer_ids) and status <> 'Cancelled'
$$;
alter policy wh_competitions_read on public.wh_competitions using ((select wh_sees('competitions')) or coach_id = (select (wh_me()).id) or id in (select wh_my_competitions()));
alter policy wh_competition_teams_read on public.wh_competition_teams using ((select wh_sees('competitions')) or coach_id = (select (wh_me()).id) or competition_id in (select wh_my_competitions()));
alter policy wh_enrolments_read on public.wh_enrolments using ((select wh_sees('classes') or wh_sees('yearlong')) or trainer_id = (select (wh_me()).id) or (batch_id is not null and wh_in_batch(batch_id)));
alter policy wh_sessions_read on public.wh_sessions using ((select wh_sees('classes') or wh_sees('yearlong')) or trainer_id = (select (wh_me()).id) or (select (wh_me()).id) = any(co_trainer_ids));
alter policy wh_sessions_edit on public.wh_sessions using ((select wh_manages('classes')) or trainer_id = (select (wh_me()).id) or (select (wh_me()).id) = any(co_trainer_ids)) with check (wh_is_member());
-- Who runs classes makes course batches, who runs competitions makes competition batches.
alter policy wh_batches_read on public.wh_batches using ((select wh_sees('classes') or wh_sees('yearlong') or wh_manages('competitions')) or trainer_id = (select (wh_me()).id) or (select (wh_me()).id) = any(co_trainer_ids)
  or exists (select 1 from public.wh_sessions s where s.batch_id = wh_batches.id and (s.trainer_id = (select (wh_me()).id) or (select (wh_me()).id) = any(s.co_trainer_ids))));
alter policy wh_batches_add on public.wh_batches with check (case when competition_id is null then (select wh_manages('classes')) else (select wh_manages('competitions')) end);
alter policy wh_batches_edit on public.wh_batches using (case when competition_id is null then (select wh_manages('classes')) else (select wh_manages('competitions')) end)
  with check (case when competition_id is null then (select wh_manages('classes')) else (select wh_manages('competitions')) end);
alter policy wh_batches_delete on public.wh_batches using (case when competition_id is null then (select wh_leads_area('classes')) else (select wh_leads_area('competitions')) end);

alter table public.wh_practices enable row level security;
revoke all on public.wh_practices from anon, authenticated;
grant select, insert, update on public.wh_practices to authenticated;
create or replace function public.wh_practice_mine(p_competition uuid, p_team uuid, p_batch uuid, p_trainers uuid[]) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((wh_me()).id = any(p_trainers), false) or wh_coaches_entry(p_competition, p_team) or coalesce(wh_in_batch(p_batch), false)
$$;
-- A trainer adds a training for students they already coach or train, with themselves in it; only a batch can bring its other trainers.
create or replace function public.wh_practice_may_add(p_competition uuid, p_team uuid, p_batch uuid, p_trainers uuid[]) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((wh_me()).id = any(p_trainers), false) and case when p_batch is not null
    then wh_in_batch(p_batch) and p_trainers <@ (select b.trainer_id || b.co_trainer_ids from wh_batches b where b.id = p_batch)
    else wh_coaches_entry(p_competition, p_team) and cardinality(p_trainers) = 1 end
$$;
drop policy if exists wh_practices_read on public.wh_practices;
create policy wh_practices_read on public.wh_practices for select to authenticated using ((select wh_manages('competitions') or wh_sees('classes')) or wh_practice_mine(competition_id, team_id, batch_id, trainer_ids));
drop policy if exists wh_practices_add on public.wh_practices;
create policy wh_practices_add on public.wh_practices for insert to authenticated with check ((select wh_manages('competitions')) or wh_practice_may_add(competition_id, team_id, batch_id, trainer_ids));
drop policy if exists wh_practices_edit on public.wh_practices;
create policy wh_practices_edit on public.wh_practices for update to authenticated using ((select wh_manages('competitions')) or wh_practice_mine(competition_id, team_id, batch_id, trainer_ids))
  with check ((select wh_manages('competitions')) or wh_practice_mine(competition_id, team_id, batch_id, trainer_ids));
create or replace function public.wh_my_courses() returns setof uuid
language sql stable security definer set search_path = public as $$
  select course_id from wh_enrolments where trainer_id = (select (wh_me()).id)
  union select e.course_id from wh_sessions s join wh_enrolments e on e.id = s.enrolment_id where s.trainer_id = (select (wh_me()).id)
  union select b.course_id from wh_batches b where b.course_id is not null and (select (wh_me()).id) = any(b.co_trainer_ids)
  union select c from wh_trials t, unnest(array[t.course_id, t.fit_course_id]) c where t.trainer_id = (select (wh_me()).id) and c is not null
$$;
create or replace function public.wh_media_may(p_kind text, p_id uuid, p_write boolean) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((wh_me()).id is not null and case p_kind
    when 'session' then wh_manages('classes') or (not p_write and (wh_sees('classes') or wh_sees('yearlong'))) or exists (select 1 from wh_sessions s where s.id = p_id and (s.trainer_id = (wh_me()).id or (wh_me()).id = any(s.co_trainer_ids)))
    when 'log' then (not p_write and wh_sees('schools')) or wh_in_school((select l.group_id from wh_school_logs l where l.id = p_id))
    when 'group' then (not p_write and wh_sees('schools')) or wh_in_school(p_id)
    else false end, false)
$$;
-- ---------- Leave, the end of a trainer's day, the reminder and the count of classes know about both.
create or replace function public.wh_sync_leave() returns int
language plpgsql security definer set search_path = public as $$
declare
  today date := (now() at time zone 'Asia/Dubai')::date; l record; total int := 0; booked int; clubs int; what text;
begin
  -- A WorkHub without UWR Leave next to it has nothing to copy.
  if to_regclass('public.requests') is null or not pg_try_advisory_xact_lock(hashtextextended('wh_sync_leave', 0)) then return 0; end if;
  delete from wh_leave where id not in (select n.id from wh_leave_now() n);
  get diagnostics total = row_count;
  for l in
    insert into wh_leave as w (id, member_id, start_date, end_date, from_time, to_time) select * from wh_leave_now()
    on conflict (id) do update set member_id = excluded.member_id, start_date = excluded.start_date, end_date = excluded.end_date, from_time = excluded.from_time, to_time = excluded.to_time
      where (w.member_id, w.start_date, w.end_date, w.from_time, w.to_time) is distinct from (excluded.member_id, excluded.start_date, excluded.end_date, excluded.from_time, excluded.to_time)
    returning w.*
  loop
    total := total + 1;
    -- A class of a batch is one class, however many students are in it.
    select count(distinct coalesce(batch_id::text || date || start_time, id::text)) into booked from wh_sessions
      where (trainer_id = l.member_id or l.member_id = any(co_trainer_ids)) and status = 'Scheduled' and date >= today and date between l.start_date and l.end_date and l.from_time < end_time and start_time < l.to_time;
    select booked + count(*) into booked from wh_trials
      where trainer_id = l.member_id and status = 'Booked' and date >= today and date between l.start_date and l.end_date and l.from_time < end_time and start_time < l.to_time;
    select booked + count(*) into booked from wh_practices
      where l.member_id = any(trainer_ids) and status = 'Scheduled' and date >= today and date between l.start_date and l.end_date and l.from_time < end_time and start_time < l.to_time;
    select count(distinct g.id) into clubs from wh_school_groups g, generate_series(greatest(l.start_date, today), l.end_date, interval '1 day') d
      where g.kind = 'activity' and g.status = 'Active' and l.member_id = any(g.trainer_ids) and (extract(isodow from d)::int - 1) = any(g.days)
        and d::date >= coalesce(g.start_date, d::date) and d::date <= coalesce(g.end_date, d::date)
        and l.from_time < coalesce(g.end_time, '24:00') and coalesce(g.start_time, '00:00') < l.to_time;
    what := concat_ws(' and ', case when booked > 0 then booked || case when booked = 1 then ' class' else ' classes' end end,
      case when clubs > 0 then clubs || ' after-school ' || case when clubs = 1 then 'group' else 'groups' end end);
    if what <> '' and wh_once(concat_ws(':', 'leave', l.id, l.member_id, l.start_date, l.end_date, l.from_time, l.to_time)) then
      perform wh_tell(wh_in_charge('classes'), (select name from wh_members where id = l.member_id) || ' is on leave with classes booked',
        case when l.start_date = l.end_date then to_char(l.start_date, 'Dy DD Mon') else to_char(l.start_date, 'Dy DD Mon') || ' to ' || to_char(l.end_date, 'Dy DD Mon') end
          || '. Find another trainer or day for ' || what || '.', '/availability?show=' || l.id);
    end if;
  end loop;
  return total;
end $$;
create or replace function public.wh_day_check(p_trainer uuid, p_date date) returns void
language plpgsql security definer set search_path = public as $$
declare
  today date := (now() at time zone 'Asia/Dubai')::date; clubs uuid[]; waiting int; done int; who text;
begin
  if p_trainer is null or p_date > today or p_date < today - 7 then return; end if;
  clubs := array(select g.id from wh_school_groups g where g.kind = 'activity' and g.status = 'Active' and p_trainer = any(g.trainer_ids)
    and (extract(isodow from p_date)::int - 1) = any(g.days) and p_date >= greatest(g.start_date, (g.created_at at time zone 'Asia/Dubai')::date) and p_date <= coalesce(g.end_date, p_date));
  waiting := (select count(*) from wh_sessions where trainer_id = p_trainer and date = p_date and status = 'Scheduled')
        + (select count(*) from wh_trials where trainer_id = p_trainer and date = p_date and status = 'Booked')
        + (select count(*) from wh_practices where p_trainer = any(trainer_ids) and date = p_date and status = 'Scheduled')
        + (select count(*) from unnest(clubs) c where not exists (select 1 from wh_school_logs l where l.group_id = c and l.kind = 'session' and l.date = p_date));
  done := (select count(*) from wh_sessions where trainer_id = p_trainer and date = p_date and status in ('Completed', 'Missed'))
        + (select count(*) from wh_trials where trainer_id = p_trainer and date = p_date and status in ('Done', 'No-show'))
        + (select count(*) from wh_practices where p_trainer = any(trainer_ids) and date = p_date and status = 'Done')
        + (select count(*) from wh_school_logs l join wh_school_groups g on g.id = l.group_id where l.kind = 'session' and l.date = p_date and (l.trainer_id = p_trainer or g.id = any(clubs)));
  if waiting > 0 or done = 0 or not wh_once('day:' || p_trainer || ':' || p_date) then return; end if;
  who := (select name from wh_members where id = p_trainer);
  perform wh_tell(wh_in_charge('classes'),
    who || case when p_date = today then ' has finished for today' else ' has sent all reports for ' || to_char(p_date, 'Dy DD Mon') end,
    done || case when done = 1 then ' class, report is in' else ' classes, all reports are in' end, '/sessions?trainer=' || p_trainer || '&date=' || p_date);
end $$;
create or replace function public.wh_auto_feedback_tick() returns integer
language plpgsql security definer set search_path = public as $$
declare
  a wh_automations; s wh_sessions; t wh_trials; x record;
  local_now timestamp := now() at time zone 'Asia/Dubai';
  n integer := 0;
begin
  if local_now::time < '08:00' then return 0; end if;   -- nobody needs this at night
  for a in select * from wh_automations where enabled and trigger = 'feedback_missing' loop
    for s in select * from wh_sessions where status = 'Scheduled' and date >= local_now::date - 7
               and date + end_time + interval '1 hour' <= local_now order by date, start_time loop
      if wh_auto_run(a, wh_auto_session_ctx(s) || jsonb_build_object('default_message', 'No report yet: {student}, {date} at {time}, with {trainer}'),
                     'feedback:' || s.id || ':' || local_now::date) then n := n + 1; end if;
    end loop;
    for t in select * from wh_trials where status = 'Booked' and date >= local_now::date - 7
               and date + end_time + case when a.params -> 'who' = '["trainer"]'::jsonb then interval '0' else interval '1 hour' end <= local_now order by date, start_time loop
      if wh_auto_run(a, jsonb_build_object('kind', 'trial', 'id', t.id, 'title', t.child_name || ' (trial)', 'student', t.child_name || ' (trial)',
                       'trainer_id', t.trainer_id, 'trainer', coalesce((select name from wh_members where id = t.trainer_id), ''),
                       'date', to_char(t.date, 'Dy Mon DD'), 'time', to_char(t.start_time, 'HH24:MI'), 'link', '/sessions?open=' || t.id,
                       'detail', to_char(t.date, 'Dy Mon DD') || ', ' || to_char(t.start_time, 'HH24:MI'),
                       'default_message', 'No report yet: {student}, {date} at {time}, with {trainer}'),
                     'feedback:' || t.id || ':' || local_now::date) then n := n + 1; end if;
    end loop;
    for x in select p.*, c.name comp from wh_practices p join wh_competitions c on c.id = p.competition_id where p.status = 'Scheduled' and p.date >= local_now::date - 7
               and p.date + p.end_time + interval '1 hour' <= local_now order by p.date, p.start_time loop
      if wh_auto_run(a, jsonb_build_object('kind', 'practice', 'id', x.id, 'title', x.comp || ' training', 'student', x.comp || ' training',
                       'trainer_id', x.trainer_ids[1], 'trainer', coalesce((select name from wh_members where id = x.trainer_ids[1]), ''),
                       'date', to_char(x.date, 'Dy Mon DD'), 'time', to_char(x.start_time, 'HH24:MI'), 'link', '/sessions?practice=' || x.id,
                       'detail', 'Competition training: mark who came',
                       'default_message', 'No attendance yet: {student}, {date} at {time}, with {trainer}'),
                     'feedback:' || x.id || ':' || local_now::date) then n := n + 1; end if;
    end loop;
  end loop;
  return n;
end $$;
create or replace function public.wh_facts(p_member uuid, p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  today date := (now() at time zone 'Asia/Dubai')::date;
  since date := greatest(p_from, (select value::date from wh_settings where key = 'points_from'));
  till date := least(p_to, today);
  f jsonb;
begin
  -- Classes, trials and school visits. Everybody in a batch at the same time is one class.
  with all_of as (
    select coalesce(batch_id::text || date || start_time, id::text) slot, status = 'Completed' done, extract(epoch from end_time - start_time) / 3600 hrs
      from wh_sessions where (trainer_id = p_member or p_member = any(co_trainer_ids)) and date between p_from and p_to and status <> 'Cancelled'
    union all select id::text, status = 'Done', extract(epoch from end_time - start_time) / 3600 from wh_practices where p_member = any(trainer_ids) and date between p_from and p_to and status <> 'Cancelled'
    union all select id::text, status = 'Done', extract(epoch from end_time - start_time) / 3600 from wh_trials where trainer_id = p_member and date between p_from and p_to and status in ('Booked', 'Done', 'No-show')
    union all select l.id::text, true, coalesce(extract(epoch from l.end_time - l.start_time) / 3600, 0) from wh_school_logs l where l.trainer_id = p_member and l.date between p_from and p_to and l.kind = 'session' and l.held),
  slots as (select slot, bool_or(done) done, max(hrs) hrs from all_of group by slot)
  select jsonb_build_object('classes', count(*) filter (where done), 'booked', count(*), 'hours', round(coalesce(sum(hrs) filter (where done), 0)::numeric, 1)) into f from slots;

  -- Reports: on time is the same day, late is after it, missing is not there at all once the day is over.
  with asked as (
    select '/sessions?open=' || id link, date, start_time start_at, end_time end_at, (reported_at at time zone 'Asia/Dubai')::date came, id from wh_sessions
      where trainer_id = p_member and date between since and till and status <> 'Cancelled'
    union all select '/sessions?open=' || id, date, start_time, end_time, case when status = 'No-show' then date when status = 'Done' then coalesce((report_at at time zone 'Asia/Dubai')::date, date) end, id from wh_trials
      where trainer_id = p_member and date between since and till and status in ('Booked', 'Done', 'No-show')
    union all select '/schools/' || g.id || '?add=' || d::date, d::date, coalesce(g.start_time, '09:00'), coalesce(g.end_time, '18:00'), (select min((l.created_at at time zone 'Asia/Dubai')::date) from wh_school_logs l where l.group_id = g.id and l.kind = 'session' and l.date = d::date), g.id
      from wh_school_groups g, generate_series(since, till, interval '1 day') d
      where g.kind = 'activity' and g.status = 'Active' and p_member = any(g.trainer_ids) and (extract(isodow from d)::int - 1) = any(g.days)
        and d::date >= greatest(g.start_date, (g.created_at at time zone 'Asia/Dubai')::date) and d::date <= coalesce(g.end_date, d::date)
    -- The weekly or monthly report of a school program, due on the last day of the week or month.
    union all select '/schools/' || g.id || '?add=' || w.from_day, w.last_day, '09:00', '18:00', (select min((l.created_at at time zone 'Asia/Dubai')::date) from wh_school_logs l where l.group_id = g.id and l.kind = g.report_every and l.date = w.from_day), g.id
      from wh_school_groups g, lateral (select d::date from_day, (d + ('1 ' || g.report_every)::interval)::date - 1 last_day from generate_series(date_trunc(g.report_every, since::timestamp), till::timestamp, ('1 ' || g.report_every)::interval) d) w
      where g.kind = 'program' and g.status = 'Active' and p_member = any(g.trainer_ids) and w.last_day between since and till
        and w.last_day >= greatest(g.start_date, (g.created_at at time zone 'Asia/Dubai')::date) and w.from_day <= coalesce(g.end_date, w.from_day)),
  -- Nobody owes a report for a day they were on leave.
  told as (select *, case when came is null then 'missing' when came <= date then 'ok' else 'late' end how from asked where came is not null or (date < today and not wh_on_leave(p_member, date, start_at, end_at)))
  select f || jsonb_build_object('reports', jsonb_build_object('due', count(*), 'late', count(*) filter (where how = 'late'), 'missing', count(*) filter (where how = 'missing'),
    'open', coalesce(jsonb_agg(jsonb_build_object('id', id, 'date', date, 'to', link) order by date) filter (where how = 'missing'), '[]'))) into f from told;

  -- The daily report on working days, leave left out.
  select f || jsonb_build_object('daily', jsonb_build_object('due', count(*), 'sent', count(r.id))) into f
    from generate_series(since, least(p_to, today - 1), interval '1 day') d left join wh_daily_reports r on r.member_id = p_member and r.date = d::date and r.submitted_at is not null
    where extract(isodow from d) < 6 and not exists (select 1 from wh_leave v where v.member_id = p_member and d::date between v.start_date and v.end_date);
  -- Availability, one week at a time.
  select f || jsonb_build_object('weeks', jsonb_build_object('due', count(*), 'filled', count(*) filter (where exists (select 1 from wh_availability a where a.member_id = p_member and a.week_start = w::date)))) into f
    from generate_series(date_trunc('week', since::timestamp), till::timestamp, interval '7 days') w where w::date >= since
      and not exists (select 1 from wh_leave v where v.member_id = p_member and v.start_date <= w::date and v.end_date >= w::date + 4);

  -- To-dos of their own, to-dos given to them, and project tasks. Open ones count once their date has passed. Never which ones, only how many.
  with lines as (
    select l.x, coalesce(l.x->>'level', '0') lvl, lead(coalesce(l.x->>'level', '0')) over (partition by t.id order by l.i) below
      from wh_todo_lists t, jsonb_array_elements(t.lines) with ordinality l(x, i) where t.member_id = p_member),
  jobs as (
    select left(coalesce(x->>'doneAt', ''), 10) done, coalesce(x->>'due', '') due from lines where coalesce(btrim(x->>'text'), '') <> '' and (below is null or below <= lvl)
    union all select coalesce((done_at at time zone 'Asia/Dubai')::date::text, ''), coalesce(due::text, '') from wh_asks where member_id = p_member
    union all select case when status = 'Done' then coalesce(due::text, '') else '' end, coalesce(due::text, '') from wh_tasks where assignee_id = p_member and type <> 'Epic' and due is not null)
  select f || jsonb_build_object('todos', jsonb_build_object('done', count(*) filter (where done between p_from::text and p_to::text),
    'open', count(*) filter (where done = '' and due between p_from::text and least(p_to, today - 1)::text))) into f from jobs;

  select f || jsonb_build_object('competitions', count(*)) into f from wh_competitions c
    where (c.coach_id = p_member or exists (select 1 from wh_competition_teams t where t.competition_id = c.id and t.coach_id = p_member))
      and coalesce(c.end_date, c.event_date, c.register_by, p_to) >= p_from;

  -- Trials of three months: a parent has 30 days to decide.
  select f || jsonb_build_object('trials', jsonb_build_object('taught', count(*), 'joined', count(t.student_id),
      'decided', count(*) filter (where t.student_id is not null or t.date < today - 30 or l.status = 'Lost'))) into f
    from wh_trials t left join wh_leads l on l.id = t.lead_id where t.trainer_id = p_member and t.status = 'Done' and t.date between p_to - 90 and p_to;
  -- Students who finished a course in the last four months, and took another one.
  with ended as (
    select e.*, (select max(date) from wh_sessions s where s.enrolment_id = e.id and s.status = 'Completed') last_day from wh_enrolments e where e.trainer_id = p_member and e.status = 'Completed'),
  went as (select last_day, exists (select 1 from wh_enrolments x where x.student_id = ended.student_id and x.id <> ended.id and x.created_at > ended.created_at and x.status <> 'Cancelled') again from ended where last_day between p_to - 120 and p_to)
  select f || jsonb_build_object('courses', jsonb_build_object('ended', count(*) filter (where again or last_day < today - 30), 'again', count(*) filter (where again))) into f from went;
  select f || jsonb_build_object('attendance', jsonb_build_object('came', count(*) filter (where status = 'Completed'), 'of', count(*))) into f
    from wh_sessions where trainer_id = p_member and date between p_from and till and status in ('Completed', 'Missed');

  select f || jsonb_build_object('checks', jsonb_build_object('n', count(*), 'avg', round(avg(work), 2))) into f from wh_checks where member_id = p_member and week_start between p_from - 6 and p_to;
  select f || jsonb_build_object('parents', jsonb_build_object('n', count(*), 'avg', case when count(*) >= 3 then round(avg((enjoy + teach + ready) / 3.0), 2) end)) into f
    from wh_ratings where p_member = any(trainer_ids) and (answered_at at time zone 'Asia/Dubai')::date between p_to - 90 and p_to;
  return f || jsonb_build_object('since', since);
end $$;
create or replace function public.wh_teaches(p_member uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from wh_members m where m.id = p_member and not m.is_owner and (m.access = 'trainer' or m.is_trainer)) and (
    exists (select 1 from wh_enrolments where trainer_id = p_member and status = 'Active') or exists (select 1 from wh_sessions where (trainer_id = p_member or p_member = any(co_trainer_ids)) and status <> 'Cancelled')
    or exists (select 1 from wh_practices where p_member = any(trainer_ids) and status <> 'Cancelled')
    or exists (select 1 from wh_trials where trainer_id = p_member and status <> 'Cancelled') or exists (select 1 from wh_school_groups where p_member = any(trainer_ids)))
$$;
create or replace function public.wh_taught_in(p_member uuid, p_week date) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from wh_sessions where (trainer_id = p_member or p_member = any(co_trainer_ids)) and status <> 'Cancelled' and date between p_week and least(p_week + 6, (now() at time zone 'Asia/Dubai')::date))
    or exists (select 1 from wh_trials where trainer_id = p_member and status in ('Booked', 'Done') and date between p_week and least(p_week + 6, (now() at time zone 'Asia/Dubai')::date))
    or exists (select 1 from wh_practices where p_member = any(trainer_ids) and status <> 'Cancelled' and date between p_week and least(p_week + 6, (now() at time zone 'Asia/Dubai')::date))
    or exists (select 1 from wh_school_logs where trainer_id = p_member and held and date between p_week and p_week + 6)
$$;

-- Another trainer in the class: their calendar invitation follows too.
drop trigger if exists wh_sessions_google on public.wh_sessions;
create trigger wh_sessions_google after insert or delete or update of date, start_time, end_time, status, trainer_id, location, co_trainer_ids on public.wh_sessions
  for each row execute function public.wh_sessions_google();

revoke execute on function public.wh_free_of(uuid[], uuid, date, time, time, uuid), public.wh_in_batch(uuid), public.wh_batches_before(), public.wh_practices_before(), public.wh_practices_told(), public.wh_batches_practices(),
  public.wh_batch_enter(uuid, uuid[]), public.wh_my_competitions(), public.wh_practice_mine(uuid, uuid, uuid, uuid[]), public.wh_practice_may_add(uuid, uuid, uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.wh_in_batch(uuid), public.wh_batch_enter(uuid, uuid[]), public.wh_my_competitions(), public.wh_practice_mine(uuid, uuid, uuid, uuid[]), public.wh_practice_may_add(uuid, uuid, uuid, uuid[]) to authenticated;

do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'wh_practices') then
    alter publication supabase_realtime add table public.wh_practices;
  end if;
end $$;
