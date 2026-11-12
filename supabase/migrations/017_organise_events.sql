-- ============================================================================
-- Milestone 13: Organise an Event (IST Scheduling, OSM Location, Live Countdown,
--               Server-Time Attendance, Idempotent Expense Tab Creation)
-- Paste this entire file into Supabase Dashboard -> SQL Editor -> New query
-- ============================================================================

-- 1. Extend existing events table with nullable planned-event columns

alter table public.events
  drop constraint if exists events_kind_check;

alter table public.events
  add constraint events_kind_check
  check (kind in ('occasion', 'daily', 'planned'));

alter table public.events
  add column if not exists purpose text
    check (purpose is null or purpose in ('hangout', 'outing', 'drinking', 'trip', 'party', 'food', 'sports', 'other')),
  add column if not exists starts_at timestamptz,
  add column if not exists notes text
    check (notes is null or char_length(trim(notes)) <= 500),
  add column if not exists location_name text
    check (location_name is null or char_length(trim(location_name)) <= 200),
  add column if not exists location_lat double precision
    check (location_lat is null or (location_lat >= -90 and location_lat <= 90)),
  add column if not exists location_lng double precision
    check (location_lng is null or (location_lng >= -180 and location_lng <= 180)),
  add column if not exists invite_scope text
    check (invite_scope is null or invite_scope in ('all', 'selected')),
  add column if not exists cancelled_at timestamptz,
  add column if not exists expense_event_id uuid references public.events(id) on delete set null;

alter table public.events
  drop constraint if exists events_location_pair_check;

alter table public.events
  add constraint events_location_pair_check
  check ((location_lat is null) = (location_lng is null));

create index if not exists events_planned_starts_at_idx
  on public.events (starts_at asc)
  where kind = 'planned';

-- 2. event_invites table (invitees + attendance RSVP)

create table if not exists public.event_invites (
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null references public.profiles(id),
  rsvp text check (rsvp is null or rsvp in ('going', 'not_going')),
  responded_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

create index if not exists event_invites_user_idx
  on public.event_invites (user_id, event_id);

-- 3. Trigger & Lifecycle Updates (keep existing occasion/daily behavior intact)

create or replace function public.protect_event_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.id is distinct from old.id
     or new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at
     or new.kind is distinct from old.kind then
    raise exception 'Permission denied: cannot modify immutable event fields.';
  end if;
  new.name := trim(new.name);
  if new.notes is not null then
    new.notes := nullif(trim(new.notes), '');
  end if;
  if new.location_name is not null then
    new.location_name := nullif(trim(new.location_name), '');
  end if;
  return new;
end;
$$;

create or replace function public.log_event_lifecycle()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid;
begin
  if new.kind in ('daily', 'planned') then
    return new;
  end if;

  v_actor := coalesce(auth.uid(), new.created_by);

  if tg_op = 'INSERT' then
    perform public._log_event_activity(
      new.id,
      v_actor,
      'event_created',
      'event',
      new.id,
      jsonb_build_object('name', new.name, 'event_date', new.event_date)
    );
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if new.name is distinct from old.name then
      perform public._log_event_activity(
        new.id,
        v_actor,
        'event_renamed',
        'event',
        new.id,
        jsonb_build_object('before_name', old.name, 'after_name', new.name)
      );
    end if;

    if new.status is distinct from old.status then
      perform public._log_event_activity(
        new.id,
        v_actor,
        case when new.status = 'closed' then 'event_closed' else 'event_reopened' end,
        'event',
        new.id,
        jsonb_build_object('name', new.name)
      );
    end if;
    return new;
  end if;

  return null;
end;
$$;

create or replace function public.enforce_eligible_event_invite()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
  v_blocked boolean;
  v_event_kind text;
  v_creator uuid;
begin
  select e.kind, e.created_by
  into v_event_kind, v_creator
  from public.events e
  where e.id = new.event_id;

  if not found or v_event_kind <> 'planned' then
    raise exception 'Invites are only allowed on planned events.';
  end if;

  if new.user_id = v_creator then
    raise exception 'The event creator is already host and cannot be added to invites.';
  end if;

  select pr.role, pr.is_blocked
  into v_role, v_blocked
  from public.profiles pr
  where pr.id = new.user_id;

  if not found or v_blocked is distinct from false or v_role not in ('member', 'admin') then
    raise exception 'Only active members and admins can be invited.';
  end if;

  return new;
end;
$$;

drop trigger if exists check_eligible_event_invite on public.event_invites;
create trigger check_eligible_event_invite
  before insert or update on public.event_invites
  for each row
  execute function public.enforce_eligible_event_invite();

-- 4. Privacy Helpers & Row-Level Security (zero admin override; RPC writes only)

create or replace function public.is_event_invited(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.get_my_role() in ('member', 'admin')
    and exists (
      select 1
      from public.event_invites ei
      where ei.event_id = p_event_id
        and ei.user_id = auth.uid()
    );
$$;

revoke all on function public.is_event_invited(uuid) from public;
grant execute on function public.is_event_invited(uuid) to authenticated;

create or replace function public.can_view_planned_event(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.get_my_role() in ('member', 'admin')
    and exists (
      select 1
      from public.events e
      where e.id = p_event_id
        and e.kind = 'planned'
        and (
          e.created_by = auth.uid()
          or exists (
            select 1
            from public.event_invites ei
            where ei.event_id = e.id
              and ei.user_id = auth.uid()
          )
        )
    );
$$;

revoke all on function public.can_view_planned_event(uuid) from public;
grant execute on function public.can_view_planned_event(uuid) to authenticated;

-- Update events RLS policies: allow invitees to SELECT planned events; restrict direct writes to occasion events
drop policy if exists "Participants can read their events" on public.events;
create policy "Participants can read their events"
  on public.events
  for select
  to authenticated
  using (
    public.get_my_role() in ('member', 'admin')
    and (
      public.is_event_participant(id)
      or created_by = auth.uid()
      or (kind = 'planned' and public.is_event_invited(id))
    )
  );

drop policy if exists "Members can create own events" on public.events;
create policy "Members can create own events"
  on public.events
  for insert
  to authenticated
  with check (
    auth.uid() = created_by
    and public.get_my_role() in ('member', 'admin')
    and coalesce(kind, 'occasion') = 'occasion'
  );

drop policy if exists "Creators can update own events" on public.events;
create policy "Creators can update own events"
  on public.events
  for update
  to authenticated
  using (
    auth.uid() = created_by
    and public.get_my_role() in ('member', 'admin')
    and kind = 'occasion'
  )
  with check (
    auth.uid() = created_by
    and public.get_my_role() in ('member', 'admin')
    and kind = 'occasion'
  );

-- Strict SELECT-only RLS on event_invites (writes via SECURITY DEFINER RPCs only)
alter table public.event_invites enable row level security;

drop policy if exists "Invitees and creator can read event invites" on public.event_invites;
create policy "Invitees and creator can read event invites"
  on public.event_invites
  for select
  to authenticated
  using (public.can_view_planned_event(event_id));

-- Enable Realtime safely on events & event_invites for live RSVP/event updates
do $$
begin
  alter publication supabase_realtime add table public.events;
exception
  when duplicate_object then null;
  when undefined_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.event_invites;
exception
  when duplicate_object then null;
  when undefined_object then null;
end $$;

-- 5. SECURITY DEFINER RPCs

-- 5a. Server time for clock-offset calculation (never trust phone clock)
create or replace function public.get_server_time()
returns timestamptz
language plpgsql
volatile
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;
  return now();
end;
$$;

revoke all on function public.get_server_time() from public;
grant execute on function public.get_server_time() to authenticated;

-- 5b. Create a planned event
create or replace function public.create_planned_event(
  p_name text,
  p_purpose text,
  p_starts_at timestamptz,
  p_invite_scope text,
  p_invited_user_ids uuid[] default null,
  p_notes text default null,
  p_location_name text default null,
  p_location_lat double precision default null,
  p_location_lng double precision default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_name text;
  v_purpose text;
  v_scope text;
  v_notes text;
  v_loc_name text;
  v_lat double precision;
  v_lng double precision;
  v_ist_date date;
  v_invitees uuid[];
  v_invalid_count int;
  v_event_id uuid;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  v_name := trim(coalesce(p_name, ''));
  if char_length(v_name) < 1 or char_length(v_name) > 80 then
    raise exception 'Event title must be between 1 and 80 characters.';
  end if;

  v_purpose := lower(trim(coalesce(p_purpose, 'hangout')));
  if v_purpose not in ('hangout', 'outing', 'drinking', 'trip', 'party', 'food', 'sports', 'other') then
    raise exception 'Invalid event purpose.';
  end if;

  if p_starts_at is null then
    raise exception 'Pick an event date and time.';
  end if;

  v_scope := lower(trim(coalesce(p_invite_scope, 'all')));
  if v_scope not in ('all', 'selected') then
    raise exception 'Invite scope must be all or selected.';
  end if;

  v_notes := nullif(trim(coalesce(p_notes, '')), '');
  if v_notes is not null and char_length(v_notes) > 500 then
    raise exception 'Notes must be 500 characters or less.';
  end if;

  v_lat := p_location_lat;
  v_lng := p_location_lng;
  if (v_lat is null) <> (v_lng is null) then
    raise exception 'Location latitude and longitude must both be provided.';
  end if;
  if v_lat is not null and (v_lat < -90 or v_lat > 90 or v_lng < -180 or v_lng > 180) then
    raise exception 'Invalid map coordinates.';
  end if;

  v_loc_name := nullif(trim(coalesce(p_location_name, '')), '');
  if v_loc_name is not null and char_length(v_loc_name) > 200 then
    v_loc_name := left(v_loc_name, 200);
  end if;
  if v_lat is not null and v_loc_name is null then
    v_loc_name := 'Pinned location';
  end if;

  if v_scope = 'all' then
    select coalesce(array_agg(pr.id order by pr.id::text asc), array[]::uuid[])
    into v_invitees
    from public.profiles pr
    where pr.role in ('member', 'admin')
      and pr.is_blocked = false
      and pr.id <> v_uid;
  else
    select coalesce(array_agg(distinct u.uid order by u.uid::text asc), array[]::uuid[])
    into v_invitees
    from unnest(coalesce(p_invited_user_ids, array[]::uuid[])) as u(uid)
    where u.uid is not null
      and u.uid <> v_uid;

    if coalesce(array_length(v_invitees, 1), 0) < 1 then
      raise exception 'Pick at least one friend to invite.';
    end if;

    select count(*)
    into v_invalid_count
    from unnest(v_invitees) as u(uid)
    where not exists (
      select 1
      from public.profiles pr
      where pr.id = u.uid
        and pr.role in ('member', 'admin')
        and pr.is_blocked = false
    );

    if v_invalid_count > 0 then
      raise exception 'Only active members and admins can be invited.';
    end if;
  end if;

  v_ist_date := (p_starts_at at time zone 'Asia/Kolkata')::date;

  insert into public.events (
    name,
    event_date,
    created_by,
    status,
    kind,
    purpose,
    starts_at,
    notes,
    location_name,
    location_lat,
    location_lng,
    invite_scope
  )
  values (
    v_name,
    v_ist_date,
    v_uid,
    'open',
    'planned',
    v_purpose,
    p_starts_at,
    v_notes,
    v_loc_name,
    v_lat,
    v_lng,
    v_scope
  )
  returning id into v_event_id;

  if coalesce(array_length(v_invitees, 1), 0) > 0 then
    insert into public.event_invites (event_id, user_id, rsvp, responded_at)
    select v_event_id, uid, null, null
    from unnest(v_invitees) as uid
    on conflict (event_id, user_id) do nothing;
  end if;

  return v_event_id;
end;
$$;

revoke all on function public.create_planned_event(text, text, timestamptz, text, uuid[], text, text, double precision, double precision) from public;
grant execute on function public.create_planned_event(text, text, timestamptz, text, uuid[], text, text, double precision, double precision) to authenticated;

-- 5c. Update a planned event (creator only, strictly before event starts)
create or replace function public.update_planned_event(
  p_event_id uuid,
  p_name text,
  p_purpose text,
  p_starts_at timestamptz,
  p_invite_scope text,
  p_invited_user_ids uuid[] default null,
  p_notes text default null,
  p_location_name text default null,
  p_location_lat double precision default null,
  p_location_lng double precision default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_event record;
  v_name text;
  v_purpose text;
  v_scope text;
  v_notes text;
  v_loc_name text;
  v_lat double precision;
  v_lng double precision;
  v_ist_date date;
  v_invitees uuid[];
  v_invalid_count int;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  select e.*
  into v_event
  from public.events e
  where e.id = p_event_id
    and e.kind = 'planned'
  for update;

  if not found then
    raise exception 'Event not found.';
  end if;

  if v_event.created_by <> v_uid then
    raise exception 'Only the event creator can edit this event.';
  end if;

  if v_event.cancelled_at is not null then
    raise exception 'This event has been cancelled.';
  end if;

  if now() >= v_event.starts_at then
    raise exception 'Events can only be edited before they start.';
  end if;

  v_name := trim(coalesce(p_name, ''));
  if char_length(v_name) < 1 or char_length(v_name) > 80 then
    raise exception 'Event title must be between 1 and 80 characters.';
  end if;

  v_purpose := lower(trim(coalesce(p_purpose, 'hangout')));
  if v_purpose not in ('hangout', 'outing', 'drinking', 'trip', 'party', 'food', 'sports', 'other') then
    raise exception 'Invalid event purpose.';
  end if;

  if p_starts_at is null then
    raise exception 'Pick an event date and time.';
  end if;

  v_scope := lower(trim(coalesce(p_invite_scope, 'all')));
  if v_scope not in ('all', 'selected') then
    raise exception 'Invite scope must be all or selected.';
  end if;

  v_notes := nullif(trim(coalesce(p_notes, '')), '');
  if v_notes is not null and char_length(v_notes) > 500 then
    raise exception 'Notes must be 500 characters or less.';
  end if;

  v_lat := p_location_lat;
  v_lng := p_location_lng;
  if (v_lat is null) <> (v_lng is null) then
    raise exception 'Location latitude and longitude must both be provided.';
  end if;
  if v_lat is not null and (v_lat < -90 or v_lat > 90 or v_lng < -180 or v_lng > 180) then
    raise exception 'Invalid map coordinates.';
  end if;

  v_loc_name := nullif(trim(coalesce(p_location_name, '')), '');
  if v_loc_name is not null and char_length(v_loc_name) > 200 then
    v_loc_name := left(v_loc_name, 200);
  end if;
  if v_lat is not null and v_loc_name is null then
    v_loc_name := 'Pinned location';
  end if;

  if v_scope = 'all' then
    select coalesce(array_agg(pr.id order by pr.id::text asc), array[]::uuid[])
    into v_invitees
    from public.profiles pr
    where pr.role in ('member', 'admin')
      and pr.is_blocked = false
      and pr.id <> v_uid;
  else
    select coalesce(array_agg(distinct u.uid order by u.uid::text asc), array[]::uuid[])
    into v_invitees
    from unnest(coalesce(p_invited_user_ids, array[]::uuid[])) as u(uid)
    where u.uid is not null
      and u.uid <> v_uid;

    if coalesce(array_length(v_invitees, 1), 0) < 1 then
      raise exception 'Pick at least one friend to invite.';
    end if;

    select count(*)
    into v_invalid_count
    from unnest(v_invitees) as u(uid)
    where not exists (
      select 1
      from public.profiles pr
      where pr.id = u.uid
        and pr.role in ('member', 'admin')
        and pr.is_blocked = false
    );

    if v_invalid_count > 0 then
      raise exception 'Only active members and admins can be invited.';
    end if;
  end if;

  v_ist_date := (p_starts_at at time zone 'Asia/Kolkata')::date;

  update public.events
  set
    name = v_name,
    event_date = v_ist_date,
    purpose = v_purpose,
    starts_at = p_starts_at,
    notes = v_notes,
    location_name = v_loc_name,
    location_lat = v_lat,
    location_lng = v_lng,
    invite_scope = v_scope
  where id = p_event_id;

  -- Preserve existing RSVPs for users who remain invited
  delete from public.event_invites ei
  where ei.event_id = p_event_id
    and not (ei.user_id = any(v_invitees));

  if coalesce(array_length(v_invitees, 1), 0) > 0 then
    insert into public.event_invites (event_id, user_id, rsvp, responded_at)
    select p_event_id, uid, null, null
    from unnest(v_invitees) as uid
    on conflict (event_id, user_id) do nothing;
  end if;

  return p_event_id;
end;
$$;

revoke all on function public.update_planned_event(uuid, text, text, timestamptz, text, uuid[], text, text, double precision, double precision) from public;
grant execute on function public.update_planned_event(uuid, text, text, timestamptz, text, uuid[], text, text, double precision, double precision) to authenticated;

-- 5d. Cancel a planned event (creator only)
create or replace function public.cancel_planned_event(p_event_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_event record;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  select e.*
  into v_event
  from public.events e
  where e.id = p_event_id
    and e.kind = 'planned'
  for update;

  if not found then
    raise exception 'Event not found.';
  end if;

  if v_event.created_by <> v_uid then
    raise exception 'Only the event creator can cancel this event.';
  end if;

  if v_event.cancelled_at is not null then
    raise exception 'This event is already cancelled.';
  end if;

  update public.events
  set cancelled_at = now()
  where id = p_event_id;
end;
$$;

revoke all on function public.cancel_planned_event(uuid) from public;
grant execute on function public.cancel_planned_event(uuid) to authenticated;

-- 5e. Respond attendance (server checks window: starts_at - 30 min <= now() < end of event IST day)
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
  v_window_start timestamptz;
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

  v_window_start := v_event.starts_at - interval '30 minutes';
  v_day_end := (((v_event.starts_at at time zone 'Asia/Kolkata')::date + 1)::timestamp at time zone 'Asia/Kolkata');

  if now() < v_window_start or now() >= v_day_end then
    raise exception 'Attendance window is not open for this event.';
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

-- 5f. Internal wrapper around existing occasion expense-tab creation + idempotent public wrapper
create or replace function public._create_occasion_expense_tab(
  p_name text,
  p_event_date date,
  p_created_by uuid,
  p_participant_ids uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_expense_event_id uuid;
begin
  insert into public.events (name, event_date, created_by, status, kind)
  values (trim(p_name), p_event_date, p_created_by, 'open', 'occasion')
  returning id into v_expense_event_id;

  -- Note: after_event_insert_add_creator already adds p_created_by; add remaining selected people
  insert into public.event_participants (event_id, user_id)
  select v_expense_event_id, uid
  from unnest(coalesce(p_participant_ids, array[]::uuid[])) as uid
  where uid is not null
  on conflict (event_id, user_id) do nothing;

  return v_expense_event_id;
end;
$$;

revoke all on function public._create_occasion_expense_tab(text, date, uuid, uuid[]) from public;

create or replace function public.create_expense_tab_for_event(p_event_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_event record;
  v_participants uuid[];
  v_any_answered boolean;
  v_expense_event_id uuid;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  select e.*
  into v_event
  from public.events e
  where e.id = p_event_id
    and e.kind = 'planned'
  for update;

  if not found then
    raise exception 'Event not found.';
  end if;

  if v_event.created_by <> v_uid then
    raise exception 'Only the event creator can create the expenses tab.';
  end if;

  if v_event.cancelled_at is not null then
    raise exception 'This event has been cancelled.';
  end if;

  -- Idempotent: if already created, return existing expense event ID immediately
  if v_event.expense_event_id is not null and exists (
    select 1
    from public.events ex
    where ex.id = v_event.expense_event_id
      and ex.kind = 'occasion'
  ) then
    return v_event.expense_event_id;
  end if;

  select exists (
    select 1
    from public.event_invites ei
    where ei.event_id = p_event_id
      and ei.rsvp is not null
  )
  into v_any_answered;

  if exists (
    select 1
    from public.event_invites ei
    where ei.event_id = p_event_id
      and ei.rsvp = 'going'
  ) then
    select array_agg(distinct uid order by uid::text asc)
    into v_participants
    from (
      select v_event.created_by as uid
      union
      select ei.user_id as uid
      from public.event_invites ei
      join public.profiles pr on pr.id = ei.user_id
      where ei.event_id = p_event_id
        and ei.rsvp = 'going'
        and pr.is_blocked = false
        and pr.role in ('member', 'admin')
    ) u;
  elsif not v_any_answered then
    select array_agg(distinct uid order by uid::text asc)
    into v_participants
    from (
      select v_event.created_by as uid
      union
      select ei.user_id as uid
      from public.event_invites ei
      join public.profiles pr on pr.id = ei.user_id
      where ei.event_id = p_event_id
        and pr.is_blocked = false
        and pr.role in ('member', 'admin')
    ) u;
  else
    v_participants := array[v_event.created_by];
  end if;

  v_expense_event_id := public._create_occasion_expense_tab(
    v_event.name,
    (v_event.starts_at at time zone 'Asia/Kolkata')::date,
    v_event.created_by,
    v_participants
  );

  update public.events
  set expense_event_id = v_expense_event_id
  where id = p_event_id;

  return v_expense_event_id;
end;
$$;

revoke all on function public.create_expense_tab_for_event(uuid) from public;
grant execute on function public.create_expense_tab_for_event(uuid) to authenticated;

-- 5g. List caller's planned events (strict privacy: creator or invited only)
create or replace function public.get_my_planned_events()
returns table (
  id uuid,
  name text,
  purpose text,
  starts_at timestamptz,
  event_date date,
  notes text,
  location_name text,
  location_lat double precision,
  location_lng double precision,
  invite_scope text,
  cancelled_at timestamptz,
  expense_event_id uuid,
  created_by uuid,
  creator_name text,
  creator_avatar_url text,
  created_at timestamptz,
  my_rsvp text,
  going_count bigint,
  not_going_count bigint,
  no_answer_count bigint,
  total_invited bigint,
  is_expense_participant boolean
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  return query
  select
    ev.id,
    ev.name,
    ev.purpose,
    ev.starts_at,
    ev.event_date,
    ev.notes,
    ev.location_name,
    ev.location_lat,
    ev.location_lng,
    ev.invite_scope,
    ev.cancelled_at,
    ev.expense_event_id,
    ev.created_by,
    coalesce(nullif(trim(cr.display_name), ''), 'KSL Friend') as creator_name,
    cr.avatar_url as creator_avatar_url,
    ev.created_at,
    (
      select ei_me.rsvp
      from public.event_invites ei_me
      where ei_me.event_id = ev.id
        and ei_me.user_id = v_uid
    ) as my_rsvp,
    (
      select count(*)::bigint
      from public.event_invites ei_g
      where ei_g.event_id = ev.id
        and ei_g.rsvp = 'going'
    ) as going_count,
    (
      select count(*)::bigint
      from public.event_invites ei_ng
      where ei_ng.event_id = ev.id
        and ei_ng.rsvp = 'not_going'
    ) as not_going_count,
    (
      select count(*)::bigint
      from public.event_invites ei_na
      where ei_na.event_id = ev.id
        and ei_na.rsvp is null
    ) as no_answer_count,
    (
      select count(*)::bigint
      from public.event_invites ei_all
      where ei_all.event_id = ev.id
    ) as total_invited,
    (
      ev.expense_event_id is not null
      and exists (
        select 1
        from public.event_participants ep
        where ep.event_id = ev.expense_event_id
          and ep.user_id = v_uid
      )
    ) as is_expense_participant
  from public.events ev
  left join public.profiles cr on cr.id = ev.created_by
  where ev.kind = 'planned'
    and (
      ev.created_by = v_uid
      or exists (
        select 1
        from public.event_invites ei_access
        where ei_access.event_id = ev.id
          and ei_access.user_id = v_uid
      )
    )
  order by
    (ev.cancelled_at is not null) asc,
    ev.starts_at asc;
end;
$$;

revoke all on function public.get_my_planned_events() from public;
grant execute on function public.get_my_planned_events() to authenticated;

-- 5h. Detail view for one planned event (creator + invitees + attendance groups)
create or replace function public.get_planned_event_detail(p_event_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_ev record;
  v_invites jsonb;
  v_is_expense_participant boolean;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  if not public.can_view_planned_event(p_event_id) then
    raise exception 'Event not found or you were not invited to this event.';
  end if;

  select
    ev.*,
    coalesce(nullif(trim(cr.display_name), ''), 'KSL Friend') as creator_name,
    cr.avatar_url as creator_avatar_url
  into v_ev
  from public.events ev
  left join public.profiles cr on cr.id = ev.created_by
  where ev.id = p_event_id
    and ev.kind = 'planned';

  if not found then
    raise exception 'Event not found.';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'user_id', ei.user_id,
        'rsvp', ei.rsvp,
        'responded_at', ei.responded_at,
        'display_name', coalesce(nullif(trim(pr.display_name), ''), 'KSL Friend'),
        'avatar_url', pr.avatar_url,
        'role', pr.role
      )
      order by lower(coalesce(pr.display_name, '')) asc, ei.user_id::text asc
    ),
    '[]'::jsonb
  )
  into v_invites
  from public.event_invites ei
  join public.profiles pr on pr.id = ei.user_id
  where ei.event_id = p_event_id;

  v_is_expense_participant := (
    v_ev.expense_event_id is not null
    and exists (
      select 1
      from public.event_participants ep
      where ep.event_id = v_ev.expense_event_id
        and ep.user_id = v_uid
    )
  );

  return jsonb_build_object(
    'event', jsonb_build_object(
      'id', v_ev.id,
      'name', v_ev.name,
      'purpose', v_ev.purpose,
      'starts_at', v_ev.starts_at,
      'event_date', v_ev.event_date,
      'notes', v_ev.notes,
      'location_name', v_ev.location_name,
      'location_lat', v_ev.location_lat,
      'location_lng', v_ev.location_lng,
      'invite_scope', v_ev.invite_scope,
      'cancelled_at', v_ev.cancelled_at,
      'expense_event_id', v_ev.expense_event_id,
      'created_by', v_ev.created_by,
      'creator_name', v_ev.creator_name,
      'creator_avatar_url', v_ev.creator_avatar_url,
      'created_at', v_ev.created_at,
      'is_expense_participant', v_is_expense_participant
    ),
    'invites', v_invites
  );
end;
$$;

revoke all on function public.get_planned_event_detail(uuid) from public;
grant execute on function public.get_planned_event_detail(uuid) to authenticated;

