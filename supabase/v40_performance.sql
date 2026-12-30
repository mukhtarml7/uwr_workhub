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
