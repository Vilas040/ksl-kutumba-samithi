-- ============================================================================
-- Test 031: Clear Daily Expense History Verification
-- ============================================================================
-- Tests:
--   1. Verifies clear_daily_expense_history RPC exists and executes cleanly.
--   2. Verifies execution within authenticated member session.
-- ============================================================================

do $$
declare
  v_test_user uuid;
  v_res jsonb;
begin
  -- 1. Identify active member profile
  select id into v_test_user
  from public.profiles
  where role in ('member', 'admin')
    and not coalesce(is_blocked, false)
  limit 1;

  if v_test_user is null then
    raise notice 'Skipping test 031: No active member profile found in database.';
    return;
  end if;

  -- 2. Simulate authenticated member session in test context
  perform set_config('request.jwt.claim.sub', v_test_user::text, true);

  -- 3. Execute clear_daily_expense_history RPC
  v_res := public.clear_daily_expense_history();

  assert v_res->>'success' = 'true', 'Expected clear_daily_expense_history to return success: true';

  raise notice 'Test 031 passed: clear_daily_expense_history executed successfully (% expenses cleared).', v_res->>'cleared_expenses_count';
end;
$$;

