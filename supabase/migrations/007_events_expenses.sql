-- ============================================================================
-- Milestone 6: Events & Expenses (Equal Split + Balances, Integer Paise)
-- Paste this entire file into Supabase Dashboard -> SQL Editor -> New query
-- ============================================================================

-- 1. Tables: events, event_participants, expenses, expense_payers, expense_splits

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 80),
  event_date date not null,
  created_by uuid not null references public.profiles(id),
  status text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now()
);

create index if not exists events_date_created_idx
  on public.events (event_date desc, created_at desc);

create table if not exists public.event_participants (
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

create index if not exists event_participants_user_idx
  on public.event_participants (user_id, event_id);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 80),
  amount_paise bigint not null check (amount_paise > 0 and amount_paise <= 100000000),
  expense_date date not null,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists expenses_event_active_idx
  on public.expenses (event_id, expense_date desc, created_at desc)
  where deleted_at is null;

create table if not exists public.expense_payers (
  expense_id uuid not null references public.expenses(id) on delete cascade,
  user_id uuid not null references public.profiles(id),
  paid_paise bigint not null check (paid_paise > 0),
  primary key (expense_id, user_id)
);

create index if not exists expense_payers_user_idx
  on public.expense_payers (user_id);

create table if not exists public.expense_splits (
  expense_id uuid not null references public.expenses(id) on delete cascade,
  user_id uuid not null references public.profiles(id),
  share_paise bigint not null check (share_paise >= 0),
  split_type text not null default 'equal'
    check (split_type in ('equal', 'custom', 'percentage', 'by_item')),
  primary key (expense_id, user_id)
);

create index if not exists expense_splits_user_idx
  on public.expense_splits (user_id);

-- 2. Participant Helper Function

create or replace function public.is_event_participant(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.get_my_role() in ('member', 'admin')
    and exists (
      select 1
      from public.event_participants ep
      where ep.event_id = p_event_id
        and ep.user_id = auth.uid()
    );
$$;

revoke all on function public.is_event_participant(uuid) from public;
grant execute on function public.is_event_participant(uuid) to authenticated;

-- 3. Integrity & Lifecycle Triggers

-- 3a. Auto-add event creator to event_participants on creation
create or replace function public.add_event_creator_participant()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.event_participants (event_id, user_id)
  values (new.id, new.created_by)
  on conflict (event_id, user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists after_event_insert_add_creator on public.events;
create trigger after_event_insert_add_creator
  after insert on public.events
  for each row
  execute function public.add_event_creator_participant();

-- 3b. Protect immutable event columns (id, created_by, created_at) and clean name
create or replace function public.protect_event_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.id is distinct from old.id
     or new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at then
    raise exception 'Permission denied: cannot modify immutable event fields.';
  end if;
  new.name := trim(new.name);
  return new;
end;
$$;

drop trigger if exists before_event_update_protect on public.events;
create trigger before_event_update_protect
  before update on public.events
  for each row
  execute function public.protect_event_columns();

-- 3c. Clean event name on insert
create or replace function public.clean_event_on_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.name := trim(new.name);
  return new;
end;
$$;

drop trigger if exists before_event_insert_clean on public.events;
create trigger before_event_insert_clean
  before insert on public.events
  for each row
  execute function public.clean_event_on_insert();

-- 3d. Only active members/admins (never visitors or blocked users) can be participants
create or replace function public.enforce_eligible_event_participant()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
  v_blocked boolean;
begin
  select pr.role, pr.is_blocked
  into v_role, v_blocked
  from public.profiles pr
  where pr.id = new.user_id;

  if not found or v_blocked is distinct from false or v_role not in ('member', 'admin') then
    raise exception 'Only active members and admins can join events.';
  end if;

  return new;
end;
$$;

drop trigger if exists check_eligible_event_participant on public.event_participants;
create trigger check_eligible_event_participant
  before insert or update on public.event_participants
  for each row
  execute function public.enforce_eligible_event_participant();

-- 3e. Block removing the event creator or anyone in any payer/split row
create or replace function public.prevent_removing_busy_participant()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Allow cascade cleanup if the parent event itself has already been deleted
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
  ) then
    raise exception 'Cannot remove a participant who is part of an expense.';
  end if;

  return old;
end;
$$;

drop trigger if exists check_remove_event_participant on public.event_participants;
create trigger check_remove_event_participant
  before delete on public.event_participants
  for each row
  execute function public.prevent_removing_busy_participant();

-- 3f. Ensure every payer and split user is a participant of that expense's event
create or replace function public.enforce_expense_line_participant()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event_id uuid;
begin
  select e.event_id
  into v_event_id
  from public.expenses e
  where e.id = new.expense_id;

  if not found then
    raise exception 'Expense does not exist.';
  end if;

  if not exists (
    select 1
    from public.event_participants ep
    where ep.event_id = v_event_id
      and ep.user_id = new.user_id
  ) then
    raise exception 'Every payer and split member must be a participant of this event.';
  end if;

  return new;
end;
$$;

drop trigger if exists check_expense_payer_participant on public.expense_payers;
create trigger check_expense_payer_participant
  before insert or update on public.expense_payers
  for each row
  execute function public.enforce_expense_line_participant();

drop trigger if exists check_expense_split_participant on public.expense_splits;
create trigger check_expense_split_participant
  before insert or update on public.expense_splits
  for each row
  execute function public.enforce_expense_line_participant();

-- 3g. Deferred integrity triggers verifying exact integer paise sums at commit time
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

drop trigger if exists verify_expense_totals_on_expense on public.expenses;
create constraint trigger verify_expense_totals_on_expense
  after insert or update on public.expenses
  deferrable initially deferred
  for each row
  execute function public.verify_expense_totals_from_expense();

drop trigger if exists verify_expense_totals_on_payers on public.expense_payers;
create constraint trigger verify_expense_totals_on_payers
  after insert or update or delete on public.expense_payers
  deferrable initially deferred
  for each row
  execute function public.verify_expense_totals_from_line();

drop trigger if exists verify_expense_totals_on_splits on public.expense_splits;
create constraint trigger verify_expense_totals_on_splits
  after insert or update or delete on public.expense_splits
  deferrable initially deferred
  for each row
  execute function public.verify_expense_totals_from_line();

-- 4. Row-Level Security (RLS)
--    - Only active (non-blocked member/admin) participants of an event can read it.
--    - Admin has NO special access to events they are not part of.
--    - No direct inserts/updates/deletes on expenses, expense_payers, or expense_splits.

alter table public.events enable row level security;
alter table public.event_participants enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_payers enable row level security;
alter table public.expense_splits enable row level security;

-- events RLS
drop policy if exists "Participants can read their events" on public.events;
create policy "Participants can read their events"
  on public.events
  for select
  to authenticated
  using (
    public.get_my_role() in ('member', 'admin')
    and (
      public.is_event_participant(id)
      or created_by = auth.uid()
    )
  );

drop policy if exists "Members can create own events" on public.events;
create policy "Members can create own events"
  on public.events
  for insert
  to authenticated
  with check (
    auth.uid() = created_by
    and public.get_my_role() in ('member', 'admin')
  );

drop policy if exists "Creators can update own events" on public.events;
create policy "Creators can update own events"
  on public.events
  for update
  to authenticated
  using (
    auth.uid() = created_by
    and public.get_my_role() in ('member', 'admin')
  )
  with check (
    auth.uid() = created_by
    and public.get_my_role() in ('member', 'admin')
  );

-- event_participants RLS
drop policy if exists "Participants can read event roster" on public.event_participants;
create policy "Participants can read event roster"
  on public.event_participants
  for select
  to authenticated
  using (public.is_event_participant(event_id));

drop policy if exists "Creators can add participants" on public.event_participants;
create policy "Creators can add participants"
  on public.event_participants
  for insert
  to authenticated
  with check (
    public.get_my_role() in ('member', 'admin')
    and exists (
      select 1
      from public.events e
      where e.id = event_id
        and e.created_by = auth.uid()
    )
  );

drop policy if exists "Creators can remove eligible participants" on public.event_participants;
create policy "Creators can remove eligible participants"
  on public.event_participants
  for delete
  to authenticated
  using (
    public.get_my_role() in ('member', 'admin')
    and exists (
      select 1
      from public.events e
      where e.id = event_id
        and e.created_by = auth.uid()
    )
  );

-- expenses, expense_payers, expense_splits RLS (SELECT only for participants; writes only via RPCs)
drop policy if exists "Participants can read expenses" on public.expenses;
create policy "Participants can read expenses"
  on public.expenses
  for select
  to authenticated
  using (public.is_event_participant(event_id));

drop policy if exists "Participants can read expense payers" on public.expense_payers;
create policy "Participants can read expense payers"
  on public.expense_payers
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

drop policy if exists "Participants can read expense splits" on public.expense_splits;
create policy "Participants can read expense splits"
  on public.expense_splits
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

-- 5. SECURITY DEFINER RPCs

-- 5a. Helper to write payers & deterministic equal splits cleanly inside create/update
create or replace function public._write_equal_expense_lines(
  p_expense_id uuid,
  p_event_id uuid,
  p_amount_paise bigint,
  p_payers jsonb,
  p_split_user_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payer_count int;
  v_payer_distinct int;
  v_paid_sum bigint;
  v_split_ids uuid[];
  v_split_count bigint;
  v_base_share bigint;
  v_remainder bigint;
begin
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

  select array_agg(uid order by uid::text asc)
  into v_split_ids
  from (
    select distinct unnest(coalesce(p_split_user_ids, array[]::uuid[])) as uid
  ) s
  where uid is not null;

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

  delete from public.expense_payers where expense_id = p_expense_id;
  delete from public.expense_splits where expense_id = p_expense_id;

  insert into public.expense_payers (expense_id, user_id, paid_paise)
  select
    p_expense_id,
    (elem ->> 'user_id')::uuid,
    (elem ->> 'paid_paise')::bigint
  from jsonb_array_elements(p_payers) elem;

  v_base_share := p_amount_paise / v_split_count;
  v_remainder := p_amount_paise % v_split_count;

  insert into public.expense_splits (expense_id, user_id, share_paise, split_type)
  select
    p_expense_id,
    u.uid,
    v_base_share + case when u.ord <= v_remainder then 1 else 0 end,
    'equal'
  from unnest(v_split_ids) with ordinality as u(uid, ord);
end;
$$;

revoke all on function public._write_equal_expense_lines(uuid, uuid, bigint, jsonb, uuid[]) from public;

-- 5b. create_expense
create or replace function public.create_expense(
  p_event_id uuid,
  p_title text,
  p_amount_paise bigint,
  p_expense_date date,
  p_payers jsonb,
  p_split_user_ids uuid[]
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

  insert into public.expenses (event_id, title, amount_paise, expense_date, created_by)
  values (p_event_id, v_title, p_amount_paise, p_expense_date, v_uid)
  returning id into v_expense_id;

  perform public._write_equal_expense_lines(
    v_expense_id,
    p_event_id,
    p_amount_paise,
    p_payers,
    p_split_user_ids
  );

  return v_expense_id;
end;
$$;

revoke all on function public.create_expense(uuid, text, bigint, date, jsonb, uuid[]) from public;
grant execute on function public.create_expense(uuid, text, bigint, date, jsonb, uuid[]) to authenticated;

-- 5c. update_expense
create or replace function public.update_expense(
  p_expense_id uuid,
  p_title text,
  p_amount_paise bigint,
  p_expense_date date,
  p_payers jsonb,
  p_split_user_ids uuid[]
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

  update public.expenses
  set
    title = v_title,
    amount_paise = p_amount_paise,
    expense_date = p_expense_date,
    updated_at = now()
  where id = p_expense_id;

  perform public._write_equal_expense_lines(
    p_expense_id,
    v_expense.event_id,
    p_amount_paise,
    p_payers,
    p_split_user_ids
  );

  return p_expense_id;
end;
$$;

revoke all on function public.update_expense(uuid, text, bigint, date, jsonb, uuid[]) from public;
grant execute on function public.update_expense(uuid, text, bigint, date, jsonb, uuid[]) to authenticated;

-- 5d. delete_expense (soft delete by expense creator while event is open)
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
end;
$$;

revoke all on function public.delete_expense(uuid) from public;
grant execute on function public.delete_expense(uuid) to authenticated;

-- 5e. get_event_balances(p_event_id)
create or replace function public.get_event_balances(p_event_id uuid)
returns table (
  user_id uuid,
  display_name text,
  avatar_url text,
  paid_paise bigint,
  owed_paise bigint,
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
  )
  select
    evp.user_id,
    coalesce(nullif(trim(pr.display_name), ''), 'KSL Friend') as display_name,
    pr.avatar_url,
    coalesce(p.paid_paise, 0)::bigint as paid_paise,
    coalesce(o.owed_paise, 0)::bigint as owed_paise,
    (coalesce(p.paid_paise, 0) - coalesce(o.owed_paise, 0))::bigint as net_paise
  from public.event_participants evp
  join public.profiles pr on pr.id = evp.user_id
  left join paid_totals p on p.user_id = evp.user_id
  left join owed_totals o on o.user_id = evp.user_id
  where evp.event_id = p_event_id
  order by net_paise desc, display_name asc, evp.user_id asc;
end;
$$;

revoke all on function public.get_event_balances(uuid) from public;
grant execute on function public.get_event_balances(uuid) to authenticated;

-- 5f. get_my_events(): returns caller's events with participant count, total spent, and caller's net balance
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

-- 5g. get_event_participants(p_event_id): lists roster with flag indicating expense history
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
    ) as has_expenses
  from public.event_participants ep
  join public.events ev on ev.id = ep.event_id
  join public.profiles pr on pr.id = ep.user_id
  where ep.event_id = p_event_id
  order by is_creator desc, display_name asc, ep.user_id asc;
end;
$$;

revoke all on function public.get_event_participants(uuid) from public;
grant execute on function public.get_event_participants(uuid) to authenticated;

