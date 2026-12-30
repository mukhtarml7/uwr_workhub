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
