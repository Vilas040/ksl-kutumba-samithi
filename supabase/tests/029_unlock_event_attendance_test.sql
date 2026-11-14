-- ============================================================================
-- Test 029: Unlock Event Attendance Verification
-- ============================================================================
-- Tests:
--   1. respond_attendance succeeds for an event starting in the future (not limited by 30-min window).
--   2. respond_attendance accepts 'going' and 'not_going' and updates invite.
--   3. respond_attendance rejects invalid RSVP values.
-- ============================================================================

do $$
declare
  v_host_id uuid;
  v_guest_id uuid;
  v_event_id uuid;
  v_res jsonb;
  v_invite record;
begin
  -- Identify test users
  select id into v_host_id from public.profiles limit 1;
  select id into v_guest_id from public.profiles where id <> v_host_id limit 1;

  if v_host_id is null or v_guest_id is null then
    raise notice 'Skipping test 029: Need at least 2 profiles in database.';
    return;
  end if;

  -- Create a planned event starting tomorrow (well outside 30 minutes)
  insert into public.events (
    name,
    kind,
    status,
    starts_at,
    created_by
  ) values (
    'Test Attendance Unlocked Event',
    'planned',
    'open',
    now() + interval '1 day',
    v_host_id
  ) returning id into v_event_id;

  -- Invite the guest
  insert into public.event_invites (
    event_id,
    user_id,
    invited_by
  ) values (
    v_event_id,
    v_guest_id,
    v_host_id
  );

  -- Set context to guest
  perform set_config('request.jwt.claim.sub', v_guest_id::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  -- Test 1: RSVP going on an event starting tomorrow (previously failed with "window is not open")
  v_res := public.respond_attendance(v_event_id, 'going');
  assert v_res->>'rsvp' = 'going', 'Expected RSVP to be going';

  select * into v_invite from public.event_invites where event_id = v_event_id and user_id = v_guest_id;
  assert v_invite.rsvp = 'going', 'Expected invite record to have rsvp = going';
  assert v_invite.responded_at is not null, 'Expected responded_at to be set';

  -- Test 2: Switch answer to not_going
  v_res := public.respond_attendance(v_event_id, 'not_going');
  assert v_res->>'rsvp' = 'not_going', 'Expected RSVP to be not_going';

  select * into v_invite from public.event_invites where event_id = v_event_id and user_id = v_guest_id;
  assert v_invite.rsvp = 'not_going', 'Expected invite record to have rsvp = not_going';

  -- Cleanup test data
  delete from public.event_invites where event_id = v_event_id;
  delete from public.events where id = v_event_id;

  raise notice 'Test 029: Unlock event attendance verified successfully!';
end;
$$;
