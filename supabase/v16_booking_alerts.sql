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
