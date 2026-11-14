-- ============================================================================
-- Test 030: Monthly Daily Expense Leaderboard & Spend Analysis Verification
-- ============================================================================
-- Tests:
--   1. Verifies get_monthly_daily_expense_leaderboard function exists and runs cleanly.
--   2. Verifies get_my_weekly_daily_expenses function exists and executes.
--   3. Creates a temporary daily event + expense + split if needed, tests rank aggregation.
--   4. Cleans up any test entries cleanly.
-- ============================================================================

do $$
declare
  v_test_user uuid;
  v_test_event uuid;
  v_test_expense uuid;
  v_row_count int;
  v_month_start date;
  v_month_end date;
begin
  -- 1. Identify active member profile
  select id into v_test_user
  from public.profiles
  where role in ('member', 'admin')
    and not coalesce(is_blocked, false)
  limit 1;

  if v_test_user is null then
    raise notice 'Skipping test 030: No active member profile found.';
    return;
  end if;

  -- Simulate authenticated member session in test context
  perform set_config('request.jwt.claim.sub', v_test_user::text, true);

  v_month_start := date_trunc('month', (now() at time zone 'Asia/Kolkata')::date)::date;
  v_month_end := (date_trunc('month', (now() at time zone 'Asia/Kolkata')::date) + interval '1 month' - interval '1 day')::date;

  -- 2. Create a test daily event
  insert into public.events (
    name,
    kind,
    status,
    event_date,
    starts_at,
    created_by
  ) values (
    'Test Daily Expense Leaderboard Event',
    'daily',
    'open',
    (now() at time zone 'Asia/Kolkata')::date,
    now(),
    v_test_user
  ) returning id into v_test_event;

  -- Add test user to event participants
  insert into public.event_participants (
    event_id,
    user_id
  ) values (
    v_test_event,
    v_test_user
  ) on conflict do nothing;

  -- 3. Create a test daily expense
  insert into public.expenses (
    event_id,
    title,
    amount_paise,
    expense_date,
    split_type,
    created_by,
    category,
    spent_at
  ) values (
    v_test_event,
    'Test Chai & Samosa Leaderboard',
    15000, -- 150 INR
    (now() at time zone 'Asia/Kolkata')::date,
    'equal',
    v_test_user,
    'tea',
    now()
  ) returning id into v_test_expense;

  -- Split assigned to test user
  insert into public.expense_splits (
    expense_id,
    user_id,
    share_paise
  ) values (
    v_test_expense,
    v_test_user,
    15000
  );

  -- Payer entry
  insert into public.expense_payers (
    expense_id,
    user_id,
    paid_paise
  ) values (
    v_test_expense,
    v_test_user,
    15000
  );

  -- 4. Test query execution for leaderboard
  select count(*) into v_row_count
  from public.get_monthly_daily_expense_leaderboard((now() at time zone 'Asia/Kolkata')::date);

  assert v_row_count >= 1, 'Expected at least 1 user in monthly leaderboard';

  -- 5. Test get_my_weekly_daily_expenses function exists
  perform public.get_my_weekly_daily_expenses();

  -- 6. Clean up test data
  delete from public.expense_splits where expense_id = v_test_expense;
  delete from public.expense_payers where expense_id = v_test_expense;
  delete from public.expenses where id = v_test_expense;
  delete from public.event_participants where event_id = v_test_event;
  delete from public.events where id = v_test_event;

  raise notice 'Test 030 passed: get_monthly_daily_expense_leaderboard and get_my_weekly_daily_expenses executed successfully.';
end;
$$;

