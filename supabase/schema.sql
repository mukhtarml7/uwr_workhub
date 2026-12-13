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
