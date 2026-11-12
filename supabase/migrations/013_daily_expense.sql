-- ============================================================================
-- Milestone 11: Daily Expense (IST Timeline, Summary, Mini-Events & Splits Reuse)
-- Paste this entire file into Supabase Dashboard -> SQL Editor -> New query
-- ============================================================================

-- 1. Schema extensions: events.kind ('occasion' | 'daily'); expenses.category, spent_at, note

alter table public.events
  add column if not exists kind text not null default 'occasion'
    check (kind in ('occasion', 'daily'));

create index if not exists events_kind_date_created_idx
  on public.events (kind, event_date desc, created_at desc);

alter table public.expenses
  add column if not exists category text
    check (
      category is null
      or (
        char_length(trim(category)) between 1 and 40
        and trim(category) = category
        and category ~ '^[a-z0-9_-]+$'
      )
    ),
  add column if not exists spent_at timestamptz not null default now(),
  add column if not exists note text
    check (note is null or char_length(trim(note)) <= 200);

set constraints all immediate;

create index if not exists expenses_spent_at_active_idx
  on public.expenses (spent_at desc)
  where deleted_at is null;

-- Keep legacy occasion expenses' spent_at equal to created_at (idempotent on re-run;
-- placed AFTER index creation because expenses has a deferred constraint trigger)
update public.expenses ex
set spent_at = ex.created_at
from public.events ev
where ex.event_id = ev.id
  and ev.kind = 'occasion'
  and ex.spent_at is distinct from ex.created_at;

-- 2. Protect immutable kind on events & mark daily entries cleanly in activity log

create or replace function public.protect_event_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.id is distinct from old.id
     or new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at
     or new.kind is distinct from old.kind then
    raise exception 'Permission denied: cannot modify immutable event fields.';
  end if;
  new.name := trim(new.name);
  return new;
end;
$$;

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
declare
  v_event_kind text;
  v_details jsonb;
begin
  if p_event_id is null or p_actor_id is null then
    return;
  end if;

  select e.kind
  into v_event_kind
  from public.events e
  where e.id = p_event_id;

  v_details := coalesce(p_details, '{}'::jsonb);
  if v_event_kind = 'daily' then
    v_details := v_details || jsonb_build_object('event_kind', 'daily');
  end if;

  insert into public.event_activity (event_id, actor_id, action, entity_type, entity_id, details)
  values (p_event_id, p_actor_id, p_action, p_entity_type, p_entity_id, v_details);
end;
$$;

revoke all on function public._log_event_activity(uuid, uuid, text, text, uuid, jsonb) from public;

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
    -- Daily mini-events log expense_created directly right inside the same transaction
    if new.kind = 'daily' then
      return new;
    end if;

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
    if new.name is distinct from old.name and new.kind <> 'daily' then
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
  v_kind text;
  v_created_at timestamptz;
begin
  if tg_op = 'INSERT' then
    select e.created_by, e.kind, e.created_at
    into v_creator, v_kind, v_created_at
    from public.events e
    where e.id = new.event_id;

    -- Skip creator self-enrollment and initial daily mini-event participant seeding
    if (v_creator = new.user_id and coalesce(auth.uid(), v_creator) = new.user_id)
       or (v_kind = 'daily' and (now() - v_created_at) < interval '2 seconds') then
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

-- 3. Abuse limit trigger: max 50 daily entries per user per IST calendar day

create or replace function public.enforce_daily_expense_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today_count int;
begin
  if new.kind <> 'daily' then
    return new;
  end if;

  select count(*)
  into v_today_count
  from public.events e
  where e.created_by = new.created_by
    and e.kind = 'daily'
    and (e.created_at at time zone 'Asia/Kolkata')::date
      = (coalesce(new.created_at, now()) at time zone 'Asia/Kolkata')::date;

  if v_today_count >= 50 then
    raise exception 'Daily limit reached: you can add at most 50 daily expenses per day.';
  end if;

  return new;
end;
$$;

drop trigger if exists check_daily_expense_limit on public.events;
create trigger check_daily_expense_limit
  before insert on public.events
  for each row
  when (new.kind = 'daily')
  execute function public.enforce_daily_expense_limit();

-- 4. Keep /expenses limited strictly to kind = 'occasion' (daily entries never appear there)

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
  where ev.kind = 'occasion'
    and exists (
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

-- 5. Daily Expense Creation & Editing RPCs (reusing existing create_expense / update_expense server engine)

create or replace function public.create_daily_expense(
  title text,
  category text,
  amount_paise bigint,
  spent_at timestamptz,
  payers jsonb,
  split_type text,
  split_data jsonb,
  participant_ids uuid[],
  note text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_title text;
  v_category text;
  v_amount_paise bigint;
  v_spent_at timestamptz;
  v_split_type text;
  v_note text;
  v_ist_date date;
  v_participants uuid[];
  v_participant_count int;
  v_invalid_count int;
  v_event_id uuid;
  v_expense_id uuid;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  v_title := trim(coalesce(title, ''));
  if char_length(v_title) < 1 or char_length(v_title) > 80 then
    raise exception 'Title must be between 1 and 80 characters.';
  end if;

  v_category := nullif(lower(trim(coalesce(category, ''))), '');
  if v_category is not null and (char_length(v_category) > 40 or v_category !~ '^[a-z0-9_-]+$') then
    raise exception 'Invalid daily expense category.';
  end if;

  v_amount_paise := amount_paise;
  if v_amount_paise is null or v_amount_paise <= 0 or v_amount_paise > 100000000 then
    raise exception 'Amount must be between 1 paisa and ₹10,00,000.';
  end if;

  v_spent_at := coalesce(spent_at, now());
  if v_spent_at > now() + interval '1 day' then
    raise exception 'Time cannot be more than 1 day in the future.';
  end if;

  v_note := nullif(trim(coalesce(note, '')), '');
  if v_note is not null and char_length(v_note) > 200 then
    raise exception 'Note must be 200 characters or less.';
  end if;

  select array_agg(u.uid order by u.uid::text asc)
  into v_participants
  from (
    select v_uid as uid
    union
    select distinct x as uid
    from unnest(coalesce(participant_ids, array[]::uuid[])) as x
    where x is not null
  ) u;

  v_participant_count := coalesce(array_length(v_participants, 1), 0);
  if v_participant_count < 1 or v_participant_count > 15 then
    raise exception 'Daily expenses can include at most 15 people.';
  end if;

  select count(*)
  into v_invalid_count
  from unnest(v_participants) as u(uid)
  where not exists (
    select 1
    from public.profiles pr
    where pr.id = u.uid
      and pr.is_blocked = false
      and pr.role in ('member', 'admin')
  );

  if v_invalid_count > 0 then
    raise exception 'Only active members and admins can be included.';
  end if;

  v_ist_date := (v_spent_at at time zone 'Asia/Kolkata')::date;
  v_split_type := coalesce(nullif(trim(split_type), ''), 'equal');

  insert into public.events (name, event_date, created_by, status, kind)
  values (v_title, v_ist_date, v_uid, 'open', 'daily')
  returning id into v_event_id;

  insert into public.event_participants (event_id, user_id)
  select v_event_id, u.uid
  from unnest(v_participants) as u(uid)
  on conflict (event_id, user_id) do nothing;

  v_expense_id := public.create_expense(
    v_event_id,
    v_title,
    v_amount_paise,
    v_ist_date,
    payers,
    null,
    v_split_type,
    coalesce(split_data, '{}'::jsonb)
  );

  update public.expenses ex
  set
    category = coalesce(v_category, 'other'),
    spent_at = v_spent_at,
    note = v_note
  where ex.id = v_expense_id;

  return v_expense_id;
end;
$$;

revoke all on function public.create_daily_expense(text, text, bigint, timestamptz, jsonb, text, jsonb, uuid[], text) from public;
grant execute on function public.create_daily_expense(text, text, bigint, timestamptz, jsonb, text, jsonb, uuid[], text) to authenticated;

create or replace function public.update_daily_expense(
  p_expense_id uuid,
  title text,
  category text,
  amount_paise bigint,
  spent_at timestamptz,
  payers jsonb,
  split_type text,
  split_data jsonb,
  participant_ids uuid[],
  note text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_expense record;
  v_event record;
  v_title text;
  v_category text;
  v_amount_paise bigint;
  v_spent_at timestamptz;
  v_split_type text;
  v_note text;
  v_ist_date date;
  v_participants uuid[];
  v_participant_count int;
  v_invalid_count int;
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

  select e.*
  into v_event
  from public.events e
  where e.id = v_expense.event_id
  for update;

  if not found or v_event.kind <> 'daily' then
    raise exception 'Daily entry not found.';
  end if;

  if v_event.status <> 'open' then
    raise exception 'This entry cannot be edited.';
  end if;

  v_title := trim(coalesce(title, ''));
  if char_length(v_title) < 1 or char_length(v_title) > 80 then
    raise exception 'Title must be between 1 and 80 characters.';
  end if;

  v_category := nullif(lower(trim(coalesce(category, ''))), '');
  if v_category is not null and (char_length(v_category) > 40 or v_category !~ '^[a-z0-9_-]+$') then
    raise exception 'Invalid daily expense category.';
  end if;

  v_amount_paise := amount_paise;
  if v_amount_paise is null or v_amount_paise <= 0 or v_amount_paise > 100000000 then
    raise exception 'Amount must be between 1 paisa and ₹10,00,000.';
  end if;

  v_spent_at := coalesce(spent_at, v_expense.spent_at);
  if v_spent_at > now() + interval '1 day' then
    raise exception 'Time cannot be more than 1 day in the future.';
  end if;

  v_note := nullif(trim(coalesce(note, '')), '');
  if v_note is not null and char_length(v_note) > 200 then
    raise exception 'Note must be 200 characters or less.';
  end if;

  select array_agg(u.uid order by u.uid::text asc)
  into v_participants
  from (
    select v_uid as uid
    union
    select distinct x as uid
    from unnest(coalesce(participant_ids, array[]::uuid[])) as x
    where x is not null
  ) u;

  v_participant_count := coalesce(array_length(v_participants, 1), 0);
  if v_participant_count < 1 or v_participant_count > 15 then
    raise exception 'Daily expenses can include at most 15 people.';
  end if;

  select count(*)
  into v_invalid_count
  from unnest(v_participants) as u(uid)
  where not exists (
    select 1
    from public.profiles pr
    where pr.id = u.uid
      and pr.is_blocked = false
      and pr.role in ('member', 'admin')
  );

  if v_invalid_count > 0 then
    raise exception 'Only active members and admins can be included.';
  end if;

  insert into public.event_participants (event_id, user_id)
  select v_expense.event_id, u.uid
  from unnest(v_participants) as u(uid)
  on conflict (event_id, user_id) do nothing;

  v_ist_date := (v_spent_at at time zone 'Asia/Kolkata')::date;
  v_split_type := coalesce(nullif(trim(split_type), ''), 'equal');

  perform public.update_expense(
    p_expense_id,
    v_title,
    v_amount_paise,
    v_ist_date,
    payers,
    null,
    v_split_type,
    coalesce(split_data, '{}'::jsonb)
  );

  delete from public.event_participants ep
  where ep.event_id = v_expense.event_id
    and not (ep.user_id = any(v_participants));

  update public.expenses ex
  set
    category = coalesce(v_category, 'other'),
    spent_at = v_spent_at,
    note = v_note
  where ex.id = p_expense_id;

  update public.events ev
  set
    name = v_title,
    event_date = v_ist_date
  where ev.id = v_expense.event_id;

  return p_expense_id;
end;
$$;

revoke all on function public.update_daily_expense(uuid, text, text, bigint, timestamptz, jsonb, text, jsonb, uuid[], text) from public;
grant execute on function public.update_daily_expense(uuid, text, text, bigint, timestamptz, jsonb, text, jsonb, uuid[], text) to authenticated;

-- 6. IST Timeline, Day Summary & Recent People RPCs (strictly scoped to participant caller)

create or replace function public.get_daily_timeline(day date default null)
returns table (
  expense_id uuid,
  event_id uuid,
  title text,
  category text,
  note text,
  amount_paise bigint,
  spent_at timestamptz,
  created_by uuid,
  split_type text,
  my_share_paise bigint,
  my_paid_paise bigint,
  payers jsonb,
  participants jsonb,
  open_disputes_count bigint,
  pending_settlements_count bigint
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_day date;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  v_day := coalesce(day, (now() at time zone 'Asia/Kolkata')::date);

  return query
  select
    ex.id as expense_id,
    ev.id as event_id,
    ex.title,
    coalesce(ex.category, 'other') as category,
    ex.note,
    ex.amount_paise,
    ex.spent_at,
    ex.created_by,
    ex.split_type,
    coalesce((
      select es.share_paise
      from public.expense_splits es
      where es.expense_id = ex.id
        and es.user_id = v_uid
    ), 0)::bigint as my_share_paise,
    coalesce((
      select ep.paid_paise
      from public.expense_payers ep
      where ep.expense_id = ex.id
        and ep.user_id = v_uid
    ), 0)::bigint as my_paid_paise,
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'user_id', ep.user_id,
          'display_name', coalesce(nullif(trim(pr.display_name), ''), 'KSL Friend'),
          'avatar_url', pr.avatar_url,
          'paid_paise', ep.paid_paise
        )
        order by ep.paid_paise desc, coalesce(nullif(trim(pr.display_name), ''), 'KSL Friend') asc, ep.user_id asc
      )
      from public.expense_payers ep
      join public.profiles pr on pr.id = ep.user_id
      where ep.expense_id = ex.id
    ), '[]'::jsonb) as payers,
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'user_id', evp.user_id,
          'display_name', coalesce(nullif(trim(pr.display_name), ''), 'KSL Friend'),
          'avatar_url', pr.avatar_url,
          'share_paise', coalesce(es.share_paise, 0)
        )
        order by (evp.user_id = v_uid) desc, coalesce(nullif(trim(pr.display_name), ''), 'KSL Friend') asc, evp.user_id asc
      )
      from public.event_participants evp
      join public.profiles pr on pr.id = evp.user_id
      left join public.expense_splits es
        on es.expense_id = ex.id
       and es.user_id = evp.user_id
      where evp.event_id = ev.id
    ), '[]'::jsonb) as participants,
    (
      select count(*)::bigint
      from public.expense_disputes d
      where d.event_id = ev.id
        and d.status = 'open'
    ) as open_disputes_count,
    (
      select count(*)::bigint
      from public.settlements s
      where s.event_id = ev.id
        and s.status = 'pending'
    ) as pending_settlements_count
  from public.events ev
  join public.expenses ex on ex.event_id = ev.id
  where ev.kind = 'daily'
    and ex.deleted_at is null
    and (ex.spent_at at time zone 'Asia/Kolkata')::date = v_day
    and exists (
      select 1
      from public.event_participants mine
      where mine.event_id = ev.id
        and mine.user_id = v_uid
    )
  order by ex.spent_at desc, ex.created_at desc, ex.id desc;
end;
$$;

revoke all on function public.get_daily_timeline(date) from public;
grant execute on function public.get_daily_timeline(date) to authenticated;

drop function if exists public.get_daily_summary(date);
create or replace function public.get_daily_summary(day date default null)
returns table (
  summary_day date,
  entry_count bigint,
  my_total_share_paise bigint,
  my_total_paid_paise bigint,
  category_shares jsonb
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_day date;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  v_day := coalesce(day, (now() at time zone 'Asia/Kolkata')::date);

  return query
  with visible_expenses as (
    select
      ex.id as expense_id,
      coalesce(ex.category, 'other') as category
    from public.events ev
    join public.expenses ex on ex.event_id = ev.id
    where ev.kind = 'daily'
      and ex.deleted_at is null
      and (ex.spent_at at time zone 'Asia/Kolkata')::date = v_day
      and exists (
        select 1
        from public.event_participants mine
        where mine.event_id = ev.id
          and mine.user_id = v_uid
      )
  ),
  per_category as (
    select
      ve.category,
      coalesce(sum(es.share_paise), 0)::bigint as share_paise,
      count(distinct ve.expense_id)::bigint as entry_count
    from visible_expenses ve
    left join public.expense_splits es
      on es.expense_id = ve.expense_id
     and es.user_id = v_uid
    group by ve.category
    having coalesce(sum(es.share_paise), 0) > 0
  )
  select
    v_day as summary_day,
    (select count(*)::bigint from visible_expenses) as entry_count,
    coalesce((
      select sum(es.share_paise)::bigint
      from visible_expenses ve
      join public.expense_splits es
        on es.expense_id = ve.expense_id
       and es.user_id = v_uid
    ), 0)::bigint as my_total_share_paise,
    coalesce((
      select sum(ep.paid_paise)::bigint
      from visible_expenses ve
      join public.expense_payers ep
        on ep.expense_id = ve.expense_id
       and ep.user_id = v_uid
    ), 0)::bigint as my_total_paid_paise,
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'category', pc.category,
          'share_paise', pc.share_paise,
          'entry_count', pc.entry_count
        )
        order by pc.share_paise desc, pc.category asc
      )
      from per_category pc
    ), '[]'::jsonb) as category_shares;
end;
$$;

revoke all on function public.get_daily_summary(date) from public;
grant execute on function public.get_daily_summary(date) to authenticated;

create or replace function public.get_daily_recent_people()
returns table (
  user_id uuid,
  last_used_at timestamptz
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
    other.user_id,
    max(ex.spent_at) as last_used_at
  from public.events ev
  join public.expenses ex on ex.event_id = ev.id
  join public.event_participants mine
    on mine.event_id = ev.id
   and mine.user_id = v_uid
  join public.event_participants other
    on other.event_id = ev.id
   and other.user_id <> v_uid
  join public.profiles pr
    on pr.id = other.user_id
  where ev.kind = 'daily'
    and ex.deleted_at is null
    and pr.is_blocked = false
    and pr.role in ('member', 'admin')
  group by other.user_id
  order by max(ex.spent_at) desc, other.user_id asc
  limit 20;
end;
$$;

revoke all on function public.get_daily_recent_people() from public;
grant execute on function public.get_daily_recent_people() to authenticated;

