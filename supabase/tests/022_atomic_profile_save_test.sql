-- ============================================================================
-- SQL Test Script: Atomic Profile Save & Unified UPI ID Rules (Migration 022)
--
-- Safe to run in Supabase SQL Editor.
-- Wrapped in a transaction that ends with ROLLBACK so no data is changed.
--
-- Verifies:
-- 1. Save function is atomic: valid name with invalid UPI ID aborts and changes nothing.
-- 2. It only writes the caller's own rows.
-- 3. A visitor cannot save contact fields (refused).
-- 4. Blocked and anonymous users are refused.
-- 5. Clearing UPI ID or phone stores null.
-- 6. Check constraint rejects an invalid value inserted directly.
-- 7. Direct writes to profile_contacts by an authenticated user now fail (RLS/privileges).
-- 8. get_member_contact still returns the UPI ID when switch is ON and null when OFF.
-- ============================================================================

begin;

-- Apply Migration 022 objects inside this transaction so tests run cleanly
-- 1. Update check constraint
alter table public.profile_contacts
  drop constraint if exists profile_contacts_upi_id_check;

alter table public.profile_contacts
  add constraint profile_contacts_upi_id_check
  check (
    upi_id is null or (
      upi_id <> '' and
      upi_id ~ '^[a-zA-Z0-9._-]{2,255}@[a-zA-Z][a-zA-Z0-9._-]{1,63}$'
    )
  );

-- 2. Create save_my_profile RPC
create or replace function public.save_my_profile(
  p_display_name text,
  p_bio text default null,
  p_phone_e164 text default null,
  p_show_phone boolean default false,
  p_upi_id text default null,
  p_show_upi boolean default false,
  p_avatar_url text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_role text;
  v_clean_name text;
  v_clean_bio text;
  v_clean_phone text;
  v_show_phone boolean;
  v_clean_upi text;
  v_show_upi boolean;
  v_final_avatar text;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  v_role := public.get_my_role();
  if v_role is null or v_role not in ('visitor', 'member', 'admin') then
    raise exception 'Blocked or unauthorized users cannot save profile.';
  end if;

  -- 1. Validate display name
  v_clean_name := trim(coalesce(p_display_name, ''));
  if char_length(v_clean_name) < 2 or char_length(v_clean_name) > 40 then
    raise exception 'Display name must be between 2 and 40 characters.';
  end if;

  -- 2. Validate bio
  v_clean_bio := nullif(trim(coalesce(p_bio, '')), '');
  if v_clean_bio is not null and char_length(v_clean_bio) > 300 then
    raise exception 'Bio must be 300 characters or fewer.';
  end if;

  -- 3. Contact validation based on role
  if v_role = 'visitor' then
    if p_phone_e164 is not null or p_upi_id is not null then
      raise exception 'Visitors cannot set contact details.';
    end if;
    v_clean_phone := null;
    v_show_phone := false;
    v_clean_upi := null;
    v_show_upi := false;
  else
    -- Phone validation
    v_clean_phone := nullif(trim(coalesce(p_phone_e164, '')), '');
    if v_clean_phone is not null then
      if not (v_clean_phone ~ '^\+[1-9][0-9]{7,14}$') then
        raise exception 'Enter a valid phone number (8 to 15 digits total with country code).';
      end if;
    end if;
    v_show_phone := coalesce(p_show_phone, false);

    -- UPI ID normalization & validation
    if p_upi_id is not null then
      v_clean_upi := lower(trim(
        regexp_replace(
          regexp_replace(p_upi_id, E'[\u00A0\u202F\u2007\u2000-\u200A]', ' ', 'g'),
          E'[\u200B-\u200D\u2060\uFEFF\u00AD\x01-\x1F\x7F]', '', 'g'
        )
      ));
      if v_clean_upi = '' then
        v_clean_upi := null;
      end if;
    else
      v_clean_upi := null;
    end if;

    if v_clean_upi is not null then
      if not (v_clean_upi ~ '^[a-zA-Z0-9._-]{2,255}@[a-zA-Z][a-zA-Z0-9._-]{1,63}$') then
        raise exception 'Enter a valid UPI ID (for example: name@okaxis or 9876543210@ybl).';
      end if;
    end if;
    v_show_upi := coalesce(p_show_upi, false);
  end if;

  -- 4. Atomic writes: profiles table
  update public.profiles
  set
    display_name = v_clean_name,
    bio = v_clean_bio,
    avatar_url = coalesce(p_avatar_url, avatar_url)
  where id = v_uid
  returning avatar_url into v_final_avatar;

  -- 5. Atomic writes: profile_contacts table (members/admins only)
  if v_role in ('member', 'admin') then
    insert into public.profile_contacts (
      user_id,
      phone_e164,
      show_phone,
      upi_id,
      show_upi,
      updated_at
    )
    values (
      v_uid,
      v_clean_phone,
      v_show_phone,
      v_clean_upi,
      v_show_upi,
      now()
    )
    on conflict (user_id) do update
    set
      phone_e164 = excluded.phone_e164,
      show_phone = excluded.show_phone,
      upi_id = excluded.upi_id,
      show_upi = excluded.show_upi,
      updated_at = now();
  end if;

  -- 6. Return saved payload
  return jsonb_build_object(
    'display_name', v_clean_name,
    'bio', v_clean_bio,
    'avatar_url', v_final_avatar,
    'phone_e164', v_clean_phone,
    'show_phone', v_show_phone,
    'upi_id', v_clean_upi,
    'show_upi', v_show_upi
  );
end;
$$;

revoke all on function public.save_my_profile(text, text, text, boolean, text, boolean, text) from public;
grant execute on function public.save_my_profile(text, text, text, boolean, text, boolean, text) to authenticated;

-- 3. Drop direct write access on profile_contacts
drop policy if exists "Members can insert own contacts" on public.profile_contacts;
drop policy if exists "Members can update own contacts" on public.profile_contacts;
drop policy if exists "Members can delete own contacts" on public.profile_contacts;

revoke insert, update, delete on public.profile_contacts from authenticated;
revoke insert, update, delete on public.profile_contacts from anon;

-- Run Tests inside DO block
do $$
declare
  v_member1 uuid := '11111111-1111-4111-c111-111111111111';
  v_member2 uuid := '22222222-2222-4222-c222-222222222222';
  v_visitor uuid := '33333333-3333-4333-c333-333333333333';
  v_blocked uuid := '44444444-4444-4444-c444-444444444444';

  v_res jsonb;
  v_name text;
  v_upi text;
  v_phone text;
  v_caught boolean;
  v_count int;
begin
  raise notice '>>> Starting Migration 022 Atomic Profile Save Tests...';

  -- Setup users
  insert into auth.users (id, email, raw_user_meta_data, role, aud)
  values
    (v_member1, 'member1_022@ksl.local', '{}'::jsonb, 'authenticated', 'authenticated'),
    (v_member2, 'member2_022@ksl.local', '{}'::jsonb, 'authenticated', 'authenticated'),
    (v_visitor, 'visitor_022@ksl.local', '{}'::jsonb, 'authenticated', 'authenticated'),
    (v_blocked, 'blocked_022@ksl.local', '{}'::jsonb, 'authenticated', 'authenticated')
  on conflict (id) do nothing;

  insert into public.profiles (id, email, role, is_blocked, display_name, bio)
  values
    (v_member1, 'member1_022@ksl.local', 'member', false, 'Original Name', 'Original Bio'),
    (v_member2, 'member2_022@ksl.local', 'member', false, 'Member Two', 'Bio Two'),
    (v_visitor, 'visitor_022@ksl.local', 'visitor', false, 'Visitor User', 'Visitor Bio'),
    (v_blocked, 'blocked_022@ksl.local', 'member', true, 'Blocked Member', 'Blocked Bio')
  on conflict (id) do update
  set role = excluded.role, is_blocked = excluded.is_blocked, display_name = excluded.display_name, bio = excluded.bio;

  -- --------------------------------------------------------------------------
  -- TEST 1: Atomicity - Valid name with invalid UPI ID changes NOTHING
  -- --------------------------------------------------------------------------
  raise notice '--- Test 1: Atomic Rollback on Invalid Input ---';
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', v_member1::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  v_caught := false;
  begin
    perform public.save_my_profile(
      'Brand New Name',
      'Brand New Bio',
      '+919876543210',
      true,
      'invalid upi with spaces@okaxis', -- Invalid UPI ID
      true,
      null
    );
  exception when others then
    v_caught := true;
  end;

  assert v_caught = true, 'FAILED Test 1: Expected save_my_profile to throw on invalid UPI ID!';

  -- Confirm profiles table was NOT updated (transaction rolled back)
  select display_name, bio into v_name, v_upi from public.profiles where id = v_member1;
  assert v_name = 'Original Name' and v_upi = 'Original Bio',
    format('FAILED Test 1: Profiles table was modified despite error! name = %s', v_name);

  -- Confirm profile_contacts has no row
  select count(*) into v_count from public.profile_contacts where user_id = v_member1;
  assert v_count = 0, 'FAILED Test 1: profile_contacts row was inserted despite error!';
  raise notice 'PASS: save_my_profile is strictly atomic.';

  -- --------------------------------------------------------------------------
  -- TEST 2: Successful save writes caller row and returns payload
  -- --------------------------------------------------------------------------
  raise notice '--- Test 2: Successful save writes caller row ---';
  v_res := public.save_my_profile(
    'Vilas Rao',
    'Chai & Code',
    '+919876543210',
    true,
    '  VILAS@AXISBANK1  ', -- Upper + spaces + digit in handle
    true,
    null
  );

  assert (v_res ->> 'display_name') = 'Vilas Rao', 'FAILED Test 2: display_name in return payload';
  assert (v_res ->> 'upi_id') = 'vilas@axisbank1', format('FAILED Test 2: upi_id was not normalized to lowercase! Got %s', v_res ->> 'upi_id');
  assert (v_res ->> 'show_upi') = 'true', 'FAILED Test 2: show_upi flag';

  -- Verify in database
  select upi_id into v_upi from public.profile_contacts where user_id = v_member1;
  assert v_upi = 'vilas@axisbank1', format('FAILED Test 2: DB upi_id = %s', v_upi);
  raise notice 'PASS: Successful save normalizes UPI ID and updates database.';

  -- --------------------------------------------------------------------------
  -- TEST 3: Caller cannot modify another user's rows
  -- --------------------------------------------------------------------------
  raise notice '--- Test 3: Isolation check ---';
  select display_name into v_name from public.profiles where id = v_member2;
  assert v_name = 'Member Two', 'FAILED Test 3: Member 2 profile was affected!';
  raise notice 'PASS: Function writes only the caller own rows.';

  -- --------------------------------------------------------------------------
  -- TEST 4: Visitor cannot save contact fields
  -- --------------------------------------------------------------------------
  raise notice '--- Test 4: Visitor contact restrictions ---';
  perform set_config('request.jwt.claim.sub', v_visitor::text, true);

  -- Visitor saving name & bio only: SUCCEEDS
  v_res := public.save_my_profile('Visitor Name', 'Visitor Bio 2', null, false, null, false, null);
  assert (v_res ->> 'display_name') = 'Visitor Name', 'FAILED Test 4: Visitor failed to save name/bio';

  -- Visitor attempting to set UPI ID: THROWS
  v_caught := false;
  begin
    perform public.save_my_profile('Visitor Name', 'Visitor Bio', null, false, 'visitor@okaxis', true, null);
  exception when others then
    v_caught := true;
  end;
  assert v_caught = true, 'FAILED Test 4: Visitor was allowed to set UPI ID!';
  raise notice 'PASS: Visitors can only edit basic profile fields, contact details are refused.';

  -- --------------------------------------------------------------------------
  -- TEST 5: Blocked and anonymous users are refused
  -- --------------------------------------------------------------------------
  raise notice '--- Test 5: Blocked & Anonymous users refused ---';
  -- Blocked
  perform set_config('request.jwt.claim.sub', v_blocked::text, true);
  v_caught := false;
  begin
    perform public.save_my_profile('Hacker', 'Bio', null, false, null, false, null);
  exception when others then
    v_caught := true;
  end;
  assert v_caught = true, 'FAILED Test 5: Blocked user was not refused!';

  -- Anonymous
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claim.role', 'anon', true);
  v_caught := false;
  begin
    perform public.save_my_profile('Anon', 'Bio', null, false, null, false, null);
  exception when others then
    v_caught := true;
  end;
  assert v_caught = true, 'FAILED Test 5: Anon caller was not refused!';
  raise notice 'PASS: Blocked and anonymous callers are refused.';

  -- --------------------------------------------------------------------------
  -- TEST 6: Clearing stores null
  -- --------------------------------------------------------------------------
  raise notice '--- Test 6: Clearing stores null ---';
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', v_member1::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  v_res := public.save_my_profile('Vilas Rao', 'Chai & Code', null, false, '', false, null);
  assert (v_res ->> 'upi_id') is null, format('FAILED Test 6: Expected null, got %s', v_res ->> 'upi_id');

  select upi_id into v_upi from public.profile_contacts where user_id = v_member1;
  assert v_upi is null, format('FAILED Test 6: DB upi_id is not null! Got %s', v_upi);
  raise notice 'PASS: Clearing UPI ID stores null.';

  -- --------------------------------------------------------------------------
  -- TEST 7a: Direct writes to profile_contacts by authenticated user FAIL
  -- --------------------------------------------------------------------------
  raise notice '--- Test 7a: Direct write by authenticated user is blocked ---';
  v_caught := false;
  begin
    insert into public.profile_contacts (user_id, upi_id)
    values (v_member2, 'user@okaxis');
  exception when insufficient_privilege then
    v_caught := true;
  end;
  assert v_caught = true, 'FAILED Test 7a: Direct write to profile_contacts was not blocked!';
  raise notice 'PASS: Direct write by authenticated user is blocked by revoked privileges.';

  -- --------------------------------------------------------------------------
  -- TEST 7b: Check constraint rejects invalid direct inserts (as table owner)
  -- --------------------------------------------------------------------------
  raise notice '--- Test 7b: Check constraint validation ---';
  -- Temporarily switch to postgres role to test table check constraint directly
  perform set_config('role', 'postgres', true);

  v_caught := false;
  begin
    -- Handle starting with digit is invalid
    insert into public.profile_contacts (user_id, upi_id)
    values (v_member2, 'user@1axis');
  exception when check_violation then
    v_caught := true;
  end;
  assert v_caught = true, 'FAILED Test 7b: Check constraint allowed handle starting with digit!';

  -- Invalid pattern with multiple @ is rejected by check constraint
  v_caught := false;
  begin
    insert into public.profile_contacts (user_id, upi_id)
    values (v_member2, 'user@@okaxis');
  exception when check_violation then
    v_caught := true;
  end;
  assert v_caught = true, 'FAILED Test 7b: Check constraint allowed double @!';

  -- Empty string is automatically converted to NULL by trigger (never stored as empty string)
  insert into public.profile_contacts (user_id, upi_id)
  values (v_member2, '')
  on conflict (user_id) do update set upi_id = excluded.upi_id;

  select upi_id into v_upi from public.profile_contacts where user_id = v_member2;
  assert v_upi is null, 'FAILED Test 7b: Trigger failed to convert empty string to NULL!';

  raise notice 'PASS: Check constraint and trigger reject invalid values and convert empty string to NULL.';

  -- Return to authenticated role for Test 8
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', v_member1::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  -- --------------------------------------------------------------------------
  -- TEST 8: get_member_contact respects switch ON vs OFF
  -- --------------------------------------------------------------------------
  raise notice '--- Test 8: get_member_contact switch verification ---';
  -- Set Member 1 with show_upi = true
  perform public.save_my_profile('Vilas Rao', 'Bio', '+919876543210', true, 'vilas@okaxis', true, null);

  -- Member 2 reads Member 1 contact: Sees UPI
  perform set_config('request.jwt.claim.sub', v_member2::text, true);
  select phone_e164, upi_id into v_phone, v_upi from public.get_member_contact(v_member1);
  assert v_upi = 'vilas@okaxis', format('FAILED Test 8: Expected vilas@okaxis, got %s', v_upi);

  -- Member 1 toggles show_upi = false
  perform set_config('request.jwt.claim.sub', v_member1::text, true);
  perform public.save_my_profile('Vilas Rao', 'Bio', '+919876543210', true, 'vilas@okaxis', false, null);

  -- Member 2 reads Member 1 contact: Gets NULL
  perform set_config('request.jwt.claim.sub', v_member2::text, true);
  select phone_e164, upi_id into v_phone, v_upi from public.get_member_contact(v_member1);
  assert v_upi is null, format('FAILED Test 8: Expected NULL when switch is OFF, got %s', v_upi);

  raise notice 'PASS: get_member_contact correctly obeys switch state.';
  raise notice '>>> ALL 8 MIGRATION 022 TESTS PASSED! <<<';
end;
$$;

rollback;

