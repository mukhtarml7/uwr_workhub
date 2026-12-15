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
