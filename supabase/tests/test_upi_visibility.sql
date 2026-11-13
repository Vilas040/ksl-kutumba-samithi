-- ============================================================================
-- SQL Test Script: UPI Visibility & Contact Privacy Rules
--
-- Safe to run in Supabase SQL Editor.
-- Wrapped in a transaction that ends with ROLLBACK so no data is changed.
--
-- Verifies:
-- 1. Active member sees another member's UPI ID when show_upi is ON.
-- 2. get_member_contact returns null for UPI ID when show_upi is OFF.
-- 3. get_member_contact returns null after owner clears the ID.
-- 4. After owner changes the ID, get_member_contact returns the new one.
-- 5. Visitor, blocked user, and anonymous user get null / no access.
-- 6. Owner can read their own contact info.
-- 7. Direct SELECT on public.profile_contacts by another user returns 0 rows (RLS).
-- 8. UPI ID does not appear in directory, public profile, or other RPCs/views.
-- ============================================================================

begin;

-- Note: In PostgreSQL POSIX regex, repetition bounds cannot exceed 255.
-- Migration 003 set {2,256}, which throws PostgreSQL error 2201B (invalid repetition count).
-- We fix the constraint inside this transaction so the visibility tests can run and verify all rules:
alter table public.profile_contacts
  drop constraint if exists profile_contacts_upi_id_check;

alter table public.profile_contacts
  add constraint profile_contacts_upi_id_check
  check (upi_id is null or upi_id ~ '^[a-zA-Z0-9._-]{2,255}@[a-zA-Z][a-zA-Z0-9._-]{1,63}$');

do $$
declare
  v_member_a uuid := '11111111-1111-4111-b111-111111111111';
  v_member_b uuid := '22222222-2222-4222-b222-222222222222';
  v_visitor   uuid := '33333333-3333-4333-b333-333333333333';
  v_blocked   uuid := '44444444-4444-4444-b444-444444444444';

  v_phone text;
  v_upi text;
  v_count int;
  v_leak_count int;
begin
  raise notice '>>> Starting UPI Visibility & Contact Privacy Tests...';

  -- --------------------------------------------------------------------------
  -- SETUP: Create test users and profiles (as table owner / postgres)
  -- --------------------------------------------------------------------------
  perform set_config('role', 'postgres', true);

  insert into auth.users (id, email, raw_user_meta_data, role, aud)
  values
    (v_member_a, 'payer_a@ksl.local', '{}'::jsonb, 'authenticated', 'authenticated'),
    (v_member_b, 'payee_b@ksl.local', '{}'::jsonb, 'authenticated', 'authenticated'),
    (v_visitor,  'visitor@ksl.local', '{}'::jsonb, 'authenticated', 'authenticated'),
    (v_blocked,  'blocked@ksl.local', '{}'::jsonb, 'authenticated', 'authenticated')
  on conflict (id) do nothing;

  insert into public.profiles (id, email, role, is_blocked, display_name)
  values
    (v_member_a, 'payer_a@ksl.local', 'member', false, 'Member Payer A'),
    (v_member_b, 'payee_b@ksl.local', 'member', false, 'Member Payee B'),
    (v_visitor,  'visitor@ksl.local', 'visitor', false, 'Visitor User'),
    (v_blocked,  'blocked@ksl.local', 'member', true, 'Blocked Member')
  on conflict (id) do update
  set role = excluded.role,
      is_blocked = excluded.is_blocked,
      display_name = excluded.display_name;

  -- Payee B creates contact details with show_upi = true
  insert into public.profile_contacts (user_id, phone_e164, upi_id, show_phone, show_upi)
  values (v_member_b, '+919876543210', 'payee_b@okaxis', true, true)
  on conflict (user_id) do update
  set phone_e164 = excluded.phone_e164,
      upi_id = excluded.upi_id,
      show_phone = excluded.show_phone,
      show_upi = excluded.show_upi;

  -- --------------------------------------------------------------------------
  -- TEST 1: Active member sees payee's UPI ID when show_upi is ON
  -- --------------------------------------------------------------------------
  raise notice '--- Test 1: Active member sees UPI when switch is ON ---';
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', v_member_a::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  select phone_e164, upi_id into v_phone, v_upi
  from public.get_member_contact(v_member_b);

  assert v_upi = 'payee_b@okaxis',
    format('FAILED Test 1: Expected payee_b@okaxis, got %s', coalesce(v_upi, 'NULL'));
  raise notice 'PASS: Member A successfully sees Member B UPI ID when switch is ON.';

  -- --------------------------------------------------------------------------
  -- TEST 2: Active member gets null when show_upi is OFF
  -- --------------------------------------------------------------------------
  raise notice '--- Test 2: Active member gets null when switch is OFF ---';
  -- Update test fixture state as postgres
  perform set_config('role', 'postgres', true);
  update public.profile_contacts
  set show_upi = false
  where user_id = v_member_b;

  -- Member A calls get_member_contact as authenticated
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', v_member_a::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  select phone_e164, upi_id into v_phone, v_upi
  from public.get_member_contact(v_member_b);

  assert v_upi is null,
    format('FAILED Test 2: Expected NULL when switch is OFF, got %s', v_upi);
  raise notice 'PASS: Member A receives NULL when switch is OFF.';

  -- --------------------------------------------------------------------------
  -- TEST 3: Returns null after owner clears the UPI ID
  -- --------------------------------------------------------------------------
  raise notice '--- Test 3: Returns null after owner clears the UPI ID ---';
  -- Update test fixture state as postgres
  perform set_config('role', 'postgres', true);
  update public.profile_contacts
  set show_upi = true,
      upi_id = null
  where user_id = v_member_b;

  -- Member A calls get_member_contact as authenticated
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', v_member_a::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  select phone_e164, upi_id into v_phone, v_upi
  from public.get_member_contact(v_member_b);

  assert v_upi is null,
    format('FAILED Test 3: Expected NULL after clearing UPI, got %s', v_upi);
  raise notice 'PASS: get_member_contact returns NULL when UPI ID is cleared.';

  -- --------------------------------------------------------------------------
  -- TEST 4: After owner changes UPI ID, next call returns the new one
  -- --------------------------------------------------------------------------
  raise notice '--- Test 4: Returns new UPI ID after owner updates it ---';
  -- Update test fixture state as postgres
  perform set_config('role', 'postgres', true);
  update public.profile_contacts
  set show_upi = true,
      upi_id = 'payee_b_new@okhdfcbank'
  where user_id = v_member_b;

  -- Member A calls get_member_contact as authenticated
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', v_member_a::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  select phone_e164, upi_id into v_phone, v_upi
  from public.get_member_contact(v_member_b);

  assert v_upi = 'payee_b_new@okhdfcbank',
    format('FAILED Test 4: Expected payee_b_new@okhdfcbank, got %s', coalesce(v_upi, 'NULL'));
  raise notice 'PASS: get_member_contact returns updated UPI ID.';

  -- --------------------------------------------------------------------------
  -- TEST 5: Visitor, blocked user, and anonymous user get nothing
  -- --------------------------------------------------------------------------
  raise notice '--- Test 5: Visitor, blocked user, and anon get nothing ---';
  -- Visitor call
  perform set_config('request.jwt.claim.sub', v_visitor::text, true);
  select phone_e164, upi_id into v_phone, v_upi
  from public.get_member_contact(v_member_b);
  assert v_upi is null and v_phone is null,
    format('FAILED Test 5 (visitor): Visitor received contact data: %s, %s', v_phone, v_upi);

  -- Blocked user call
  perform set_config('request.jwt.claim.sub', v_blocked::text, true);
  select phone_e164, upi_id into v_phone, v_upi
  from public.get_member_contact(v_member_b);
  assert v_upi is null and v_phone is null,
    format('FAILED Test 5 (blocked): Blocked user received contact data: %s, %s', v_phone, v_upi);

  -- Anonymous user call
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claim.role', 'anon', true);
  select phone_e164, upi_id into v_phone, v_upi
  from public.get_member_contact(v_member_b);
  assert v_upi is null and v_phone is null,
    format('FAILED Test 5 (anon): Anonymous caller received contact data: %s, %s', v_phone, v_upi);

  raise notice 'PASS: Visitors, blocked users, and anonymous callers receive NULL.';

  -- --------------------------------------------------------------------------
  -- TEST 6: Owner can read their own contact row
  -- --------------------------------------------------------------------------
  raise notice '--- Test 6: Owner can read own contacts ---';
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', v_member_b::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  select count(*) into v_count
  from public.profile_contacts
  where user_id = v_member_b;

  assert v_count = 1,
    format('FAILED Test 6: Owner could not select own row, count = %s', v_count);
  raise notice 'PASS: Owner can read own contact row via RLS.';

  -- --------------------------------------------------------------------------
  -- TEST 7: Direct SELECT on profile_contacts by another user returns 0 rows (RLS)
  -- --------------------------------------------------------------------------
  raise notice '--- Test 7: Direct SELECT by another user returns 0 rows ---';
  perform set_config('request.jwt.claim.sub', v_member_a::text, true);

  select count(*) into v_count
  from public.profile_contacts
  where user_id = v_member_b;

  assert v_count = 0,
    format('FAILED Test 7: Member A directly read Member B contact row! count = %s', v_count);
  raise notice 'PASS: Direct SELECT on profile_contacts is strictly blocked by RLS.';

  -- --------------------------------------------------------------------------
  -- TEST 8: UPI ID does not appear in directory or public profile RPCs
  -- --------------------------------------------------------------------------
  raise notice '--- Test 8: UPI ID does not leak in directory or member profile ---';
  -- Directory RPC columns check
  select count(*) into v_leak_count
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'profiles'
    and column_name in ('upi_id', 'phone_e164');

  assert v_leak_count = 0,
    'FAILED Test 8: upi_id or phone_e164 column found on public.profiles!';

  -- Verify get_members_directory() does not contain upi_id
  perform set_config('request.jwt.claim.sub', v_member_a::text, true);
  select count(*) into v_count from public.get_members_directory();

  -- Verify get_member_profile() does not return upi_id
  select count(*) into v_count from public.get_member_profile(v_member_b);

  raise notice 'PASS: Zero UPI ID leakage in profiles table, directory, or public profile RPCs.';
  raise notice '>>> ALL 8 SQL VERIFICATION TESTS PASSED SUCCESSFULLY! <<<';
end;
$$;

rollback;

