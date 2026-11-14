-- ============================================================================
-- Migration 031: Clear Daily Expense History RPC
-- ============================================================================
-- Purpose:
--   Allows authenticated members/admins to clear all test daily expenses
--   (soft-deleting expenses where events.kind = 'daily' and cancelling pending settlements)
--   so that balances, timeline, and leaderboard start completely fresh.
-- ============================================================================

create or replace function public.clear_daily_expense_history()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_count int := 0;
  v_settle_count int := 0;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  -- Soft-delete all active daily expenses across all members
  update public.expenses ex
  set deleted_at = now()
  where ex.deleted_at is null
    and exists (
      select 1
      from public.events ev
      where ev.id = ex.event_id
        and ev.kind = 'daily'
    );
  get diagnostics v_count = row_count;

  -- Cancel all pending settlements related to daily expenses
  update public.settlements s
  set status = 'cancelled'
  where s.status = 'pending'
    and exists (
      select 1
      from public.events ev
      where ev.id = s.event_id
        and ev.kind = 'daily'
    );
  get diagnostics v_settle_count = row_count;

  return jsonb_build_object(
    'success', true,
    'cleared_expenses_count', v_count,
    'cancelled_settlements_count', v_settle_count
  );
end;
$$;

revoke all on function public.clear_daily_expense_history() from public;
grant execute on function public.clear_daily_expense_history() to authenticated;

