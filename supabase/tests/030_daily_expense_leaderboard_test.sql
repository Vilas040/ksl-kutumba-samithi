-- ============================================================================
-- Test 030: Monthly Daily Expense Leaderboard & Spend Analysis Verification
-- ============================================================================
-- Tests:
--   1. Verifies get_monthly_daily_expense_leaderboard function exists and executes.
--   2. Verifies get_my_weekly_daily_expenses function exists and executes.
--   3. Verifies execution within authenticated member session context.
-- ============================================================================

do $$
declare
  v_test_user uuid;
  v_row_count int;
begin
  -- 1. Identify active member profile
  select id into v_test_user
  from public.profiles
  where role in ('member', 'admin')
    and not coalesce(is_blocked, false)
  limit 1;

  if v_test_user is null then
    raise notice 'Skipping test 030: No active member profile found in database.';
    return;
  end if;

  -- 2. Simulate authenticated member session in test context
  perform set_config('request.jwt.claim.sub', v_test_user::text, true);

  -- 3. Test get_monthly_daily_expense_leaderboard function execution
  select count(*) into v_row_count
  from public.get_monthly_daily_expense_leaderboard((now() at time zone 'Asia/Kolkata')::date);

  -- 4. Test get_my_weekly_daily_expenses function execution
  perform public.get_my_weekly_daily_expenses();

  raise notice 'Test 030 passed: get_monthly_daily_expense_leaderboard and get_my_weekly_daily_expenses executed successfully.';
end;
$$;
