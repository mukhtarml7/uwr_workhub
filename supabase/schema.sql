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
