-- ============================================================================
-- Milestone 6 Patch: Fix 42703 in Expense Totals Deferred Constraint Triggers
-- Paste this entire file into Supabase Dashboard -> SQL Editor -> New query
-- ============================================================================
-- Only replaces the totals verification helper, trigger functions, and
-- DEFERRABLE INITIALLY DEFERRED constraint triggers. Tables, other triggers,
-- and RLS policies are untouched.

-- 1. Drop the 3 existing totals triggers and the old shared function
drop trigger if exists verify_expense_totals_on_expense on public.expenses;
drop trigger if exists verify_expense_totals_on_payers on public.expense_payers;
drop trigger if exists verify_expense_totals_on_splits on public.expense_splits;
drop function if exists public.verify_expense_totals();

-- 2. Shared helper that checks exact integer paise totals for one expense
create or replace function public._check_expense_totals(p_expense_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_amount_paise bigint;
  v_paid_sum bigint;
  v_split_sum bigint;
begin
  if p_expense_id is null then
    return;
  end if;

  -- Skip if the expense row itself no longer exists (e.g. hard delete / cascade)
  select e.amount_paise
  into v_amount_paise
  from public.expenses e
  where e.id = p_expense_id;

  if not found then
    return;
  end if;

  select coalesce(sum(paid_paise), 0)::bigint
  into v_paid_sum
  from public.expense_payers
  where expense_id = p_expense_id;

  select coalesce(sum(share_paise), 0)::bigint
  into v_split_sum
  from public.expense_splits
  where expense_id = p_expense_id;

  if v_paid_sum <> v_amount_paise then
    raise exception 'Paid amounts must add up exactly to the expense total.';
  end if;

  if v_split_sum <> v_amount_paise then
    raise exception 'Split shares must add up exactly to the expense total.';
  end if;
end;
$$;

revoke all on function public._check_expense_totals(uuid) from public;

-- 3. Table-specific trigger functions (avoid referencing columns missing from NEW/OLD)
create or replace function public.verify_expense_totals_from_expense()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public._check_expense_totals(
    case when tg_op = 'DELETE' then old.id else new.id end
  );
  return null;
end;
$$;

create or replace function public.verify_expense_totals_from_line()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public._check_expense_totals(
    case when tg_op = 'DELETE' then old.expense_id else new.expense_id end
  );
  return null;
end;
$$;

-- 4. Recreate DEFERRABLE INITIALLY DEFERRED constraint triggers so create_expense,
--    update_expense, and delete_expense (soft delete via deleted_at) work in one transaction
create constraint trigger verify_expense_totals_on_expense
  after insert or update on public.expenses
  deferrable initially deferred
  for each row
  execute function public.verify_expense_totals_from_expense();

create constraint trigger verify_expense_totals_on_payers
  after insert or update or delete on public.expense_payers
  deferrable initially deferred
  for each row
  execute function public.verify_expense_totals_from_line();

create constraint trigger verify_expense_totals_on_splits
  after insert or update or delete on public.expense_splits
  deferrable initially deferred
  for each row
  execute function public.verify_expense_totals_from_line();

