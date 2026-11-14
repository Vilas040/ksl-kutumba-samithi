-- ============================================================================
-- Migration 029: Unlock Event Attendance (Remove 30-min prior restriction)
-- ============================================================================
-- Description:
--   1. Enhances clean_event_on_insert trigger so that event_date is
--      automatically populated from starts_at (or now) if omitted, preventing
--      any NOT NULL constraint violations on public.events.
--   2. Removes the artificial 30-minute prior restriction (now() < v_window_start)
--      from public.respond_attendance(p_event_id, p_rsvp).
--      Users can now submit or update their RSVP anytime up until the end of the
--      event IST day, unlocking "I'm coming" and "I can't" buttons.
-- ============================================================================

-- 1. Auto-derive event_date if null from starts_at (or now) in IST
create or replace function public.clean_event_on_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.name := trim(new.name);
  if new.event_date is null then
    if new.starts_at is not null then
      new.event_date := (new.starts_at at time zone 'Asia/Kolkata')::date;
    else
      new.event_date := (now() at time zone 'Asia/Kolkata')::date;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists before_event_insert_clean on public.events;
create trigger before_event_insert_clean
  before insert on public.events
  for each row
  execute function public.clean_event_on_insert();

-- 2. Unlock attendance RSVP anytime before event IST day ends
create or replace function public.respond_attendance(
  p_event_id uuid,
  p_rsvp text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_rsvp text;
  v_event record;
  v_day_end timestamptz;
  v_responded_at timestamptz;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  v_rsvp := lower(trim(coalesce(p_rsvp, '')));
  if v_rsvp not in ('going', 'not_going') then
    raise exception 'Attendance answer must be going or not_going.';
  end if;

  select e.*
  into v_event
  from public.events e
  where e.id = p_event_id
    and e.kind = 'planned';

  if not found then
    raise exception 'Event not found.';
  end if;

  if v_event.cancelled_at is not null then
    raise exception 'This event has been cancelled.';
  end if;

  if not exists (
    select 1
    from public.event_invites ei
    where ei.event_id = p_event_id
      and ei.user_id = v_uid
  ) then
    raise exception 'You were not invited to this event.';
  end if;

  -- Allow response anytime up until the end of the event IST day
  v_day_end := (((v_event.starts_at at time zone 'Asia/Kolkata')::date + 1)::timestamp at time zone 'Asia/Kolkata');

  if now() >= v_day_end then
    raise exception 'Attendance window has closed for this event.';
  end if;

  v_responded_at := now();

  update public.event_invites
  set
    rsvp = v_rsvp,
    responded_at = v_responded_at
  where event_id = p_event_id
    and user_id = v_uid;

  return jsonb_build_object(
    'event_id', p_event_id,
    'user_id', v_uid,
    'rsvp', v_rsvp,
    'responded_at', v_responded_at
  );
end;
$$;

revoke all on function public.respond_attendance(uuid, text) from public;
grant execute on function public.respond_attendance(uuid, text) to authenticated;
