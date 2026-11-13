-- ============================================================================
-- Migration 021: Settlement Idempotency & Concurrency Lock
-- Adds client-provided idempotency_key to settlements and settlement_batches,
-- row/advisory locks to prevent concurrent duplicate payments, and idempotency checks.
-- ============================================================================

-- 1. Add nullable idempotency_key column with unique constraint per payer
alter table public.settlements
  add column if not exists idempotency_key uuid;

create unique index if not exists settlements_from_user_idempotency_key_idx
  on public.settlements (from_user, idempotency_key)
  where idempotency_key is not null;

alter table public.settlement_batches
  add column if not exists idempotency_key uuid;

create unique index if not exists settlement_batches_from_user_idempotency_key_idx
  on public.settlement_batches (from_user, idempotency_key)
  where idempotency_key is not null;

-- 2. Drop old overloads to keep RPC signatures clean and unambiguous
drop function if exists public.mark_settlement_paid(uuid, uuid, bigint, text, text);
drop function if exists public.mark_batch_paid(uuid, text, text, jsonb);

-- 3. Updated mark_settlement_paid with idempotency key and advisory lock
create or replace function public.mark_settlement_paid(
  p_event_id uuid,
  p_to_user uuid,
  p_amount_paise bigint,
  p_method text default 'upi',
  p_reference text default null,
  p_idempotency_key uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_event_status text;
  v_method text;
  v_ref text;
  v_settlement_id uuid;
  v_to_name text;
  v_existing_id uuid;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  -- 1. Early idempotency check: if already recorded with this key by this user, return existing id
  if p_idempotency_key is not null then
    select s.id
    into v_existing_id
    from public.settlements s
    where s.from_user = v_uid
      and s.idempotency_key = p_idempotency_key;

    if v_existing_id is not null then
      return v_existing_id;
    end if;
  end if;

  -- 2. Advisory lock per payer, receiver, and event to serialize concurrent duplicate attempts
  perform pg_advisory_xact_lock(
    hashtext(v_uid::text || ':' || p_to_user::text || ':' || p_event_id::text)
  );

  -- 3. Re-check idempotency under transaction lock
  if p_idempotency_key is not null then
    select s.id
    into v_existing_id
    from public.settlements s
    where s.from_user = v_uid
      and s.idempotency_key = p_idempotency_key;

    if v_existing_id is not null then
      return v_existing_id;
    end if;
  end if;

  select e.status
  into v_event_status
  from public.events e
  where e.id = p_event_id
  for update;

  if not found or not public.is_event_participant(p_event_id) then
    raise exception 'Only event participants can record settlements.';
  end if;

  if v_event_status <> 'open' then
    raise exception 'This event is closed and cannot be edited.';
  end if;

  if p_to_user is null or p_to_user = v_uid then
    raise exception 'Receiver must be another participant of this event.';
  end if;

  if not exists (
    select 1
    from public.event_participants ep
    join public.profiles pr on pr.id = ep.user_id
    where ep.event_id = p_event_id
      and ep.user_id = p_to_user
      and pr.is_blocked = false
      and pr.role in ('member', 'admin')
  ) then
    raise exception 'Receiver must be an active participant of this event.';
  end if;

  if p_amount_paise is null or p_amount_paise <= 0 or p_amount_paise > 100000000 then
    raise exception 'Settlement amount must be between 1 paisa and ₹10,00,000.';
  end if;

  v_method := coalesce(nullif(trim(p_method), ''), 'upi');
  if v_method not in ('upi', 'cash', 'other') then
    raise exception 'Invalid payment method.';
  end if;

  v_ref := nullif(trim(coalesce(p_reference, '')), '');
  if v_ref is not null and char_length(v_ref) > 40 then
    raise exception 'Reference note must be 40 characters or less.';
  end if;

  insert into public.settlements (
    event_id,
    from_user,
    to_user,
    amount_paise,
    method,
    status,
    reference,
    idempotency_key
  )
  values (
    p_event_id,
    v_uid,
    p_to_user,
    p_amount_paise,
    v_method,
    'pending',
    v_ref,
    p_idempotency_key
  )
  returning id into v_settlement_id;

  select coalesce(nullif(trim(pr.display_name), ''), 'KSL Friend')
  into v_to_name
  from public.profiles pr
  where pr.id = p_to_user;

  perform public._log_event_activity(
    p_event_id,
    v_uid,
    'settlement_marked',
    'settlement',
    v_settlement_id,
    jsonb_build_object(
      'to_user', p_to_user,
      'to_name', v_to_name,
      'amount_paise', p_amount_paise,
      'method', v_method
    )
  );

  return v_settlement_id;
end;
$$;

revoke all on function public.mark_settlement_paid(uuid, uuid, bigint, text, text, uuid) from public;
grant execute on function public.mark_settlement_paid(uuid, uuid, bigint, text, text, uuid) to authenticated;

-- 4. Updated mark_batch_paid with idempotency key
create or replace function public.mark_batch_paid(
  p_to_user uuid,
  p_method text default 'upi',
  p_reference text default null,
  p_items jsonb default '[]'::jsonb,
  p_idempotency_key uuid default null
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
  v_existing_batch_id uuid;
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

  -- 1. Early idempotency check: if already recorded with this key by this user, return existing batch id
  if p_idempotency_key is not null then
    select sb.id
    into v_existing_batch_id
    from public.settlement_batches sb
    where sb.from_user = v_uid
      and sb.idempotency_key = p_idempotency_key;

    if v_existing_batch_id is not null then
      return v_existing_batch_id;
    end if;
  end if;

  -- Serialize concurrent batch creation for this pair
  perform pg_advisory_xact_lock(
    hashtext(least(v_uid::text, p_to_user::text) || ':' || greatest(v_uid::text, p_to_user::text))
  );

  -- Re-check idempotency under lock
  if p_idempotency_key is not null then
    select sb.id
    into v_existing_batch_id
    from public.settlement_batches sb
    where sb.from_user = v_uid
      and sb.idempotency_key = p_idempotency_key;

    if v_existing_batch_id is not null then
      return v_existing_batch_id;
    end if;
  end if;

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

  insert into public.settlement_batches (
    from_user,
    to_user,
    total_paise,
    status,
    method,
    reference,
    idempotency_key
  )
  values (
    v_uid,
    p_to_user,
    v_items_sum,
    'pending',
    v_method,
    v_ref,
    p_idempotency_key
  )
  returning id into v_batch_id;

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
      v_ref,
      null
    );

    update public.settlements
    set batch_id = v_batch_id
    where id = v_settlement_id;
  end loop;

  return v_batch_id;
end;
$$;

revoke all on function public.mark_batch_paid(uuid, text, text, jsonb, uuid) from public;
grant execute on function public.mark_batch_paid(uuid, text, text, jsonb, uuid) to authenticated;

