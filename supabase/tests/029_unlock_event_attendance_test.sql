-- ============================================================================
-- Test 029: Unlock Event Attendance Verification
-- ============================================================================
-- Tests:
--   1. clean_event_on_insert trigger auto-derives event_date from starts_at if omitted.
--   2. respond_attendance succeeds for an event starting in the future (not limited by 30-min window).
--   3. respond_attendance accepts 'going' and 'not_going' and updates event_invites properly.
--   4. respond_attendance rejects invalid RSVP values.
-- ============================================================================

do $$
declare
  v_host_id uuid;
  v_guest_id uuid;
  v_event_id uuid;
  v_trigger_test_id uuid;
  v_starts_at timestamptz;
  v_event_date date;
  v_res jsonb;
  v_invite record;
  v_invalid_caught boolean := false;
begin
  -- Identify active test users
  select id into v_host_id
  from public.profiles
  where role in ('member', 'admin')
    and not coalesce(is_blocked, false)
  limit 1;

  select id into v_guest_id
  from public.profiles
  where role in ('member', 'admin')
    and not coalesce(is_blocked, false)
    and id <> v_host_id
  limit 1;

  if v_host_id is null or v_guest_id is null then
    raise notice 'Skipping test 029: Need at least 2 active member/admin profiles in database.';
    return;
  end if;

  -- Test 1: Verify before_event_insert_clean auto-populates event_date from starts_at
  insert into public.events (
    name,
    kind,
    status,
    starts_at,
    created_by
  ) values (
    'Test Trigger Auto Event Date',
    'planned',
    'open',
    now() + interval '2 days',
    v_host_id
  ) returning id into v_trigger_test_id;

  assert (select event_date from public.events where id = v_trigger_test_id) is not null,
    'Expected clean_event_on_insert trigger to auto-populate event_date from starts_at';

  delete from public.events where id = v_trigger_test_id;

  -- Test 2: Create a planned event starting tomorrow (well outside 30 minutes)
  v_starts_at := now() + interval '1 day';
  v_event_date := (v_starts_at at time zone 'Asia/Kolkata')::date;

  insert into public.events (
    name,
    kind,
    status,
    event_date,
    starts_at,
    created_by
  ) values (
    'Test Attendance Unlocked Event',
    'planned',
    'open',
    v_event_date,
    v_starts_at,
    v_host_id
  ) returning id into v_event_id;

  -- Invite the guest (event_invites columns: event_id, user_id)
  insert into public.event_invites (
    event_id,
    user_id
  ) values (
    v_event_id,
    v_guest_id
  );

  -- Set context to guest
  perform set_config('request.jwt.claim.sub', v_guest_id::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  -- Test 3: RSVP going on an event starting tomorrow (previously failed with "window is not open")
  v_res := public.respond_attendance(v_event_id, 'going');
  assert v_res->>'rsvp' = 'going', 'Expected RSVP to be going';

  select * into v_invite from public.event_invites where event_id = v_event_id and user_id = v_guest_id;
  assert v_invite.rsvp = 'going', 'Expected invite record to have rsvp = going';
  assert v_invite.responded_at is not null, 'Expected responded_at to be set';

  -- Test 4: Switch answer to not_going
  v_res := public.respond_attendance(v_event_id, 'not_going');
  assert v_res->>'rsvp' = 'not_going', 'Expected RSVP to be not_going';

  select * into v_invite from public.event_invites where event_id = v_event_id and user_id = v_guest_id;
  assert v_invite.rsvp = 'not_going', 'Expected invite record to have rsvp = not_going';

  -- Test 5: Reject invalid RSVP value
  begin
    perform public.respond_attendance(v_event_id, 'maybe');
  exception when others then
    v_invalid_caught := true;
  end;
  assert v_invalid_caught, 'Expected invalid RSVP to throw an exception';

  -- Cleanup test data
  delete from public.event_invites where event_id = v_event_id;
  delete from public.events where id = v_event_id;

  raise notice 'Test 029: Unlock event attendance verified successfully!';
end;
$$;
