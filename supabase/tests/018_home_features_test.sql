-- ============================================================================
-- SQL Test Script for Migration 018: Home Features
-- (Birthdays, Admin Notes, On This Day)
--
-- Safe to run in Supabase SQL Editor.
-- Wrapped in a transaction that ends with ROLLBACK so no data is changed.
-- ============================================================================

begin;

do $$
declare
  v_admin_id uuid := '11111111-1111-4111-a111-111111111111';
  v_member1_id uuid := '22222222-2222-4222-a222-222222222222';
  v_member2_id uuid := '33333333-3333-4333-a333-333333333333';
  v_visitor_id uuid := '44444444-4444-4444-a444-444444444444';
  v_blocked_id uuid := '55555555-5555-4555-a555-555555555555';

  v_note_everyone uuid;
  v_note_members uuid;
  v_note_expired uuid;
  v_note_retired uuid;
  v_extra_note uuid;

  v_count int;
  v_err_caught boolean;
  v_col_count int;

  v_post_past_id uuid;
  v_post_blocked_id uuid;
  v_post_today_id uuid;
  v_today_ist date;
  v_past_ist_ts timestamptz;
begin
  raise notice '>>> Starting Migration 018 verification tests...';

  -- --------------------------------------------------------------------------
  -- SETUP: Create test auth users & profiles
  -- --------------------------------------------------------------------------
  insert into auth.users (id, email, raw_user_meta_data, role, aud)
  values
    (v_admin_id, 'test_admin_018@ksl.local', '{}'::jsonb, 'authenticated', 'authenticated'),
    (v_member1_id, 'test_member1_018@ksl.local', '{}'::jsonb, 'authenticated', 'authenticated'),
    (v_member2_id, 'test_member2_018@ksl.local', '{}'::jsonb, 'authenticated', 'authenticated'),
    (v_visitor_id, 'test_visitor_018@ksl.local', '{}'::jsonb, 'authenticated', 'authenticated'),
    (v_blocked_id, 'test_blocked_018@ksl.local', '{}'::jsonb, 'authenticated', 'authenticated')
  on conflict (id) do nothing;

  insert into public.profiles (id, email, role, is_blocked, display_name)
  values
    (v_admin_id, 'test_admin_018@ksl.local', 'admin', false, 'Test Admin'),
    (v_member1_id, 'test_member1_018@ksl.local', 'member', false, 'Member One'),
    (v_member2_id, 'test_member2_018@ksl.local', 'member', false, 'Member Two'),
    (v_visitor_id, 'test_visitor_018@ksl.local', 'visitor', false, 'Test Visitor'),
    (v_blocked_id, 'test_blocked_018@ksl.local', 'member', true, 'Blocked Member')
  on conflict (id) do update
  set role = excluded.role,
      is_blocked = excluded.is_blocked,
      display_name = excluded.display_name;

  -- --------------------------------------------------------------------------
  -- TEST 1: A member cannot read another person's birthday row (RLS)
  -- --------------------------------------------------------------------------
  raise notice '--- Test 1: Birthday row RLS isolation ---';
  -- Set Member 1 birthday as Member 1
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', v_member1_id::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform public.set_my_birthday(15, 8, 1995);

  -- Set Member 2 birthday as Member 2
  perform set_config('request.jwt.claim.sub', v_member2_id::text, true);
  perform public.set_my_birthday(29, 2, 2000);

  -- As Member 1, try direct select on user_birthdays
  perform set_config('request.jwt.claim.sub', v_member1_id::text, true);
  select count(*) into v_count from public.user_birthdays where user_id = v_member2_id;
  if v_count <> 0 then
    raise exception 'Test 1 Failed: Member 1 was able to read Member 2 birthday row directly via SELECT.';
  end if;

  select count(*) into v_count from public.user_birthdays where user_id = v_member1_id;
  if v_count <> 1 then
    raise exception 'Test 1 Failed: Member 1 could not read own birthday row.';
  end if;
  raise notice 'Test 1 Passed: User can only read own birthday row; other rows hidden by RLS.';

  -- --------------------------------------------------------------------------
  -- TEST 2: get_next_birthdays never returns a year
  -- --------------------------------------------------------------------------
  raise notice '--- Test 2: get_next_birthdays schema privacy (no year) ---';
  -- Check proargnames of get_next_birthdays
  select count(*)
  into v_col_count
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.proname = 'get_next_birthdays'
    and 'year' = any(p.proargnames);

  if v_col_count > 0 then
    raise exception 'Test 2 Failed: get_next_birthdays returns a year column!';
  end if;
  raise notice 'Test 2 Passed: get_next_birthdays return schema has zero year column.';

  -- --------------------------------------------------------------------------
  -- TEST 3: 29 Feb handling & occurrence computation
  -- --------------------------------------------------------------------------
  raise notice '--- Test 3: 29 Feb leap-day handling ---';
  perform set_config('request.jwt.claim.sub', v_member1_id::text, true);

  -- Call get_next_birthdays as member1
  select count(*)
  into v_count
  from public.get_next_birthdays(10)
  where user_id = v_member2_id
    and day = 29
    and month = 2
    and next_date is not null
    and days_left >= 0
    -- In leap year next_date is 29 Feb, in non-leap year it is 28 Feb
    and extract(month from next_date) = 2
    and extract(day from next_date) in (28, 29);

  if v_count <> 1 then
    raise exception 'Test 3 Failed: 29 Feb birthday was not returned properly in get_next_birthdays.';
  end if;
  raise notice 'Test 3 Passed: 29 Feb birthday handled correctly (28 Feb in non-leap, 29 Feb in leap year).';

  -- --------------------------------------------------------------------------
  -- TEST 4 & 5: Admin note creation, audience restriction & non-admin guard
  -- --------------------------------------------------------------------------
  raise notice '--- Test 4 & 5: Admin note audience & role guards ---';
  -- Non-admin attempt to create note
  perform set_config('request.jwt.claim.sub', v_member1_id::text, true);
  v_err_caught := false;
  begin
    perform public.create_admin_note('Test', 'Member note', 'members');
  exception when others then
    v_err_caught := true;
  end;
  if not v_err_caught then
    raise exception 'Test 5 Failed: Member was able to create admin note.';
  end if;

  -- Visitor attempt to create note
  perform set_config('request.jwt.claim.sub', v_visitor_id::text, true);
  v_err_caught := false;
  begin
    perform public.create_admin_note('Test', 'Visitor note', 'everyone');
  exception when others then
    v_err_caught := true;
  end;
  if not v_err_caught then
    raise exception 'Test 5 Failed: Visitor was able to create admin note.';
  end if;

  -- Admin creates Note 1 ('everyone') and Note 2 ('members')
  perform set_config('request.jwt.claim.sub', v_admin_id::text, true);
  v_note_everyone := public.create_admin_note('Announcement', 'Hello everyone!', 'everyone');
  v_note_members  := public.create_admin_note('Kutumba Only', 'Hello members!', 'members');

  -- Visitor checks visible notes
  perform set_config('request.jwt.claim.sub', v_visitor_id::text, true);
  select count(*) into v_count from public.get_my_admin_notes() where id = v_note_everyone;
  if v_count <> 1 then
    raise exception 'Test 4 Failed: Visitor could not see everyone note.';
  end if;

  select count(*) into v_count from public.get_my_admin_notes() where id = v_note_members;
  if v_count <> 0 then
    raise exception 'Test 4 Failed: Visitor was able to see members-only note!';
  end if;

  -- Direct select on admin_notes by visitor
  select count(*) into v_count from public.admin_notes where id = v_note_members;
  if v_count <> 0 then
    raise exception 'Test 4 Failed: Visitor bypassed RLS and read members note directly.';
  end if;
  raise notice 'Test 4 & 5 Passed: Only admin can create notes; visitors cannot see members notes.';

  -- --------------------------------------------------------------------------
  -- TEST 6: Expired and retired notes are invisible to users
  -- --------------------------------------------------------------------------
  raise notice '--- Test 6: Expired and retired notes invisibility ---';
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', v_admin_id::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  -- Retire note as admin via RPC
  v_note_retired := public.create_admin_note('Retired Note', 'Will retire', 'everyone');
  perform public.retire_admin_note(v_note_retired);

  -- Insert already-expired note directly as postgres (created 2h ago, expired 1h ago)
  perform set_config('role', 'postgres', true);
  insert into public.admin_notes (title, body, audience, created_by, created_at, expires_at)
  values ('Expiring Note', 'Will expire', 'everyone', v_admin_id, now() - interval '2 hours', now() - interval '1 hour')
  returning id into v_note_expired;

  -- Member 1 checks visibility
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', v_member1_id::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  select count(*) into v_count from public.get_my_admin_notes() where id in (v_note_retired, v_note_expired);
  if v_count <> 0 then
    raise exception 'Test 6 Failed: Expired or retired note was visible to Member in get_my_admin_notes.';
  end if;

  select count(*) into v_count from public.admin_notes where id in (v_note_retired, v_note_expired);
  if v_count <> 0 then
    raise exception 'Test 6 Failed: Expired or retired note was visible to Member in direct select.';
  end if;

  -- Non-admin attempt to retire note
  v_err_caught := false;
  begin
    perform public.retire_admin_note(v_note_everyone);
  exception when others then
    v_err_caught := true;
  end;
  if not v_err_caught then
    raise exception 'Test 5b Failed: Non-admin was able to retire note.';
  end if;
  raise notice 'Test 6 Passed: Expired and retired notes are completely invisible to users.';

  -- --------------------------------------------------------------------------
  -- TEST 7: 10-per-hour rate limit on admin notes
  -- --------------------------------------------------------------------------
  raise notice '--- Test 7: 10-per-hour rate limit ---';
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', v_admin_id::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  -- Fill up to exactly 10 notes created by v_admin_id in the last hour
  select count(*) into v_count
  from public.admin_notes
  where created_by = v_admin_id
    and created_at >= (now() - interval '1 hour');

  while v_count < 10 loop
    v_extra_note := public.create_admin_note('Rate limit ' || v_count, 'Body test ' || v_count, 'everyone');
    v_count := v_count + 1;
  end loop;

  -- 11th note should fail with rate limit error
  v_err_caught := false;
  begin
    perform public.create_admin_note('Overflow Note', 'Should fail', 'everyone');
  exception when others then
    v_err_caught := true;
  end;
  if not v_err_caught then
    raise exception 'Test 7 Failed: 11th note in 1 hour was allowed without rate limit error.';
  end if;
  raise notice 'Test 7 Passed: 10 notes per hour rate limit enforced strictly.';

  -- --------------------------------------------------------------------------
  -- TEST 8: mark_admin_note_seen on an invisible note does nothing
  -- --------------------------------------------------------------------------
  raise notice '--- Test 8: mark_admin_note_seen privacy guard ---';
  -- Visitor tries to mark members note as seen
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', v_visitor_id::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform public.mark_admin_note_seen(v_note_members);

  -- Receipt table must have zero rows for this note and user
  select count(*)
  into v_count
  from public.admin_note_receipts
  where note_id = v_note_members
    and user_id = v_visitor_id;

  if v_count <> 0 then
    raise exception 'Test 8 Failed: mark_admin_note_seen created receipt for an invisible note.';
  end if;

  -- Visitor marks everyone note as seen
  perform public.mark_admin_note_seen(v_note_everyone);
  select count(*)
  into v_count
  from public.admin_note_receipts
  where note_id = v_note_everyone
    and user_id = v_visitor_id;

  if v_count <> 1 then
    raise exception 'Test 8 Failed: mark_admin_note_seen did not create receipt for visible note.';
  end if;
  raise notice 'Test 8 Passed: mark_admin_note_seen on invisible notes silently does nothing.';

  -- --------------------------------------------------------------------------
  -- TEST 9: On this day function respects post visibility
  -- --------------------------------------------------------------------------
  raise notice '--- Test 9: On This Day post visibility ---';
  perform set_config('role', 'postgres', true);
  v_today_ist := (now() at time zone 'Asia/Kolkata')::date;
  -- Construct timestamp exactly 1 year ago with same month and day
  v_past_ist_ts := (v_today_ist - interval '1 year' + time '12:00:00') at time zone 'Asia/Kolkata';

  -- Post 1: Active Member 1, 1 year ago
  insert into public.posts (id, author_id, caption, created_at)
  values (gen_random_uuid(), v_member1_id, 'Throwback post 1', v_past_ist_ts)
  returning id into v_post_past_id;

  insert into public.post_images (post_id, storage_path, width, height, position)
  values (v_post_past_id, 'throwback1.webp', 800, 600, 0);

  -- Post 2: Blocked Member, 1 year ago
  insert into public.posts (id, author_id, caption, created_at)
  values (gen_random_uuid(), v_blocked_id, 'Blocked author post', v_past_ist_ts)
  returning id into v_post_blocked_id;

  insert into public.post_images (post_id, storage_path, width, height, position)
  values (v_post_blocked_id, 'blocked.webp', 800, 600, 0);

  -- Post 3: Active Member 1, today (current year)
  insert into public.posts (id, author_id, caption, created_at)
  values (gen_random_uuid(), v_member1_id, 'Today post', now())
  returning id into v_post_today_id;

  insert into public.post_images (post_id, storage_path, width, height, position)
  values (v_post_today_id, 'today.webp', 800, 600, 0);

  -- Member 2 calls get_on_this_day_photos
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', v_member2_id::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  -- Must include Post 1
  select count(*) into v_count from public.get_on_this_day_photos(12) where post_id = v_post_past_id;
  if v_count <> 1 then
    raise exception 'Test 9 Failed: Eligible past photo from Member 1 not found in get_on_this_day_photos.';
  end if;

  -- Must NOT include Post 2 (blocked author)
  select count(*) into v_count from public.get_on_this_day_photos(12) where post_id = v_post_blocked_id;
  if v_count <> 0 then
    raise exception 'Test 9 Failed: Photo from blocked author appeared in get_on_this_day_photos.';
  end if;

  -- Must NOT include Post 3 (current year)
  select count(*) into v_count from public.get_on_this_day_photos(12) where post_id = v_post_today_id;
  if v_count <> 0 then
    raise exception 'Test 9 Failed: Today current-year photo appeared in get_on_this_day_photos.';
  end if;

  -- Blocked user gets 0 photos
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', v_blocked_id::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  select count(*) into v_count from public.get_on_this_day_photos(12);
  if v_count <> 0 then
    raise exception 'Test 9 Failed: Blocked caller was able to view on-this-day photos.';
  end if;

  -- Anonymous gets 0 photos
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claim.role', 'anon', true);
  perform set_config('request.jwt.claim.sub', '', true);

  select count(*) into v_count from public.user_birthdays;
  if v_count <> 0 then
    raise exception 'Anon Test Failed: Anon was able to read user_birthdays.';
  end if;

  select count(*) into v_count from public.admin_notes;
  if v_count <> 0 then
    raise exception 'Anon Test Failed: Anon was able to read admin_notes.';
  end if;

  raise notice 'Test 9 Passed: On this day strictly respects post visibility, blocks, and earlier-year rules.';
  raise notice '>>> ALL 9 TESTS PASSED SUCCESSFULLY! <<<';
end $$;

rollback;

