-- ============================================================================
-- Test 029: Unlock Event Attendance Verification
-- ============================================================================
-- Tests:
--   1. Inserts planned event starting in 24 hours (event_date = current_date + 1).
--   2. Verifies respond_attendance succeeds outside the old 30-min window.
--   3. Verifies switching RSVP between 'going' and 'not_going' works cleanly.
--   4. Cleans up test data safely.
-- ============================================================================

do $$
declare
  v_host_id uuid;
  v_guest_id uuid;
  v_event_id uuid;
  v_res jsonb;
  v_invite record;
  v_invalid_caught boolean := false;
begin
  -- 1. Identify two active member/admin profiles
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

  -- 2. Create planned event starting tomorrow (24 hours in the future)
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
    current_date + 1,
    now() + interval '24 hours',
    v_host_id
  ) returning id into v_event_id;

  -- 3. Invite the guest
  insert into public.event_invites (
    event_id,
    user_id
  ) values (
    v_event_id,
    v_guest_id
  );

  -- 4. Set security context to guest
  perform set_config('request.jwt.claim.sub', v_guest_id::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  -- 5. RSVP 'going' (works 24 hours in advance; previously failed with 'window is not open')
  v_res := public.respond_attendance(v_event_id, 'going');
  assert v_res->>'rsvp' = 'going', 'Expected RSVP to be going';

  select * into v_invite
  from public.event_invites
  where event_id = v_event_id
    and user_id = v_guest_id;
  assert v_invite.rsvp = 'going', 'Expected invite record to have rsvp = going';
  assert v_invite.responded_at is not null, 'Expected responded_at to be set';

  -- 6. Switch answer to 'not_going'
  v_res := public.respond_attendance(v_event_id, 'not_going');
  assert v_res->>'rsvp' = 'not_going', 'Expected RSVP to be not_going';

  select * into v_invite
  from public.event_invites
  where event_id = v_event_id
    and user_id = v_guest_id;
  assert v_invite.rsvp = 'not_going', 'Expected invite record to have rsvp = not_going';

  -- 7. Reject invalid RSVP value
  begin
    perform public.respond_attendance(v_event_id, 'maybe');
  exception when others then
    v_invalid_caught := true;
  end;
  assert v_invalid_caught, 'Expected invalid RSVP to throw an exception';

  -- 8. Clean up test data
  delete from public.event_invites where event_id = v_event_id;
  delete from public.events where id = v_event_id;

  raise notice 'Test 029: Unlock event attendance verified successfully!';
end;
$$;
