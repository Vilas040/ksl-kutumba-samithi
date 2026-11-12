-- ============================================================================
-- Milestone 7: Advanced Splits, Settle-Up, Receiver Confirmation, Activity Log & Disputes
-- Paste this entire file into Supabase Dashboard -> SQL Editor -> New query
-- ============================================================================

-- 1. Schema additions: split_type, split_input on expenses; expense_items, settlements, expense_disputes, event_activity

alter table public.expenses
  add column if not exists split_type text not null default 'equal'
    check (split_type in ('equal', 'custom', 'percentage', 'by_item')),
  add column if not exists split_input jsonb not null default '{}'::jsonb;

alter table public.expense_splits
  drop constraint if exists expense_splits_split_type_check;

alter table public.expense_splits
  add constraint expense_splits_split_type_check
  check (split_type in ('equal', 'custom', 'percentage', 'by_item', 'item'));

create table if not exists public.expense_items (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.expenses(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  amount_paise bigint not null check (amount_paise > 0 and amount_paise <= 100000000),
  assigned_user_ids uuid[] not null check (coalesce(array_length(assigned_user_ids, 1), 0) >= 1),
  position int not null default 0
);

create index if not exists expense_items_expense_pos_idx
  on public.expense_items (expense_id, position asc);

create table if not exists public.settlements (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  from_user uuid not null references public.profiles(id),
  to_user uuid not null references public.profiles(id),
  amount_paise bigint not null check (amount_paise > 0 and amount_paise <= 100000000),
  method text not null check (method in ('upi', 'cash', 'other')),
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'rejected', 'cancelled')),
  reference text check (reference is null or char_length(trim(reference)) <= 40),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  constraint settlements_distinct_users check (from_user <> to_user)
);

create index if not exists settlements_event_created_idx
  on public.settlements (event_id, created_at desc);

create table if not exists public.expense_disputes (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  expense_id uuid references public.expenses(id) on delete cascade,
  settlement_id uuid references public.settlements(id) on delete cascade,
  raised_by uuid not null references public.profiles(id),
  reason text not null check (char_length(trim(reason)) between 1 and 300),
  status text not null default 'open' check (status in ('open', 'resolved')),
  resolution_note text check (resolution_note is null or char_length(trim(resolution_note)) <= 300),
  resolved_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  constraint expense_disputes_target_check check (expense_id is not null or settlement_id is not null)
);

create index if not exists expense_disputes_event_status_idx
  on public.expense_disputes (event_id, status, created_at desc);

create table if not exists public.event_activity (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  actor_id uuid not null references public.profiles(id),
  action text not null,
  entity_type text not null,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists event_activity_event_created_idx
  on public.event_activity (event_id, created_at desc, id desc);

-- 2. RLS on all new tables (SELECT only for active event participants; zero direct writes)

alter table public.expense_items enable row level security;
alter table public.settlements enable row level security;
alter table public.expense_disputes enable row level security;
alter table public.event_activity enable row level security;

drop policy if exists "Participants can read expense items" on public.expense_items;
create policy "Participants can read expense items"
  on public.expense_items
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.expenses ex
      where ex.id = expense_id
        and public.is_event_participant(ex.event_id)
    )
  );

drop policy if exists "Participants can read settlements" on public.settlements;
create policy "Participants can read settlements"
  on public.settlements
  for select
  to authenticated
  using (public.is_event_participant(event_id));

drop policy if exists "Participants can read disputes" on public.expense_disputes;
create policy "Participants can read disputes"
  on public.expense_disputes
  for select
  to authenticated
  using (public.is_event_participant(event_id));

drop policy if exists "Participants can read activity log" on public.event_activity;
create policy "Participants can read activity log"
  on public.event_activity
  for select
  to authenticated
  using (public.is_event_participant(event_id));

-- 3. Integrity & Activity Triggers

-- 3a. Append-only guard for event_activity (nobody can update or delete logs while event exists)
create or replace function public.protect_event_activity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' then
    raise exception 'Activity log entries cannot be modified.';
  end if;

  if tg_op = 'DELETE' then
    if exists (select 1 from public.events e where e.id = old.event_id) then
      raise exception 'Activity log entries cannot be deleted.';
    end if;
    return old;
  end if;

  return null;
end;
$$;

drop trigger if exists guard_event_activity_immutable on public.event_activity;
create trigger guard_event_activity_immutable
  before update or delete on public.event_activity
  for each row
  execute function public.protect_event_activity();

-- 3b. Internal activity logger (never stores phone numbers or UPI IDs)
create or replace function public._log_event_activity(
  p_event_id uuid,
  p_actor_id uuid,
  p_action text,
  p_entity_type text,
  p_entity_id uuid,
  p_details jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_event_id is null or p_actor_id is null then
    return;
  end if;

  insert into public.event_activity (event_id, actor_id, action, entity_type, entity_id, details)
  values (p_event_id, p_actor_id, p_action, p_entity_type, p_entity_id, coalesce(p_details, '{}'::jsonb));
end;
$$;

revoke all on function public._log_event_activity(uuid, uuid, text, text, uuid, jsonb) from public;

-- 3c. Enforce both settlement users are active participants in the event
create or replace function public.enforce_settlement_participants()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1
    from public.event_participants ep
    join public.profiles pr on pr.id = ep.user_id
    where ep.event_id = new.event_id
      and ep.user_id = new.from_user
      and pr.is_blocked = false
      and pr.role in ('member', 'admin')
  ) or not exists (
    select 1
    from public.event_participants ep
    join public.profiles pr on pr.id = ep.user_id
    where ep.event_id = new.event_id
      and ep.user_id = new.to_user
      and pr.is_blocked = false
      and pr.role in ('member', 'admin')
  ) then
    raise exception 'Both settlement users must be active participants of this event.';
  end if;

  return new;
end;
$$;

drop trigger if exists check_settlement_participants on public.settlements;
create trigger check_settlement_participants
  before insert or update on public.settlements
  for each row
  execute function public.enforce_settlement_participants();

-- 3d. Block removing a participant who is part of any payer, split, or settlement row
create or replace function public.prevent_removing_busy_participant()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.events e where e.id = old.event_id) then
    return old;
  end if;

  if exists (
    select 1
    from public.events e
    where e.id = old.event_id
      and e.created_by = old.user_id
  ) then
    raise exception 'The event creator cannot be removed from the event.';
  end if;

  if exists (
    select 1
    from public.expense_payers ep
    join public.expenses ex on ex.id = ep.expense_id
    where ex.event_id = old.event_id
      and ep.user_id = old.user_id
  ) or exists (
    select 1
    from public.expense_splits es
    join public.expenses ex on ex.id = es.expense_id
    where ex.event_id = old.event_id
      and es.user_id = old.user_id
  ) or exists (
    select 1
    from public.settlements s
    where s.event_id = old.event_id
      and (s.from_user = old.user_id or s.to_user = old.user_id)
  ) then
    raise exception 'Cannot remove a participant who is part of an expense or settlement.';
  end if;

  return old;
end;
$$;

-- 3e. Block closing event while open disputes or pending settlements exist
create or replace function public.check_event_can_close()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.status = 'open' and new.status = 'closed' then
    if exists (
      select 1
      from public.expense_disputes d
      where d.event_id = new.id
        and d.status = 'open'
    ) then
      raise exception 'Resolve all open disputes before closing this event.';
    end if;

    if exists (
      select 1
      from public.settlements s
      where s.event_id = new.id
        and s.status = 'pending'
    ) then
      raise exception 'All pending settlements must be confirmed, rejected, or cancelled before closing this event.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists check_event_close_blockers on public.events;
create trigger check_event_close_blockers
  before update on public.events
  for each row
  execute function public.check_event_can_close();

-- 3f. Log event and participant lifecycle actions cleanly
create or replace function public.log_event_lifecycle()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid;
begin
  v_actor := coalesce(auth.uid(), new.created_by);

  if tg_op = 'INSERT' then
    perform public._log_event_activity(
      new.id,
      v_actor,
      'event_created',
      'event',
      new.id,
      jsonb_build_object('name', new.name, 'event_date', new.event_date)
    );
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if new.name is distinct from old.name then
      perform public._log_event_activity(
        new.id,
        v_actor,
        'event_renamed',
        'event',
        new.id,
        jsonb_build_object('before_name', old.name, 'after_name', new.name)
      );
    end if;

    if new.status is distinct from old.status then
      perform public._log_event_activity(
        new.id,
        v_actor,
        case when new.status = 'closed' then 'event_closed' else 'event_reopened' end,
        'event',
        new.id,
        jsonb_build_object('name', new.name)
      );
    end if;
    return new;
  end if;

  return null;
end;
$$;

drop trigger if exists after_event_log_activity on public.events;
create trigger after_event_log_activity
  after insert or update on public.events
  for each row
  execute function public.log_event_lifecycle();

create or replace function public.log_participant_lifecycle()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid;
  v_target_name text;
  v_creator uuid;
begin
  if tg_op = 'INSERT' then
    select e.created_by into v_creator from public.events e where e.id = new.event_id;
    -- Skip logging the automatic creator self-enrollment right at event creation
    if v_creator = new.user_id and coalesce(auth.uid(), v_creator) = new.user_id then
      return new;
    end if;

    v_actor := coalesce(auth.uid(), v_creator);
    select coalesce(nullif(trim(pr.display_name), ''), 'KSL Friend')
    into v_target_name
    from public.profiles pr
    where pr.id = new.user_id;

    perform public._log_event_activity(
      new.event_id,
      v_actor,
      'participant_added',
      'participant',
      new.user_id,
      jsonb_build_object('user_id', new.user_id, 'target_name', v_target_name)
    );
    return new;
  end if;

  if tg_op = 'DELETE' then
    select e.created_by into v_creator from public.events e where e.id = old.event_id;
    if not found then
      return old;
    end if;

    v_actor := coalesce(auth.uid(), v_creator);
    select coalesce(nullif(trim(pr.display_name), ''), 'KSL Friend')
    into v_target_name
    from public.profiles pr
    where pr.id = old.user_id;

    perform public._log_event_activity(
      old.event_id,
      v_actor,
      'participant_removed',
      'participant',
      old.user_id,
      jsonb_build_object('user_id', old.user_id, 'target_name', v_target_name)
    );
    return old;
  end if;

  return null;
end;
$$;

drop trigger if exists after_participant_log_activity on public.event_participants;
create trigger after_participant_log_activity
  after insert or delete on public.event_participants
  for each row
  execute function public.log_participant_lifecycle();

-- 4. Advanced Splits Server Computation + Upgraded Expense RPCs

create or replace function public._write_expense_lines_v2(
  p_expense_id uuid,
  p_event_id uuid,
  p_amount_paise bigint,
  p_payers jsonb,
  p_split_type text,
  p_split_data jsonb,
  p_split_user_ids uuid[] default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payer_count int;
  v_payer_distinct int;
  v_paid_sum bigint;
  v_split_type text;
  v_split_ids uuid[];
  v_split_count bigint;
  v_base_share bigint;
  v_remainder bigint;
  v_shares_arr jsonb;
  v_shares_count int;
  v_shares_distinct int;
  v_shares_sum bigint;
  v_pct_arr jsonb;
  v_pct_count int;
  v_pct_distinct int;
  v_bps_sum bigint;
  v_items_arr jsonb;
  v_items_count int;
  v_items_sum bigint;
  v_item_elem jsonb;
  v_item_name text;
  v_item_amount bigint;
  v_item_assignees uuid[];
  v_pos int := 0;
  v_normalized_input jsonb := '{}'::jsonb;
begin
  -- Validate payers array
  if p_payers is null or jsonb_typeof(p_payers) <> 'array' then
    raise exception 'Payers list must be a JSON array.';
  end if;

  v_payer_count := jsonb_array_length(p_payers);
  if v_payer_count < 1 then
    raise exception 'Select at least one payer.';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_payers) elem
    where jsonb_typeof(elem) <> 'object'
       or nullif(trim(elem ->> 'user_id'), '') is null
       or not ((elem ->> 'user_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
       or jsonb_typeof(elem -> 'paid_paise') <> 'number'
       or (elem ->> 'paid_paise') !~ '^\d+$'
       or ((elem ->> 'paid_paise')::bigint <= 0)
  ) then
    raise exception 'Each payer must include a valid participant and positive integer paise amount.';
  end if;

  select
    count(distinct (elem ->> 'user_id')::uuid),
    coalesce(sum((elem ->> 'paid_paise')::bigint), 0)::bigint
  into v_payer_distinct, v_paid_sum
  from jsonb_array_elements(p_payers) elem;

  if v_payer_distinct <> v_payer_count then
    raise exception 'Duplicate payers are not allowed in the same expense.';
  end if;

  if v_paid_sum <> p_amount_paise then
    raise exception 'Paid amounts must add up exactly to the expense total.';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_payers) elem
    where not exists (
      select 1
      from public.event_participants ep
      join public.profiles pr on pr.id = ep.user_id
      where ep.event_id = p_event_id
        and ep.user_id = (elem ->> 'user_id')::uuid
        and pr.is_blocked = false
        and pr.role in ('member', 'admin')
    )
  ) then
    raise exception 'Every payer must be an active participant of this event.';
  end if;

  v_split_type := coalesce(nullif(trim(p_split_type), ''), 'equal');
  if v_split_type not in ('equal', 'custom', 'percentage', 'by_item') then
    raise exception 'Unsupported split type.';
  end if;

  delete from public.expense_payers where expense_id = p_expense_id;
  delete from public.expense_splits where expense_id = p_expense_id;
  delete from public.expense_items where expense_id = p_expense_id;

  insert into public.expense_payers (expense_id, user_id, paid_paise)
  select
    p_expense_id,
    (elem ->> 'user_id')::uuid,
    (elem ->> 'paid_paise')::bigint
  from jsonb_array_elements(p_payers) elem;

  if v_split_type = 'equal' then
    if jsonb_typeof(p_split_data -> 'user_ids') = 'array' then
      select array_agg(uid order by uid::text asc)
      into v_split_ids
      from (
        select distinct (elem #>> '{}')::uuid as uid
        from jsonb_array_elements(p_split_data -> 'user_ids') elem
        where (elem #>> '{}') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      ) s;
    else
      select array_agg(uid order by uid::text asc)
      into v_split_ids
      from (
        select distinct unnest(coalesce(p_split_user_ids, array[]::uuid[])) as uid
      ) s
      where uid is not null;
    end if;

    v_split_count := coalesce(array_length(v_split_ids, 1), 0)::bigint;
    if v_split_count < 1 then
      raise exception 'Pick at least one participant to split this expense with.';
    end if;

    if exists (
      select 1
      from unnest(v_split_ids) as u(uid)
      where not exists (
        select 1
        from public.event_participants ep
        join public.profiles pr on pr.id = ep.user_id
        where ep.event_id = p_event_id
          and ep.user_id = u.uid
          and pr.is_blocked = false
          and pr.role in ('member', 'admin')
      )
    ) then
      raise exception 'Everyone in the split must be an active participant of this event.';
    end if;

    v_base_share := p_amount_paise / v_split_count;
    v_remainder := p_amount_paise % v_split_count;

    insert into public.expense_splits (expense_id, user_id, share_paise, split_type)
    select
      p_expense_id,
      u.uid,
      v_base_share + case when u.ord <= v_remainder then 1 else 0 end,
      'equal'
    from unnest(v_split_ids) with ordinality as u(uid, ord);

    v_normalized_input := jsonb_build_object('user_ids', to_jsonb(v_split_ids));

  elsif v_split_type = 'custom' then
    v_shares_arr := p_split_data -> 'shares';
    if v_shares_arr is null or jsonb_typeof(v_shares_arr) <> 'array' then
      raise exception 'Custom split requires a shares array.';
    end if;

    v_shares_count := jsonb_array_length(v_shares_arr);
    if v_shares_count < 1 then
      raise exception 'Include at least one participant in custom split.';
    end if;

    if exists (
      select 1
      from jsonb_array_elements(v_shares_arr) elem
      where jsonb_typeof(elem) <> 'object'
         or nullif(trim(elem ->> 'user_id'), '') is null
         or not ((elem ->> 'user_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
         or jsonb_typeof(elem -> 'share_paise') <> 'number'
         or (elem ->> 'share_paise') !~ '^\d+$'
         or ((elem ->> 'share_paise')::bigint < 0)
    ) then
      raise exception 'Each custom share must be a valid participant and non-negative integer paise.';
    end if;

    select
      count(distinct (elem ->> 'user_id')::uuid),
      coalesce(sum((elem ->> 'share_paise')::bigint), 0)::bigint
    into v_shares_distinct, v_shares_sum
    from jsonb_array_elements(v_shares_arr) elem;

    if v_shares_distinct <> v_shares_count then
      raise exception 'Duplicate participants are not allowed in custom split.';
    end if;

    if v_shares_sum <> p_amount_paise then
      raise exception 'Custom split shares must add up exactly to the expense total.';
    end if;

    if exists (
      select 1
      from jsonb_array_elements(v_shares_arr) elem
      where not exists (
        select 1
        from public.event_participants ep
        join public.profiles pr on pr.id = ep.user_id
        where ep.event_id = p_event_id
          and ep.user_id = (elem ->> 'user_id')::uuid
          and pr.is_blocked = false
          and pr.role in ('member', 'admin')
      )
    ) then
      raise exception 'Everyone in custom split must be an active participant of this event.';
    end if;

    insert into public.expense_splits (expense_id, user_id, share_paise, split_type)
    select
      p_expense_id,
      (elem ->> 'user_id')::uuid,
      (elem ->> 'share_paise')::bigint,
      'custom'
    from jsonb_array_elements(v_shares_arr) elem
    order by (elem ->> 'user_id') asc;

    v_normalized_input := jsonb_build_object(
      'shares',
      coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'user_id', (elem ->> 'user_id')::uuid,
            'share_paise', (elem ->> 'share_paise')::bigint
          )
          order by (elem ->> 'user_id') asc
        )
        from jsonb_array_elements(v_shares_arr) elem
      ), '[]'::jsonb)
    );

  elsif v_split_type = 'percentage' then
    v_pct_arr := p_split_data -> 'percentages';
    if v_pct_arr is null or jsonb_typeof(v_pct_arr) <> 'array' then
      raise exception 'Percentage split requires a percentages array.';
    end if;

    v_pct_count := jsonb_array_length(v_pct_arr);
    if v_pct_count < 1 then
      raise exception 'Include at least one participant in percentage split.';
    end if;

    if exists (
      select 1
      from jsonb_array_elements(v_pct_arr) elem
      where jsonb_typeof(elem) <> 'object'
         or nullif(trim(elem ->> 'user_id'), '') is null
         or not ((elem ->> 'user_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
         or jsonb_typeof(elem -> 'bps') <> 'number'
         or (elem ->> 'bps') !~ '^\d+$'
         or ((elem ->> 'bps')::bigint < 0)
         or ((elem ->> 'bps')::bigint > 10000)
    ) then
      raise exception 'Each percentage entry must have a valid participant and 0..10000 basis points.';
    end if;

    select
      count(distinct (elem ->> 'user_id')::uuid),
      coalesce(sum((elem ->> 'bps')::bigint), 0)::bigint
    into v_pct_distinct, v_bps_sum
    from jsonb_array_elements(v_pct_arr) elem;

    if v_pct_distinct <> v_pct_count then
      raise exception 'Duplicate participants are not allowed in percentage split.';
    end if;

    if v_bps_sum <> 10000 then
      raise exception 'Percentages must add up to exactly 100%%.';
    end if;

    if exists (
      select 1
      from jsonb_array_elements(v_pct_arr) elem
      where not exists (
        select 1
        from public.event_participants ep
        join public.profiles pr on pr.id = ep.user_id
        where ep.event_id = p_event_id
          and ep.user_id = (elem ->> 'user_id')::uuid
          and pr.is_blocked = false
          and pr.role in ('member', 'admin')
      )
    ) then
      raise exception 'Everyone in percentage split must be an active participant of this event.';
    end if;

    -- Largest-remainder method in pure bigint (ties broken ascending by user_id)
    with raw_pct as (
      select
        (elem ->> 'user_id')::uuid as uid,
        (elem ->> 'bps')::bigint as bps
      from jsonb_array_elements(v_pct_arr) elem
    ),
    calc as (
      select
        uid,
        bps,
        ((p_amount_paise * bps) / 10000)::bigint as floor_share,
        ((p_amount_paise * bps) % 10000)::bigint as rem
      from raw_pct
    ),
    rem_budget as (
      select (p_amount_paise - coalesce(sum(floor_share), 0))::bigint as leftover
      from calc
    ),
    ranked as (
      select
        uid,
        floor_share,
        row_number() over (order by rem desc, uid::text asc) as rn
      from calc
    )
    insert into public.expense_splits (expense_id, user_id, share_paise, split_type)
    select
      p_expense_id,
      r.uid,
      r.floor_share + case when r.rn <= rb.leftover then 1 else 0 end,
      'percentage'
    from ranked r
    cross join rem_budget rb
    order by r.uid::text asc;

    v_normalized_input := jsonb_build_object(
      'percentages',
      coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'user_id', (elem ->> 'user_id')::uuid,
            'bps', (elem ->> 'bps')::bigint
          )
          order by (elem ->> 'user_id') asc
        )
        from jsonb_array_elements(v_pct_arr) elem
      ), '[]'::jsonb)
    );

  elsif v_split_type = 'by_item' then
    v_items_arr := p_split_data -> 'items';
    if v_items_arr is null or jsonb_typeof(v_items_arr) <> 'array' then
      raise exception 'By-item split requires an items array.';
    end if;

    v_items_count := jsonb_array_length(v_items_arr);
    if v_items_count < 1 then
      raise exception 'Add at least one item.';
    end if;

    v_items_sum := 0;
    v_pos := 0;

    for v_item_elem in
      select elem from jsonb_array_elements(v_items_arr) elem
    loop
      if jsonb_typeof(v_item_elem) <> 'object' then
        raise exception 'Each item must be an object.';
      end if;

      v_item_name := trim(coalesce(v_item_elem ->> 'name', ''));
      if char_length(v_item_name) < 1 or char_length(v_item_name) > 80 then
        raise exception 'Each item name must be between 1 and 80 characters.';
      end if;

      if jsonb_typeof(v_item_elem -> 'amount_paise') <> 'number'
         or (v_item_elem ->> 'amount_paise') !~ '^\d+$' then
        raise exception 'Each item amount must be a positive integer paise value.';
      end if;
      v_item_amount := (v_item_elem ->> 'amount_paise')::bigint;
      if v_item_amount <= 0 or v_item_amount > 100000000 then
        raise exception 'Each item amount must be greater than ₹0.';
      end if;

      if jsonb_typeof(v_item_elem -> 'assigned_user_ids') <> 'array' then
        raise exception 'Each item must specify who shared it.';
      end if;

      select array_agg(uid order by uid::text asc)
      into v_item_assignees
      from (
        select distinct (u #>> '{}')::uuid as uid
        from jsonb_array_elements(v_item_elem -> 'assigned_user_ids') u
        where (u #>> '{}') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      ) s;

      if coalesce(array_length(v_item_assignees, 1), 0) < 1 then
        raise exception 'Each item must be assigned to at least one participant.';
      end if;

      if exists (
        select 1
        from unnest(v_item_assignees) as u(uid)
        where not exists (
          select 1
          from public.event_participants ep
          join public.profiles pr on pr.id = ep.user_id
          where ep.event_id = p_event_id
            and ep.user_id = u.uid
            and pr.is_blocked = false
            and pr.role in ('member', 'admin')
        )
      ) then
        raise exception 'All item assignees must be active participants of this event.';
      end if;

      insert into public.expense_items (expense_id, name, amount_paise, assigned_user_ids, position)
      values (p_expense_id, v_item_name, v_item_amount, v_item_assignees, v_pos);

      v_items_sum := v_items_sum + v_item_amount;
      v_pos := v_pos + 1;
    end loop;

    if v_items_sum <> p_amount_paise then
      raise exception 'Item amounts must add up exactly to the expense total.';
    end if;

    -- Split each item equally among its assignees and sum per participant
    with item_assignees as (
      select
        ei.id as item_id,
        ei.amount_paise,
        u.uid,
        count(*) over (partition by ei.id)::bigint as cnt,
        row_number() over (partition by ei.id order by u.uid::text asc)::bigint as ord
      from public.expense_items ei
      cross join lateral (
        select distinct x as uid
        from unnest(ei.assigned_user_ids) as x
      ) u
      where ei.expense_id = p_expense_id
    ),
    item_shares as (
      select
        uid,
        ((amount_paise / cnt) + case when ord <= (amount_paise % cnt) then 1 else 0 end)::bigint as share_paise
      from item_assignees
    )
    insert into public.expense_splits (expense_id, user_id, share_paise, split_type)
    select
      p_expense_id,
      uid,
      sum(share_paise)::bigint,
      'by_item'
    from item_shares
    group by uid
    order by uid::text asc;

    v_normalized_input := jsonb_build_object(
      'items',
      coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'name', ei.name,
            'amount_paise', ei.amount_paise,
            'assigned_user_ids', to_jsonb(ei.assigned_user_ids)
          )
          order by ei.position asc
        )
        from public.expense_items ei
        where ei.expense_id = p_expense_id
      ), '[]'::jsonb)
    );
  end if;

  return v_normalized_input;
end;
$$;

revoke all on function public._write_expense_lines_v2(uuid, uuid, bigint, jsonb, text, jsonb, uuid[]) from public;

-- Drop 6-arg M6 RPC signatures before replacing with clean 8-arg defaults
drop function if exists public.create_expense(uuid, text, bigint, date, jsonb, uuid[]);
drop function if exists public.update_expense(uuid, text, bigint, date, jsonb, uuid[]);

create or replace function public.create_expense(
  p_event_id uuid,
  p_title text,
  p_amount_paise bigint,
  p_expense_date date,
  p_payers jsonb,
  p_split_user_ids uuid[] default null,
  p_split_type text default 'equal',
  p_split_data jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_title text;
  v_event_status text;
  v_expense_id uuid;
  v_split_type text;
  v_normalized_input jsonb;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  select e.status
  into v_event_status
  from public.events e
  where e.id = p_event_id
  for update;

  if not found then
    raise exception 'Event not found.';
  end if;

  if not public.is_event_participant(p_event_id) then
    raise exception 'Only event participants can add expenses.';
  end if;

  if v_event_status <> 'open' then
    raise exception 'This event is closed and cannot be edited.';
  end if;

  v_title := trim(coalesce(p_title, ''));
  if char_length(v_title) < 1 or char_length(v_title) > 80 then
    raise exception 'Expense title must be between 1 and 80 characters.';
  end if;

  if p_amount_paise is null or p_amount_paise <= 0 or p_amount_paise > 100000000 then
    raise exception 'Amount must be between 1 paisa and ₹10,00,000.';
  end if;

  if p_expense_date is null then
    raise exception 'Expense date is required.';
  end if;

  v_split_type := coalesce(nullif(trim(p_split_type), ''), 'equal');

  insert into public.expenses (event_id, title, amount_paise, expense_date, created_by, split_type, split_input)
  values (p_event_id, v_title, p_amount_paise, p_expense_date, v_uid, v_split_type, '{}'::jsonb)
  returning id into v_expense_id;

  v_normalized_input := public._write_expense_lines_v2(
    v_expense_id,
    p_event_id,
    p_amount_paise,
    p_payers,
    v_split_type,
    coalesce(p_split_data, '{}'::jsonb),
    p_split_user_ids
  );

  update public.expenses
  set split_input = v_normalized_input
  where id = v_expense_id;

  perform public._log_event_activity(
    p_event_id,
    v_uid,
    'expense_created',
    'expense',
    v_expense_id,
    jsonb_build_object(
      'title', v_title,
      'amount_paise', p_amount_paise,
      'split_type', v_split_type
    )
  );

  return v_expense_id;
end;
$$;

revoke all on function public.create_expense(uuid, text, bigint, date, jsonb, uuid[], text, jsonb) from public;
grant execute on function public.create_expense(uuid, text, bigint, date, jsonb, uuid[], text, jsonb) to authenticated;

create or replace function public.update_expense(
  p_expense_id uuid,
  p_title text,
  p_amount_paise bigint,
  p_expense_date date,
  p_payers jsonb,
  p_split_user_ids uuid[] default null,
  p_split_type text default 'equal',
  p_split_data jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_title text;
  v_expense record;
  v_event_status text;
  v_split_type text;
  v_normalized_input jsonb;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  select ex.*
  into v_expense
  from public.expenses ex
  where ex.id = p_expense_id
    and ex.deleted_at is null
  for update;

  if not found then
    raise exception 'Expense not found.';
  end if;

  if v_expense.created_by <> v_uid then
    raise exception 'You can only edit expenses you created.';
  end if;

  select e.status
  into v_event_status
  from public.events e
  where e.id = v_expense.event_id
  for update;

  if not public.is_event_participant(v_expense.event_id) then
    raise exception 'Only event participants can edit expenses.';
  end if;

  if v_event_status <> 'open' then
    raise exception 'This event is closed and cannot be edited.';
  end if;

  v_title := trim(coalesce(p_title, ''));
  if char_length(v_title) < 1 or char_length(v_title) > 80 then
    raise exception 'Expense title must be between 1 and 80 characters.';
  end if;

  if p_amount_paise is null or p_amount_paise <= 0 or p_amount_paise > 100000000 then
    raise exception 'Amount must be between 1 paisa and ₹10,00,000.';
  end if;

  if p_expense_date is null then
    raise exception 'Expense date is required.';
  end if;

  v_split_type := coalesce(nullif(trim(p_split_type), ''), 'equal');

  v_normalized_input := public._write_expense_lines_v2(
    p_expense_id,
    v_expense.event_id,
    p_amount_paise,
    p_payers,
    v_split_type,
    coalesce(p_split_data, '{}'::jsonb),
    p_split_user_ids
  );

  update public.expenses
  set
    title = v_title,
    amount_paise = p_amount_paise,
    expense_date = p_expense_date,
    split_type = v_split_type,
    split_input = v_normalized_input,
    updated_at = now()
  where id = p_expense_id;

  perform public._log_event_activity(
    v_expense.event_id,
    v_uid,
    'expense_edited',
    'expense',
    p_expense_id,
    jsonb_build_object(
      'before', jsonb_build_object(
        'title', v_expense.title,
        'amount_paise', v_expense.amount_paise,
        'split_type', v_expense.split_type
      ),
      'after', jsonb_build_object(
        'title', v_title,
        'amount_paise', p_amount_paise,
        'split_type', v_split_type
      )
    )
  );

  return p_expense_id;
end;
$$;

revoke all on function public.update_expense(uuid, text, bigint, date, jsonb, uuid[], text, jsonb) from public;
grant execute on function public.update_expense(uuid, text, bigint, date, jsonb, uuid[], text, jsonb) to authenticated;

create or replace function public.delete_expense(p_expense_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_expense record;
  v_event_status text;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  select ex.*
  into v_expense
  from public.expenses ex
  where ex.id = p_expense_id
    and ex.deleted_at is null
  for update;

  if not found then
    raise exception 'Expense not found.';
  end if;

  if v_expense.created_by <> v_uid then
    raise exception 'You can only delete expenses you created.';
  end if;

  select e.status
  into v_event_status
  from public.events e
  where e.id = v_expense.event_id
  for update;

  if not public.is_event_participant(v_expense.event_id) then
    raise exception 'Only event participants can delete expenses.';
  end if;

  if v_event_status <> 'open' then
    raise exception 'This event is closed and cannot be edited.';
  end if;

  update public.expenses
  set deleted_at = now(), updated_at = now()
  where id = p_expense_id;

  perform public._log_event_activity(
    v_expense.event_id,
    v_uid,
    'expense_deleted',
    'expense',
    p_expense_id,
    jsonb_build_object(
      'title', v_expense.title,
      'amount_paise', v_expense.amount_paise,
      'split_type', v_expense.split_type
    )
  );
end;
$$;

revoke all on function public.delete_expense(uuid) from public;
grant execute on function public.delete_expense(uuid) to authenticated;

-- 5. Settlement RPCs (only confirmed settlements change net balances)

create or replace function public.mark_settlement_paid(
  p_event_id uuid,
  p_to_user uuid,
  p_amount_paise bigint,
  p_method text default 'upi',
  p_reference text default null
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
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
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

  insert into public.settlements (event_id, from_user, to_user, amount_paise, method, status, reference)
  values (p_event_id, v_uid, p_to_user, p_amount_paise, v_method, 'pending', v_ref)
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

revoke all on function public.mark_settlement_paid(uuid, uuid, bigint, text, text) from public;
grant execute on function public.mark_settlement_paid(uuid, uuid, bigint, text, text) to authenticated;

create or replace function public.confirm_settlement(p_settlement_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_settlement record;
  v_from_name text;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  select s.*
  into v_settlement
  from public.settlements s
  where s.id = p_settlement_id
  for update;

  if not found then
    raise exception 'Settlement record not found.';
  end if;

  if not public.is_event_participant(v_settlement.event_id) then
    raise exception 'Only event participants can confirm settlements.';
  end if;

  if v_settlement.to_user <> v_uid then
    raise exception 'Only the receiver can confirm this payment.';
  end if;

  if v_settlement.status <> 'pending' then
    raise exception 'Only pending settlements can be confirmed.';
  end if;

  update public.settlements
  set status = 'confirmed', resolved_at = now()
  where id = p_settlement_id;

  select coalesce(nullif(trim(pr.display_name), ''), 'KSL Friend')
  into v_from_name
  from public.profiles pr
  where pr.id = v_settlement.from_user;

  perform public._log_event_activity(
    v_settlement.event_id,
    v_uid,
    'settlement_confirmed',
    'settlement',
    p_settlement_id,
    jsonb_build_object(
      'from_user', v_settlement.from_user,
      'from_name', v_from_name,
      'amount_paise', v_settlement.amount_paise,
      'method', v_settlement.method
    )
  );
end;
$$;

revoke all on function public.confirm_settlement(uuid) from public;
grant execute on function public.confirm_settlement(uuid) to authenticated;

create or replace function public.reject_settlement(
  p_settlement_id uuid,
  p_reason text default 'Payment not received'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_settlement record;
  v_reason text;
  v_dispute_id uuid;
  v_from_name text;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  select s.*
  into v_settlement
  from public.settlements s
  where s.id = p_settlement_id
  for update;

  if not found then
    raise exception 'Settlement record not found.';
  end if;

  if not public.is_event_participant(v_settlement.event_id) then
    raise exception 'Only event participants can respond to settlements.';
  end if;

  if v_settlement.to_user <> v_uid then
    raise exception 'Only the receiver can reject this payment.';
  end if;

  if v_settlement.status <> 'pending' then
    raise exception 'Only pending settlements can be rejected.';
  end if;

  v_reason := trim(coalesce(nullif(trim(coalesce(p_reason, '')), ''), 'Payment not received'));
  if char_length(v_reason) < 1 or char_length(v_reason) > 300 then
    raise exception 'Reason must be between 1 and 300 characters.';
  end if;

  update public.settlements
  set status = 'rejected', resolved_at = now()
  where id = p_settlement_id;

  insert into public.expense_disputes (event_id, settlement_id, raised_by, reason, status)
  values (v_settlement.event_id, p_settlement_id, v_uid, v_reason, 'open')
  returning id into v_dispute_id;

  select coalesce(nullif(trim(pr.display_name), ''), 'KSL Friend')
  into v_from_name
  from public.profiles pr
  where pr.id = v_settlement.from_user;

  perform public._log_event_activity(
    v_settlement.event_id,
    v_uid,
    'settlement_rejected',
    'settlement',
    p_settlement_id,
    jsonb_build_object(
      'from_user', v_settlement.from_user,
      'from_name', v_from_name,
      'amount_paise', v_settlement.amount_paise,
      'reason', v_reason
    )
  );

  perform public._log_event_activity(
    v_settlement.event_id,
    v_uid,
    'dispute_raised',
    'dispute',
    v_dispute_id,
    jsonb_build_object(
      'settlement_id', p_settlement_id,
      'reason', v_reason
    )
  );

  return v_dispute_id;
end;
$$;

revoke all on function public.reject_settlement(uuid, text) from public;
grant execute on function public.reject_settlement(uuid, text) to authenticated;

create or replace function public.cancel_settlement(p_settlement_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_settlement record;
  v_to_name text;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  select s.*
  into v_settlement
  from public.settlements s
  where s.id = p_settlement_id
  for update;

  if not found then
    raise exception 'Settlement record not found.';
  end if;

  if not public.is_event_participant(v_settlement.event_id) then
    raise exception 'Only event participants can cancel settlements.';
  end if;

  if v_settlement.from_user <> v_uid then
    raise exception 'Only the payer can cancel this payment.';
  end if;

  if v_settlement.status <> 'pending' then
    raise exception 'Only pending settlements can be cancelled.';
  end if;

  update public.settlements
  set status = 'cancelled', resolved_at = now()
  where id = p_settlement_id;

  select coalesce(nullif(trim(pr.display_name), ''), 'KSL Friend')
  into v_to_name
  from public.profiles pr
  where pr.id = v_settlement.to_user;

  perform public._log_event_activity(
    v_settlement.event_id,
    v_uid,
    'settlement_cancelled',
    'settlement',
    p_settlement_id,
    jsonb_build_object(
      'to_user', v_settlement.to_user,
      'to_name', v_to_name,
      'amount_paise', v_settlement.amount_paise
    )
  );
end;
$$;

revoke all on function public.cancel_settlement(uuid) from public;
grant execute on function public.cancel_settlement(uuid) to authenticated;

-- 6. Dispute RPCs

create or replace function public.raise_dispute(
  p_event_id uuid,
  p_expense_id uuid default null,
  p_settlement_id uuid default null,
  p_reason text default ''
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_reason text;
  v_dispute_id uuid;
  v_target_title text;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  if not public.is_event_participant(p_event_id) then
    raise exception 'Only event participants can raise disputes.';
  end if;

  if (p_expense_id is null and p_settlement_id is null)
     or (p_expense_id is not null and p_settlement_id is not null) then
    raise exception 'Dispute must target either one expense or one settlement.';
  end if;

  v_reason := trim(coalesce(p_reason, ''));
  if char_length(v_reason) < 1 or char_length(v_reason) > 300 then
    raise exception 'Reason must be between 1 and 300 characters.';
  end if;

  if p_expense_id is not null then
    select ex.title
    into v_target_title
    from public.expenses ex
    where ex.id = p_expense_id
      and ex.event_id = p_event_id
      and ex.deleted_at is null;

    if not found then
      raise exception 'Expense not found in this event.';
    end if;
  else
    if not exists (
      select 1
      from public.settlements s
      where s.id = p_settlement_id
        and s.event_id = p_event_id
    ) then
      raise exception 'Settlement not found in this event.';
    end if;
  end if;

  insert into public.expense_disputes (event_id, expense_id, settlement_id, raised_by, reason, status)
  values (p_event_id, p_expense_id, p_settlement_id, v_uid, v_reason, 'open')
  returning id into v_dispute_id;

  perform public._log_event_activity(
    p_event_id,
    v_uid,
    'dispute_raised',
    'dispute',
    v_dispute_id,
    jsonb_build_object(
      'expense_id', p_expense_id,
      'expense_title', v_target_title,
      'settlement_id', p_settlement_id,
      'reason', v_reason
    )
  );

  return v_dispute_id;
end;
$$;

revoke all on function public.raise_dispute(uuid, uuid, uuid, text) from public;
grant execute on function public.raise_dispute(uuid, uuid, uuid, text) to authenticated;

create or replace function public.resolve_dispute(
  p_dispute_id uuid,
  p_resolution_note text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_dispute record;
  v_event_creator uuid;
  v_expense_creator uuid;
  v_note text;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  select d.*
  into v_dispute
  from public.expense_disputes d
  where d.id = p_dispute_id
  for update;

  if not found then
    raise exception 'Dispute not found.';
  end if;

  if not public.is_event_participant(v_dispute.event_id) then
    raise exception 'Only event participants can view or resolve disputes.';
  end if;

  if v_dispute.status <> 'open' then
    raise exception 'This dispute is already resolved.';
  end if;

  select e.created_by into v_event_creator from public.events e where e.id = v_dispute.event_id;
  if v_dispute.expense_id is not null then
    select ex.created_by into v_expense_creator from public.expenses ex where ex.id = v_dispute.expense_id;
  end if;

  if v_uid <> v_event_creator and (v_expense_creator is null or v_uid <> v_expense_creator) then
    raise exception 'Only the event creator or expense creator can resolve this dispute.';
  end if;

  v_note := trim(coalesce(p_resolution_note, ''));
  if char_length(v_note) < 1 or char_length(v_note) > 300 then
    raise exception 'Resolution note must be between 1 and 300 characters.';
  end if;

  update public.expense_disputes
  set
    status = 'resolved',
    resolution_note = v_note,
    resolved_by = v_uid,
    resolved_at = now()
  where id = p_dispute_id;

  perform public._log_event_activity(
    v_dispute.event_id,
    v_uid,
    'dispute_resolved',
    'dispute',
    p_dispute_id,
    jsonb_build_object(
      'expense_id', v_dispute.expense_id,
      'settlement_id', v_dispute.settlement_id,
      'resolution_note', v_note
    )
  );
end;
$$;

revoke all on function public.resolve_dispute(uuid, text) from public;
grant execute on function public.resolve_dispute(uuid, text) to authenticated;

-- 7. Update balances, my_events, and participants RPCs to include confirmed settlements cleanly

drop function if exists public.get_event_balances(uuid);
create or replace function public.get_event_balances(p_event_id uuid)
returns table (
  user_id uuid,
  display_name text,
  avatar_url text,
  paid_paise bigint,
  owed_paise bigint,
  settled_paid_paise bigint,
  settled_received_paise bigint,
  net_paise bigint
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_event_participant(p_event_id) then
    raise exception 'Only event participants can view balances.';
  end if;

  return query
  with paid_totals as (
    select
      ep.user_id,
      coalesce(sum(ep.paid_paise), 0)::bigint as paid_paise
    from public.expense_payers ep
    join public.expenses ex on ex.id = ep.expense_id
    where ex.event_id = p_event_id
      and ex.deleted_at is null
    group by ep.user_id
  ),
  owed_totals as (
    select
      es.user_id,
      coalesce(sum(es.share_paise), 0)::bigint as owed_paise
    from public.expense_splits es
    join public.expenses ex on ex.id = es.expense_id
    where ex.event_id = p_event_id
      and ex.deleted_at is null
    group by es.user_id
  ),
  settled_out as (
    select
      s.from_user as user_id,
      coalesce(sum(s.amount_paise), 0)::bigint as settled_paid_paise
    from public.settlements s
    where s.event_id = p_event_id
      and s.status = 'confirmed'
    group by s.from_user
  ),
  settled_in as (
    select
      s.to_user as user_id,
      coalesce(sum(s.amount_paise), 0)::bigint as settled_received_paise
    from public.settlements s
    where s.event_id = p_event_id
      and s.status = 'confirmed'
    group by s.to_user
  )
  select
    evp.user_id,
    coalesce(nullif(trim(pr.display_name), ''), 'KSL Friend') as display_name,
    pr.avatar_url,
    coalesce(p.paid_paise, 0)::bigint as paid_paise,
    coalesce(o.owed_paise, 0)::bigint as owed_paise,
    coalesce(so.settled_paid_paise, 0)::bigint as settled_paid_paise,
    coalesce(si.settled_received_paise, 0)::bigint as settled_received_paise,
    (
      (coalesce(p.paid_paise, 0) - coalesce(o.owed_paise, 0))
      + coalesce(so.settled_paid_paise, 0)
      - coalesce(si.settled_received_paise, 0)
    )::bigint as net_paise
  from public.event_participants evp
  join public.profiles pr on pr.id = evp.user_id
  left join paid_totals p on p.user_id = evp.user_id
  left join owed_totals o on o.user_id = evp.user_id
  left join settled_out so on so.user_id = evp.user_id
  left join settled_in si on si.user_id = evp.user_id
  where evp.event_id = p_event_id
  order by net_paise desc, display_name asc, evp.user_id asc;
end;
$$;

revoke all on function public.get_event_balances(uuid) from public;
grant execute on function public.get_event_balances(uuid) to authenticated;

drop function if exists public.get_my_events();
create or replace function public.get_my_events()
returns table (
  id uuid,
  name text,
  event_date date,
  created_by uuid,
  status text,
  created_at timestamptz,
  participant_count bigint,
  total_spent_paise bigint,
  my_net_paise bigint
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
  select
    ev.id,
    ev.name,
    ev.event_date,
    ev.created_by,
    ev.status,
    ev.created_at,
    (
      select count(*)::bigint
      from public.event_participants ep_cnt
      where ep_cnt.event_id = ev.id
    ) as participant_count,
    (
      select coalesce(sum(ex.amount_paise), 0)::bigint
      from public.expenses ex
      where ex.event_id = ev.id
        and ex.deleted_at is null
    ) as total_spent_paise,
    (
      coalesce((
        select sum(pay.paid_paise)
        from public.expense_payers pay
        join public.expenses ex on ex.id = pay.expense_id
        where ex.event_id = ev.id
          and ex.deleted_at is null
          and pay.user_id = v_uid
      ), 0)
      -
      coalesce((
        select sum(spl.share_paise)
        from public.expense_splits spl
        join public.expenses ex on ex.id = spl.expense_id
        where ex.event_id = ev.id
          and ex.deleted_at is null
          and spl.user_id = v_uid
      ), 0)
      +
      coalesce((
        select sum(s.amount_paise)
        from public.settlements s
        where s.event_id = ev.id
          and s.status = 'confirmed'
          and s.from_user = v_uid
      ), 0)
      -
      coalesce((
        select sum(s.amount_paise)
        from public.settlements s
        where s.event_id = ev.id
          and s.status = 'confirmed'
          and s.to_user = v_uid
      ), 0)
    )::bigint as my_net_paise
  from public.events ev
  where exists (
    select 1
    from public.event_participants mine
    where mine.event_id = ev.id
      and mine.user_id = v_uid
  )
  order by ev.event_date desc, ev.created_at desc;
end;
$$;

revoke all on function public.get_my_events() from public;
grant execute on function public.get_my_events() to authenticated;

create or replace function public.get_event_participants(p_event_id uuid)
returns table (
  user_id uuid,
  display_name text,
  avatar_url text,
  role text,
  is_creator boolean,
  has_expenses boolean
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_event_participant(p_event_id) then
    raise exception 'Only event participants can view event people.';
  end if;

  return query
  select
    ep.user_id,
    coalesce(nullif(trim(pr.display_name), ''), 'KSL Friend') as display_name,
    pr.avatar_url,
    pr.role,
    (ev.created_by = ep.user_id) as is_creator,
    (
      exists (
        select 1
        from public.expense_payers pay
        join public.expenses ex on ex.id = pay.expense_id
        where ex.event_id = p_event_id
          and pay.user_id = ep.user_id
      )
      or exists (
        select 1
        from public.expense_splits spl
        join public.expenses ex on ex.id = spl.expense_id
        where ex.event_id = p_event_id
          and spl.user_id = ep.user_id
      )
      or exists (
        select 1
        from public.settlements s
        where s.event_id = p_event_id
          and (s.from_user = ep.user_id or s.to_user = ep.user_id)
      )
    ) as has_expenses
  from public.event_participants ep
  join public.events ev on ev.id = ep.event_id
  join public.profiles pr on pr.id = ep.user_id
  where ep.event_id = p_event_id
  order by is_creator desc, display_name asc, ep.user_id asc;
end;
$$;

-- ============================================================================
-- SQL CHECK SCRIPT (identical test vectors to src/lib/money.test.js)
-- Run inside a rolled-back transaction in Supabase SQL Editor if you want to verify math:
--
-- begin;
--   -- 1) Percentage 33.33 / 33.33 / 33.34 of 100 paise -> 33, 33, 34; and of 10001 -> 3333, 3333, 3335
--   with raw_pct as (
--     select * from (values
--       ('00000000-0000-0000-0000-000000000001'::uuid, 3333::bigint),
--       ('00000000-0000-0000-0000-000000000002'::uuid, 3333::bigint),
--       ('00000000-0000-0000-0000-000000000003'::uuid, 3334::bigint)
--     ) as t(uid, bps)
--   ),
--   calc as (
--     select uid, (100 * bps) / 10000 as f, (100 * bps) % 10000 as rem from raw_pct
--   ),
--   rb as (select 100 - sum(f) as leftover from calc),
--   ranked as (select uid, f, row_number() over (order by rem desc, uid::text asc) as rn from calc)
--   select uid, f + case when rn <= rb.leftover then 1 else 0 end as share from ranked cross join rb order by uid;
--
--   -- 2) 50/50 of 1 paise -> 1 to smallest uuid, 0 to larger uuid
--   with raw_pct as (
--     select * from (values
--       ('00000000-0000-0000-0000-000000000002'::uuid, 5000::bigint),
--       ('00000000-0000-0000-0000-000000000001'::uuid, 5000::bigint)
--     ) as t(uid, bps)
--   ),
--   calc as (
--     select uid, (1 * bps) / 10000 as f, (1 * bps) % 10000 as rem from raw_pct
--   ),
--   rb as (select 1 - sum(f) as leftover from calc),
--   ranked as (select uid, f, row_number() over (order by rem desc, uid::text asc) as rn from calc)
--   select uid, f + case when rn <= rb.leftover then 1 else 0 end as share from ranked cross join rb order by uid;
-- rollback;
-- ============================================================================

