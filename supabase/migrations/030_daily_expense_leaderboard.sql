-- ============================================================================
-- Migration 030: Daily Expense Monthly Leaderboard & Weekly Analysis RPCs
-- ============================================================================
-- Purpose:
--   1. get_monthly_daily_expense_leaderboard: Aggregates total daily expense spending
--      per user for a given calendar month (start to end of month IST).
--      Ranks all active members (#1, #2, #3...) for the home page spenders carousel.
--   2. get_my_weekly_daily_expenses: Returns caller-scoped daily expense entries
--      across a date range (defaults to current + previous week) for personal spend analysis.
-- ============================================================================

-- 1. Monthly Daily Expense Leaderboard
drop function if exists public.get_monthly_daily_expense_leaderboard(date);

create or replace function public.get_monthly_daily_expense_leaderboard(
  p_month date default null
)
returns table (
  rank bigint,
  user_id uuid,
  display_name text,
  avatar_url text,
  month_start date,
  month_end date,
  total_spent_paise bigint
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_ref date;
  v_start date;
  v_end date;
begin
  if auth.uid() is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  v_ref := coalesce(p_month, (now() at time zone 'Asia/Kolkata')::date);
  v_start := date_trunc('month', v_ref)::date;
  v_end := (date_trunc('month', v_ref) + interval '1 month' - interval '1 day')::date;

  return query
  with user_spend as (
    select
      es.user_id,
      sum(es.share_paise)::bigint as total_paise
    from public.events ev
    join public.expenses ex on ex.event_id = ev.id
    join public.expense_splits es on es.expense_id = ex.id
    where ev.kind = 'daily'
      and ex.deleted_at is null
      and (ex.spent_at at time zone 'Asia/Kolkata')::date >= v_start
      and (ex.spent_at at time zone 'Asia/Kolkata')::date <= v_end
    group by es.user_id
    having sum(es.share_paise) > 0
  )
  select
    dense_rank() over (
      order by us.total_paise desc,
               coalesce(nullif(trim(pr.display_name), ''), 'KSL Member') asc,
               us.user_id asc
    )::bigint as rank,
    us.user_id,
    coalesce(nullif(trim(pr.display_name), ''), 'KSL Member') as display_name,
    pr.avatar_url,
    v_start as month_start,
    v_end as month_end,
    us.total_paise as total_spent_paise
  from user_spend us
  join public.profiles pr on pr.id = us.user_id
  where pr.is_blocked = false
  order by rank asc, display_name asc;
end;
$$;

revoke all on function public.get_monthly_daily_expense_leaderboard(date) from public;
grant execute on function public.get_monthly_daily_expense_leaderboard(date) to authenticated;

-- 2. Caller-scoped Weekly/Range Daily Expenses for Spend Analysis
drop function if exists public.get_my_weekly_daily_expenses(date, date);

create or replace function public.get_my_weekly_daily_expenses(
  p_from date default null,
  p_to date default null
)
returns table (
  expense_id uuid,
  event_id uuid,
  title text,
  category text,
  amount_paise bigint,
  spent_at timestamptz,
  spent_date date,
  my_share_paise bigint,
  my_paid_paise bigint
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_from date;
  v_to date;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  v_from := coalesce(p_from, ((now() at time zone 'Asia/Kolkata')::date - interval '14 days')::date);
  v_to := coalesce(p_to, ((now() at time zone 'Asia/Kolkata')::date + interval '7 days')::date);

  return query
  select
    ex.id as expense_id,
    ev.id as event_id,
    ex.title,
    coalesce(ex.category, 'other') as category,
    ex.amount_paise,
    ex.spent_at,
    (ex.spent_at at time zone 'Asia/Kolkata')::date as spent_date,
    coalesce(es.share_paise, 0)::bigint as my_share_paise,
    coalesce(ep.paid_paise, 0)::bigint as my_paid_paise
  from public.events ev
  join public.expenses ex on ex.event_id = ev.id
  left join public.expense_splits es on es.expense_id = ex.id and es.user_id = v_uid
  left join public.expense_payers ep on ep.expense_id = ex.id and ep.user_id = v_uid
  where ev.kind = 'daily'
    and ex.deleted_at is null
    and (ex.spent_at at time zone 'Asia/Kolkata')::date >= v_from
    and (ex.spent_at at time zone 'Asia/Kolkata')::date <= v_to
    and (es.user_id = v_uid or ep.user_id = v_uid)
  order by ex.spent_at desc;
end;
$$;

revoke all on function public.get_my_weekly_daily_expenses(date, date) from public;
grant execute on function public.get_my_weekly_daily_expenses(date, date) to authenticated;

