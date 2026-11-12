-- ============================================================================
-- Milestone 11b: Settle Up Hub, Batch Settlements & 7-Day Payment History
-- Paste this entire file into Supabase Dashboard -> SQL Editor -> New query
-- ============================================================================
-- Note: The 7-day window in get_my_payment_history() is a UI/RPC display window
-- only. All settlements and settlement_batches rows remain permanently in the
-- database for exact balance calculations and per-event audit logs.

-- 1. Schema additions (DDL first: zero DML below to avoid pending trigger errors)

create table if not exists public.settlement_batches (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null references public.profiles(id),
  to_user uuid not null references public.profiles(id),
  total_paise bigint not null check (total_paise > 0 and total_paise <= 1000000000),
  status text not null default 'pending'
    check (status in ('pending', 'confirmed', 'rejected', 'cancelled')),
  method text not null check (method in ('upi', 'cash', 'other')),
  reference text check (reference is null or char_length(trim(reference)) <= 40),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  constraint settlement_batches_distinct_users check (from_user <> to_user)
);

-- At most one pending batch per unordered pair at any time
create unique index if not exists settlement_batches_pending_pair_idx
  on public.settlement_batches (least(from_user, to_user), greatest(from_user, to_user))
  where status = 'pending';

create index if not exists settlement_batches_from_created_idx
  on public.settlement_batches (from_user, created_at desc);

create index if not exists settlement_batches_to_created_idx
  on public.settlement_batches (to_user, created_at desc);

alter table public.settlements
  add column if not exists batch_id uuid references public.settlement_batches(id) on delete set null;

create index if not exists settlements_batch_idx
  on public.settlements (batch_id)
  where batch_id is not null;

create index if not exists settlements_from_created_idx
  on public.settlements (from_user, created_at desc);

create index if not exists settlements_to_created_idx
  on public.settlements (to_user, created_at desc);

alter table public.expense_disputes
  add column if not exists batch_id uuid references public.settlement_batches(id) on delete cascade;

alter table public.expense_disputes
  drop constraint if exists expense_disputes_target_check;

alter table public.expense_disputes
  add constraint expense_disputes_target_check
  check (expense_id is not null or settlement_id is not null or batch_id is not null);

create index if not exists expense_disputes_batch_idx
  on public.expense_disputes (batch_id)
  where batch_id is not null;

-- 2. RLS on settlement_batches & extended read policy on expense_disputes
-- No direct inserts/updates/deletes anywhere: all mutations go through SECURITY DEFINER RPCs.

alter table public.settlement_batches enable row level security;

drop policy if exists "Pair members can read their own settlement batches" on public.settlement_batches;
create policy "Pair members can read their own settlement batches"
  on public.settlement_batches
  for select
  to authenticated
  using (
    public.get_my_role() in ('member', 'admin')
    and auth.uid() in (from_user, to_user)
  );

drop policy if exists "Participants can read disputes" on public.expense_disputes;
create policy "Participants can read disputes"
  on public.expense_disputes
  for select
  to authenticated
  using (
    public.is_event_participant(event_id)
    or (
      batch_id is not null
      and public.get_my_role() in ('member', 'admin')
      and exists (
        select 1
        from public.settlement_batches sb
        where sb.id = batch_id
          and auth.uid() in (sb.from_user, sb.to_user)
      )
    )
  );

-- Enable realtime updates on settlement_batches and settlements (harmless if already added)
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'settlement_batches'
  ) then
    alter publication supabase_realtime add table public.settlement_batches;
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'settlements'
  ) then
    alter publication supabase_realtime add table public.settlements;
  end if;
exception
  when others then
    null;
end $$;

-- 3. Guard trigger: prevent changing status of a batched settlement outside batch RPCs

create or replace function public.guard_batched_settlement_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.batch_id is not null
     and new.status is distinct from old.status
     and coalesce(current_setting('app.in_batch_op', true), '') <> 'true' then
    raise exception 'This payment belongs to a batch. Confirm, reject, or cancel the whole batch from Settle up.';
  end if;
  return new;
end;
$$;

drop trigger if exists check_batched_settlement_status on public.settlements;
create trigger check_batched_settlement_status
  before update of status on public.settlements
  for each row
  execute function public.guard_batched_settlement_status();

-- 4. Internal helper: compute greedy who-owes-whom transfers for one mini-event
-- Mirrors src/lib/money.js computeWhoOwesWhom() strictly in bigint paise.

create or replace function public._get_daily_event_transfers(p_event_id uuid)
returns table (
  from_user_id uuid,
  to_user_id uuid,
  amount_paise bigint
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_cred_ids uuid[];
  v_cred_rem bigint[];
  v_debt_ids uuid[];
  v_debt_rem bigint[];
  v_ci int := 1;
  v_di int := 1;
  v_cred_len int;
  v_debt_len int;
  v_amt bigint;
begin
  with paid_totals as (
    select ep.user_id, coalesce(sum(ep.paid_paise), 0)::bigint as val
    from public.expense_payers ep
    join public.expenses ex on ex.id = ep.expense_id
    where ex.event_id = p_event_id
      and ex.deleted_at is null
    group by ep.user_id
  ),
  owed_totals as (
    select es.user_id, coalesce(sum(es.share_paise), 0)::bigint as val
    from public.expense_splits es
    join public.expenses ex on ex.id = es.expense_id
    where ex.event_id = p_event_id
      and ex.deleted_at is null
    group by es.user_id
  ),
  settled_out as (
    select s.from_user as user_id, coalesce(sum(s.amount_paise), 0)::bigint as val
    from public.settlements s
    where s.event_id = p_event_id
      and s.status = 'confirmed'
    group by s.from_user
  ),
  settled_in as (
    select s.to_user as user_id, coalesce(sum(s.amount_paise), 0)::bigint as val
    from public.settlements s
    where s.event_id = p_event_id
      and s.status = 'confirmed'
    group by s.to_user
  ),
  nets as (
    select
      evp.user_id,
      (
        (coalesce(p.val, 0) - coalesce(o.val, 0))
        + coalesce(so.val, 0)
        - coalesce(si.val, 0)
      )::bigint as net_paise
    from public.event_participants evp
    left join paid_totals p on p.user_id = evp.user_id
    left join owed_totals o on o.user_id = evp.user_id
    left join settled_out so on so.user_id = evp.user_id
    left join settled_in si on si.user_id = evp.user_id
    where evp.event_id = p_event_id
  )
  select
    coalesce(
      (select array_agg(n.user_id order by n.net_paise desc, n.user_id::text collate "C" asc)
       from nets n where n.net_paise > 0),
      array[]::uuid[]
    ),
    coalesce(
      (select array_agg(n.net_paise order by n.net_paise desc, n.user_id::text collate "C" asc)
       from nets n where n.net_paise > 0),
      array[]::bigint[]
    ),
    coalesce(
      (select array_agg(n.user_id order by (-n.net_paise) desc, n.user_id::text collate "C" asc)
       from nets n where n.net_paise < 0),
      array[]::uuid[]
    ),
    coalesce(
      (select array_agg((-n.net_paise) order by (-n.net_paise) desc, n.user_id::text collate "C" asc)
       from nets n where n.net_paise < 0),
      array[]::bigint[]
    )
  into v_cred_ids, v_cred_rem, v_debt_ids, v_debt_rem;

  v_cred_len := coalesce(array_length(v_cred_ids, 1), 0);
  v_debt_len := coalesce(array_length(v_debt_ids, 1), 0);

  while v_ci <= v_cred_len and v_di <= v_debt_len loop
    v_amt := least(v_cred_rem[v_ci], v_debt_rem[v_di]);
    if v_amt > 0 then
      from_user_id := v_debt_ids[v_di];
      to_user_id := v_cred_ids[v_ci];
      amount_paise := v_amt;
      return next;
    end if;

    v_cred_rem[v_ci] := v_cred_rem[v_ci] - v_amt;
    v_debt_rem[v_di] := v_debt_rem[v_di] - v_amt;

    if v_cred_rem[v_ci] = 0 then
      v_ci := v_ci + 1;
    end if;
    if v_debt_rem[v_di] = 0 then
      v_di := v_di + 1;
    end if;
  end loop;
end;
$$;

revoke all on function public._get_daily_event_transfers(uuid) from public;
revoke all on function public._get_daily_event_transfers(uuid) from authenticated;

-- 5. Batch Settlement RPCs

create or replace function public.mark_batch_paid(
  p_to_user uuid,
  p_method text default 'upi',
  p_reference text default null,
  p_items jsonb default '[]'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_method text;
  v_ref text;
  v_item_count int;
  v_distinct_count int;
  v_items_sum bigint := 0;
  v_gross_you_owe bigint := 0;
  v_gross_they_owe bigint := 0;
  v_running_net bigint := 0;
  v_item jsonb;
  v_item_event_id uuid;
  v_item_amount bigint;
  v_ev record;
  v_owed_in_ev bigint;
  v_pair_rec record;
  v_batch_id uuid;
  v_settlement_id uuid;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  if p_to_user is null or p_to_user = v_uid then
    raise exception 'Select another member to pay.';
  end if;

  if not exists (
    select 1
    from public.profiles pr
    where pr.id = p_to_user
      and pr.is_blocked = false
      and pr.role in ('member', 'admin')
  ) then
    raise exception 'Receiver must be an active member.';
  end if;

  -- Serialize concurrent batch creation for this pair
  perform pg_advisory_xact_lock(
    hashtext(least(v_uid::text, p_to_user::text) || ':' || greatest(v_uid::text, p_to_user::text))
  );

  if exists (
    select 1
    from public.settlement_batches sb
    where sb.status = 'pending'
      and least(sb.from_user, sb.to_user) = least(v_uid, p_to_user)
      and greatest(sb.from_user, sb.to_user) = greatest(v_uid, p_to_user)
  ) then
    raise exception 'A pending batch payment already exists between you two.';
  end if;

  v_method := coalesce(nullif(trim(p_method), ''), 'upi');
  if v_method not in ('upi', 'cash', 'other') then
    raise exception 'Invalid payment method.';
  end if;

  v_ref := nullif(trim(coalesce(p_reference, '')), '');
  if v_ref is not null and char_length(v_ref) > 40 then
    raise exception 'Reference note must be 40 characters or less.';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'Batch items must be a JSON array.';
  end if;

  v_item_count := jsonb_array_length(p_items);
  if v_item_count < 1 then
    raise exception 'Include at least one daily entry in this batch.';
  end if;
  if v_item_count > 100 then
    raise exception 'Maximum 100 entries allowed per batch.';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_items) elem
    where jsonb_typeof(elem) <> 'object'
       or nullif(trim(elem ->> 'event_id'), '') is null
       or not ((elem ->> 'event_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
       or jsonb_typeof(elem -> 'amount_paise') <> 'number'
       or (elem ->> 'amount_paise') !~ '^\d+$'
       or ((elem ->> 'amount_paise')::bigint <= 0)
       or ((elem ->> 'amount_paise')::bigint > 100000000)
  ) then
    raise exception 'Each batch item must reference an entry and positive integer paise amount.';
  end if;

  select
    count(distinct (elem ->> 'event_id')::uuid),
    coalesce(sum((elem ->> 'amount_paise')::bigint), 0)::bigint
  into v_distinct_count, v_items_sum
  from jsonb_array_elements(p_items) elem;

  if v_distinct_count <> v_item_count then
    raise exception 'Duplicate entries are not allowed in the same batch.';
  end if;

  if v_items_sum <= 0 or v_items_sum > 1000000000 then
    raise exception 'Batch total is out of allowed bounds.';
  end if;

  -- Verify every listed item is an open daily mini-event involving both caller and receiver,
  -- and that amount_paise does not exceed what caller truly owes receiver in that entry.
  for v_item in
    select elem
    from jsonb_array_elements(p_items) elem
    order by (elem ->> 'event_id') asc
  loop
    v_item_event_id := (v_item ->> 'event_id')::uuid;
    v_item_amount := (v_item ->> 'amount_paise')::bigint;

    select e.*
    into v_ev
    from public.events e
    where e.id = v_item_event_id
    for update;

    if not found or v_ev.kind <> 'daily' then
      raise exception 'Every batch entry must be a daily expense.';
    end if;

    if v_ev.status <> 'open' then
      raise exception 'Closed entries cannot be settled.';
    end if;

    if not exists (
      select 1
      from public.expenses ex
      where ex.event_id = v_item_event_id
        and ex.deleted_at is null
    ) then
      raise exception 'Deleted daily expenses cannot be settled.';
    end if;

    if not exists (
      select 1
      from public.event_participants ep
      where ep.event_id = v_item_event_id
        and ep.user_id = v_uid
    ) or not exists (
      select 1
      from public.event_participants ep
      where ep.event_id = v_item_event_id
        and ep.user_id = p_to_user
    ) then
      raise exception 'Both you and the receiver must be participants in every batch entry.';
    end if;

    select coalesce(sum(t.amount_paise), 0)::bigint
    into v_owed_in_ev
    from public._get_daily_event_transfers(v_item_event_id) t
    where t.from_user_id = v_uid
      and t.to_user_id = p_to_user;

    if v_owed_in_ev <= 0 or v_item_amount > v_owed_in_ev then
      raise exception 'A batch item exceeds what you owe for that daily entry. Refresh and try again.';
    end if;
  end loop;

  -- Compute true daily running net total across ALL shared daily mini-events (both directions)
  for v_pair_rec in
    select ev.id as ev_id
    from public.events ev
    where ev.kind = 'daily'
      and exists (
        select 1 from public.expenses ex
        where ex.event_id = ev.id
          and ex.deleted_at is null
      )
      and exists (
        select 1 from public.event_participants ep1
        where ep1.event_id = ev.id and ep1.user_id = v_uid
      )
      and exists (
        select 1 from public.event_participants ep2
        where ep2.event_id = ev.id and ep2.user_id = p_to_user
      )
  loop
    select
      v_gross_you_owe + coalesce(sum(case when t.from_user_id = v_uid and t.to_user_id = p_to_user then t.amount_paise else 0 end), 0),
      v_gross_they_owe + coalesce(sum(case when t.from_user_id = p_to_user and t.to_user_id = v_uid then t.amount_paise else 0 end), 0)
    into v_gross_you_owe, v_gross_they_owe
    from public._get_daily_event_transfers(v_pair_rec.ev_id) t;
  end loop;

  v_running_net := v_gross_you_owe - v_gross_they_owe;

  if v_running_net <= 0 then
    raise exception 'You do not owe this person a positive daily running total.';
  end if;

  if v_items_sum <> v_running_net then
    raise exception 'Full running total payment required. Refresh to see the latest balance.';
  end if;

  insert into public.settlement_batches (from_user, to_user, total_paise, status, method, reference)
  values (v_uid, p_to_user, v_items_sum, 'pending', v_method, v_ref)
  returning id into v_batch_id;

  -- Create ONE normal pending settlement per item via existing mark_settlement_paid()
  for v_item in
    select elem
    from jsonb_array_elements(p_items) elem
    order by (elem ->> 'event_id') asc
  loop
    v_item_event_id := (v_item ->> 'event_id')::uuid;
    v_item_amount := (v_item ->> 'amount_paise')::bigint;

    v_settlement_id := public.mark_settlement_paid(
      v_item_event_id,
      p_to_user,
      v_item_amount,
      v_method,
      v_ref
    );

    update public.settlements
    set batch_id = v_batch_id
    where id = v_settlement_id;
  end loop;

  return v_batch_id;
end;
$$;

revoke all on function public.mark_batch_paid(uuid, text, text, jsonb) from public;
grant execute on function public.mark_batch_paid(uuid, text, text, jsonb) to authenticated;

create or replace function public.confirm_batch(p_batch_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_batch record;
  v_s record;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  select sb.*
  into v_batch
  from public.settlement_batches sb
  where sb.id = p_batch_id
  for update;

  if not found then
    raise exception 'Batch payment not found.';
  end if;

  if v_batch.to_user <> v_uid then
    raise exception 'Only the receiver can confirm this batch payment.';
  end if;

  if v_batch.status <> 'pending' then
    raise exception 'Only pending batch payments can be confirmed.';
  end if;

  perform set_config('app.in_batch_op', 'true', true);

  for v_s in
    select s.id
    from public.settlements s
    where s.batch_id = p_batch_id
      and s.status = 'pending'
    order by s.created_at asc, s.id asc
  loop
    perform public.confirm_settlement(v_s.id);
  end loop;

  update public.settlement_batches
  set status = 'confirmed', resolved_at = now()
  where id = p_batch_id;
end;
$$;

revoke all on function public.confirm_batch(uuid) from public;
grant execute on function public.confirm_batch(uuid) to authenticated;

create or replace function public.reject_batch(
  p_batch_id uuid,
  p_reason text default 'Payment not received'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_batch record;
  v_reason text;
  v_s record;
  v_disp_id uuid;
  v_primary_dispute_id uuid := null;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  select sb.*
  into v_batch
  from public.settlement_batches sb
  where sb.id = p_batch_id
  for update;

  if not found then
    raise exception 'Batch payment not found.';
  end if;

  if v_batch.to_user <> v_uid then
    raise exception 'Only the receiver can reject this batch payment.';
  end if;

  if v_batch.status <> 'pending' then
    raise exception 'Only pending batch payments can be rejected.';
  end if;

  v_reason := trim(coalesce(nullif(trim(coalesce(p_reason, '')), ''), 'Payment not received'));
  if char_length(v_reason) < 1 or char_length(v_reason) > 300 then
    raise exception 'Reason must be between 1 and 300 characters.';
  end if;

  perform set_config('app.in_batch_op', 'true', true);

  for v_s in
    select s.id
    from public.settlements s
    where s.batch_id = p_batch_id
      and s.status = 'pending'
    order by s.created_at asc, s.id asc
  loop
    v_disp_id := public.reject_settlement(v_s.id, v_reason);
    if v_primary_dispute_id is null then
      v_primary_dispute_id := v_disp_id;
      update public.expense_disputes
      set batch_id = p_batch_id
      where id = v_primary_dispute_id;
    else
      -- Keep exactly ONE open dispute for the entire batch
      delete from public.expense_disputes where id = v_disp_id;
    end if;
  end loop;

  update public.settlement_batches
  set status = 'rejected', resolved_at = now()
  where id = p_batch_id;

  return v_primary_dispute_id;
end;
$$;

revoke all on function public.reject_batch(uuid, text) from public;
grant execute on function public.reject_batch(uuid, text) to authenticated;

create or replace function public.cancel_batch(p_batch_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_batch record;
  v_s record;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  select sb.*
  into v_batch
  from public.settlement_batches sb
  where sb.id = p_batch_id
  for update;

  if not found then
    raise exception 'Batch payment not found.';
  end if;

  if v_batch.from_user <> v_uid then
    raise exception 'Only the payer can cancel this batch payment.';
  end if;

  if v_batch.status <> 'pending' then
    raise exception 'Only pending batch payments can be cancelled.';
  end if;

  perform set_config('app.in_batch_op', 'true', true);

  for v_s in
    select s.id
    from public.settlements s
    where s.batch_id = p_batch_id
      and s.status = 'pending'
    order by s.created_at asc, s.id asc
  loop
    perform public.cancel_settlement(v_s.id);
  end loop;

  update public.settlement_batches
  set status = 'cancelled', resolved_at = now()
  where id = p_batch_id;
end;
$$;

revoke all on function public.cancel_batch(uuid) from public;
grant execute on function public.cancel_batch(uuid) to authenticated;

-- 6. Read RPCs for Settle Up Hub & Daily Banner (strictly scoped to caller; zero admin override)

create or replace function public.get_my_daily_pair_entries()
returns table (
  event_id uuid,
  expense_id uuid,
  title text,
  category text,
  spent_at timestamptz,
  entry_date date,
  my_share_paise bigint,
  balances jsonb
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  return query
  with my_daily as (
    select
      ev.id as ev_id,
      ex.id as ex_id,
      ex.title,
      coalesce(ex.category, 'other') as category,
      ex.spent_at,
      ev.event_date as entry_date
    from public.events ev
    join public.expenses ex on ex.event_id = ev.id
    where ev.kind = 'daily'
      and ev.status = 'open'
      and ex.deleted_at is null
      and exists (
        select 1
        from public.event_participants mine
        where mine.event_id = ev.id
          and mine.user_id = v_uid
      )
      and (
        select count(*)
        from public.event_participants cnt
        where cnt.event_id = ev.id
      ) > 1
  ),
  ev_balances as (
    select
      md.ev_id,
      evp.user_id,
      coalesce(nullif(trim(pr.display_name), ''), 'KSL Friend') as display_name,
      pr.avatar_url,
      (
        coalesce((
          select sum(ep.paid_paise)
          from public.expense_payers ep
          where ep.expense_id = md.ex_id
            and ep.user_id = evp.user_id
        ), 0)
        -
        coalesce((
          select sum(es.share_paise)
          from public.expense_splits es
          where es.expense_id = md.ex_id
            and es.user_id = evp.user_id
        ), 0)
        +
        coalesce((
          select sum(s.amount_paise)
          from public.settlements s
          where s.event_id = md.ev_id
            and s.status = 'confirmed'
            and s.from_user = evp.user_id
        ), 0)
        -
        coalesce((
          select sum(s.amount_paise)
          from public.settlements s
          where s.event_id = md.ev_id
            and s.status = 'confirmed'
            and s.to_user = evp.user_id
        ), 0)
      )::bigint as net_paise,
      coalesce((
        select sum(es2.share_paise)
        from public.expense_splits es2
        where es2.expense_id = md.ex_id
          and es2.user_id = v_uid
      ), 0)::bigint as caller_share_paise
    from my_daily md
    join public.event_participants evp on evp.event_id = md.ev_id
    join public.profiles pr on pr.id = evp.user_id
  )
  select
    md.ev_id as event_id,
    md.ex_id as expense_id,
    md.title,
    md.category,
    md.spent_at,
    md.entry_date,
    coalesce(max(eb.caller_share_paise), 0)::bigint as my_share_paise,
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'user_id', eb.user_id,
          'display_name', eb.display_name,
          'avatar_url', eb.avatar_url,
          'net_paise', eb.net_paise
        )
        order by eb.net_paise desc, eb.user_id::text collate "C" asc
      ),
      '[]'::jsonb
    ) as balances
  from my_daily md
  join ev_balances eb on eb.ev_id = md.ev_id
  group by md.ev_id, md.ex_id, md.title, md.category, md.spent_at, md.entry_date
  order by md.spent_at desc, md.ev_id asc;
end;
$$;

revoke all on function public.get_my_daily_pair_entries() from public;
grant execute on function public.get_my_daily_pair_entries() to authenticated;

create or replace function public.get_my_pending_settlements()
returns table (
  id uuid,
  kind text,
  batch_id uuid,
  event_id uuid,
  event_kind text,
  source_label text,
  from_user uuid,
  from_name text,
  from_avatar_url text,
  to_user uuid,
  to_name text,
  to_avatar_url text,
  amount_paise bigint,
  method text,
  reference text,
  entry_count bigint,
  items jsonb,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  return query
  select *
  from (
    select
      sb.id,
      'batch'::text as kind,
      sb.id as batch_id,
      null::uuid as event_id,
      'daily'::text as event_kind,
      'Daily expenses'::text as source_label,
      sb.from_user,
      coalesce(nullif(trim(pf.display_name), ''), 'KSL Friend') as from_name,
      pf.avatar_url as from_avatar_url,
      sb.to_user,
      coalesce(nullif(trim(pt.display_name), ''), 'KSL Friend') as to_name,
      pt.avatar_url as to_avatar_url,
      sb.total_paise as amount_paise,
      sb.method,
      sb.reference,
      (
        select count(*)::bigint
        from public.settlements s_cnt
        where s_cnt.batch_id = sb.id
      ) as entry_count,
      coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'event_id', s_it.event_id,
            'settlement_id', s_it.id,
            'title', ev_it.name,
            'entry_date', ev_it.event_date,
            'amount_paise', s_it.amount_paise
          )
          order by ev_it.event_date desc, s_it.created_at desc, s_it.id asc
        )
        from public.settlements s_it
        join public.events ev_it on ev_it.id = s_it.event_id
        where s_it.batch_id = sb.id
      ), '[]'::jsonb) as items,
      sb.created_at
    from public.settlement_batches sb
    join public.profiles pf on pf.id = sb.from_user
    join public.profiles pt on pt.id = sb.to_user
    where sb.status = 'pending'
      and v_uid in (sb.from_user, sb.to_user)

    union all

    select
      s.id,
      'single'::text as kind,
      null::uuid as batch_id,
      s.event_id,
      ev.kind as event_kind,
      case
        when ev.kind = 'daily' then 'Daily: ' || ev.name
        else ev.name
      end as source_label,
      s.from_user,
      coalesce(nullif(trim(pf.display_name), ''), 'KSL Friend') as from_name,
      pf.avatar_url as from_avatar_url,
      s.to_user,
      coalesce(nullif(trim(pt.display_name), ''), 'KSL Friend') as to_name,
      pt.avatar_url as to_avatar_url,
      s.amount_paise,
      s.method,
      s.reference,
      1::bigint as entry_count,
      '[]'::jsonb as items,
      s.created_at
    from public.settlements s
    join public.events ev on ev.id = s.event_id
    join public.profiles pf on pf.id = s.from_user
    join public.profiles pt on pt.id = s.to_user
    where s.batch_id is null
      and s.status = 'pending'
      and v_uid in (s.from_user, s.to_user)
      and public.is_event_participant(s.event_id)
  ) u
  order by u.created_at desc, u.id desc;
end;
$$;

revoke all on function public.get_my_pending_settlements() from public;
grant execute on function public.get_my_pending_settlements() to authenticated;

create or replace function public.get_my_waiting_settlement_count()
returns bigint
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_batches bigint := 0;
  v_singles bigint := 0;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    return 0;
  end if;

  select count(*)::bigint
  into v_batches
  from public.settlement_batches sb
  where sb.to_user = v_uid
    and sb.status = 'pending';

  select count(*)::bigint
  into v_singles
  from public.settlements s
  where s.batch_id is null
    and s.to_user = v_uid
    and s.status = 'pending'
    and public.is_event_participant(s.event_id);

  return coalesce(v_batches, 0) + coalesce(v_singles, 0);
end;
$$;

revoke all on function public.get_my_waiting_settlement_count() from public;
grant execute on function public.get_my_waiting_settlement_count() to authenticated;

create or replace function public.get_my_payment_history()
returns table (
  id uuid,
  kind text,
  event_id uuid,
  batch_id uuid,
  event_kind text,
  source_label text,
  other_user_id uuid,
  other_name text,
  other_avatar_url text,
  direction text,
  amount_paise bigint,
  method text,
  status text,
  reference text,
  entry_count bigint,
  dispute_reason text,
  dispute_status text,
  created_at timestamptz,
  resolved_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  return query
  select *
  from (
    select
      sb.id,
      'batch'::text as kind,
      null::uuid as event_id,
      sb.id as batch_id,
      'daily'::text as event_kind,
      'Daily expenses'::text as source_label,
      case when sb.from_user = v_uid then sb.to_user else sb.from_user end as other_user_id,
      coalesce(nullif(trim(po.display_name), ''), 'KSL Friend') as other_name,
      po.avatar_url as other_avatar_url,
      case when sb.from_user = v_uid then 'outgoing'::text else 'incoming'::text end as direction,
      sb.total_paise as amount_paise,
      sb.method,
      sb.status,
      sb.reference,
      (
        select count(*)::bigint
        from public.settlements s_cnt
        where s_cnt.batch_id = sb.id
      ) as entry_count,
      (
        select d.reason
        from public.expense_disputes d
        where d.batch_id = sb.id
        order by d.created_at desc
        limit 1
      ) as dispute_reason,
      (
        select d.status
        from public.expense_disputes d
        where d.batch_id = sb.id
        order by d.created_at desc
        limit 1
      ) as dispute_status,
      sb.created_at,
      sb.resolved_at
    from public.settlement_batches sb
    join public.profiles po
      on po.id = case when sb.from_user = v_uid then sb.to_user else sb.from_user end
    where v_uid in (sb.from_user, sb.to_user)
      and sb.created_at >= now() - interval '7 days'

    union all

    select
      s.id,
      'single'::text as kind,
      s.event_id,
      null::uuid as batch_id,
      ev.kind as event_kind,
      case
        when ev.kind = 'daily' then 'Daily expenses (' || ev.name || ')'
        else ev.name
      end as source_label,
      case when s.from_user = v_uid then s.to_user else s.from_user end as other_user_id,
      coalesce(nullif(trim(po.display_name), ''), 'KSL Friend') as other_name,
      po.avatar_url as other_avatar_url,
      case when s.from_user = v_uid then 'outgoing'::text else 'incoming'::text end as direction,
      s.amount_paise,
      s.method,
      s.status,
      s.reference,
      1::bigint as entry_count,
      (
        select d.reason
        from public.expense_disputes d
        where d.settlement_id = s.id
        order by d.created_at desc
        limit 1
      ) as dispute_reason,
      (
        select d.status
        from public.expense_disputes d
        where d.settlement_id = s.id
        order by d.created_at desc
        limit 1
      ) as dispute_status,
      s.created_at,
      s.resolved_at
    from public.settlements s
    join public.events ev on ev.id = s.event_id
    join public.profiles po
      on po.id = case when s.from_user = v_uid then s.to_user else s.from_user end
    where s.batch_id is null
      and v_uid in (s.from_user, s.to_user)
      and s.created_at >= now() - interval '7 days'
      and public.is_event_participant(s.event_id)
  ) u
  order by u.created_at desc, u.id desc;
end;
$$;

revoke all on function public.get_my_payment_history() from public;
grant execute on function public.get_my_payment_history() to authenticated;
