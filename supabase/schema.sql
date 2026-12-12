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
