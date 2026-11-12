-- ============================================================================
-- Milestone 12: Saala (Peer-to-Peer Loan Requests & Repayments)
-- Paste this entire file into Supabase Dashboard -> SQL Editor -> New query
-- ============================================================================
-- Rules enforced at DB + RLS layer:
-- - Money strictly in integer paise (bigint), zero floats.
-- - Zero direct INSERT/UPDATE/DELETE policies on Saala tables (RPCs only).
-- - Chat card ('saala_card') & server payment receipts ('system') are inserted
--   strictly by SECURITY DEFINER RPCs (blocked in client messages INSERT RLS).
-- - Privacy: All eligible members see request card + confirmed total raised;
--   lender names and individual amounts are visible ONLY to the borrower and
--   that specific lender. Admin has NO special override. Visitors/blocked get 0.

-- 1. Core tables & indexes (All DDL first to avoid pending trigger issues)

create table if not exists public.saala_requests (
  id uuid primary key default gen_random_uuid(),
  borrower_id uuid not null references public.profiles(id) on delete cascade,
  amount_paise bigint not null check (amount_paise >= 100 and amount_paise <= 100000000),
  confirmed_paise bigint not null default 0 check (confirmed_paise >= 0 and confirmed_paise <= amount_paise),
  repaid_paise bigint not null default 0 check (repaid_paise >= 0 and repaid_paise <= confirmed_paise),
  reason text not null check (char_length(trim(reason)) between 1 and 200),
  due_date date,
  visibility text not null default 'all' check (visibility in ('all', 'specific')),
  status text not null default 'open' check (status in ('open', 'funded', 'repaying', 'closed', 'cancelled')),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  chat_message_id uuid,
  created_at timestamptz not null default now(),
  funded_at timestamptz,
  closed_at timestamptz,
  cancelled_at timestamptz
);

create index if not exists saala_requests_status_created_idx
  on public.saala_requests (status, created_at desc);

create index if not exists saala_requests_borrower_created_idx
  on public.saala_requests (borrower_id, created_at desc);

create table if not exists public.saala_request_recipients (
  request_id uuid not null references public.saala_requests(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (request_id, user_id)
);

create index if not exists saala_request_recipients_user_idx
  on public.saala_request_recipients (user_id, request_id);

create table if not exists public.saala_contributions (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.saala_requests(id) on delete cascade,
  lender_id uuid not null references public.profiles(id) on delete cascade,
  amount_paise bigint not null check (amount_paise >= 100 and amount_paise <= 100000000),
  method text not null check (method in ('upi', 'cash', 'other')),
  reference text check (reference is null or char_length(trim(reference)) <= 40),
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'rejected', 'cancelled')),
  rejection_reason text check (rejection_reason is null or char_length(trim(rejection_reason)) <= 300),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index if not exists saala_contributions_request_status_idx
  on public.saala_contributions (request_id, status, created_at desc);

create index if not exists saala_contributions_lender_created_idx
  on public.saala_contributions (lender_id, created_at desc);

create table if not exists public.saala_repayments (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.saala_requests(id) on delete cascade,
  borrower_id uuid not null references public.profiles(id) on delete cascade,
  lender_id uuid not null references public.profiles(id) on delete cascade,
  amount_paise bigint not null check (amount_paise >= 100 and amount_paise <= 100000000),
  method text not null check (method in ('upi', 'cash', 'other')),
  reference text check (reference is null or char_length(trim(reference)) <= 40),
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'rejected', 'cancelled')),
  rejection_reason text check (rejection_reason is null or char_length(trim(rejection_reason)) <= 300),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  constraint saala_repayments_distinct_users check (borrower_id <> lender_id)
);

create index if not exists saala_repayments_request_lender_idx
  on public.saala_repayments (request_id, lender_id, status, created_at desc);

create index if not exists saala_repayments_lender_status_idx
  on public.saala_repayments (lender_id, status, created_at desc);

-- Extend public.messages cleanly for server-created 'saala_card' and 'system' messages
alter table public.messages
  add column if not exists saala_request_id uuid references public.saala_requests(id) on delete cascade,
  add column if not exists saala_contribution_id uuid references public.saala_contributions(id) on delete cascade,
  add column if not exists saala_repayment_id uuid references public.saala_repayments(id) on delete cascade;

create index if not exists messages_saala_request_idx
  on public.messages (saala_request_id)
  where saala_request_id is not null;

create index if not exists messages_saala_contribution_idx
  on public.messages (saala_contribution_id)
  where saala_contribution_id is not null;

create index if not exists messages_saala_repayment_idx
  on public.messages (saala_repayment_id)
  where saala_repayment_id is not null;

alter table public.messages
  drop constraint if exists messages_kind_check;

alter table public.messages
  add constraint messages_kind_check
  check (kind in ('text', 'sticker', 'image', 'video', 'saala_card', 'system'));

alter table public.messages
  drop constraint if exists messages_kind_payload_check;

alter table public.messages
  add constraint messages_kind_payload_check check (
    (
      deleted_at is not null
      and body is null
      and sticker_id is null
      and media_path is null
      and media_w is null
      and media_h is null
      and media_bytes is null
    )
    or
    (
      deleted_at is null
      and (
        (
          kind = 'text'
          and body is not null
          and char_length(trim(body)) >= 1
          and char_length(body) <= 2000
          and sticker_id is null
          and media_path is null
          and media_w is null
          and media_h is null
          and media_bytes is null
          and media_expires_at is null
          and saala_request_id is null
          and saala_contribution_id is null
          and saala_repayment_id is null
        )
        or
        (
          kind = 'sticker'
          and sticker_id is not null
          and body is null
          and media_path is null
          and media_w is null
          and media_h is null
          and media_bytes is null
          and media_expires_at is null
          and saala_request_id is null
          and saala_contribution_id is null
          and saala_repayment_id is null
        )
        or
        (
          kind = 'image'
          and media_path is not null
          and trim(media_path) <> ''
          and media_w is not null and media_w > 0
          and media_h is not null and media_h > 0
          and media_bytes is not null and media_bytes > 0 and media_bytes <= 8388608
          and media_expires_at is not null
          and body is null
          and sticker_id is null
          and saala_request_id is null
          and saala_contribution_id is null
          and saala_repayment_id is null
        )
        or
        (
          kind = 'video'
          and media_path is not null
          and trim(media_path) <> ''
          and media_bytes is not null and media_bytes > 0 and media_bytes <= 8388608
          and (media_w is null or media_w > 0)
          and (media_h is null or media_h > 0)
          and media_expires_at is not null
          and body is null
          and sticker_id is null
          and saala_request_id is null
          and saala_contribution_id is null
          and saala_repayment_id is null
        )
        or
        (
          kind = 'saala_card'
          and saala_request_id is not null
          and body is null
          and sticker_id is null
          and media_path is null
          and media_w is null
          and media_h is null
          and media_bytes is null
          and media_expires_at is null
          and saala_contribution_id is null
          and saala_repayment_id is null
        )
        or
        (
          kind = 'system'
          and body is not null
          and char_length(trim(body)) between 1 and 500
          and sticker_id is null
          and media_path is null
          and media_w is null
          and media_h is null
          and media_bytes is null
          and media_expires_at is null
        )
      )
    )
  );

alter table public.saala_requests enable row level security;
alter table public.saala_request_recipients enable row level security;
alter table public.saala_contributions enable row level security;
alter table public.saala_repayments enable row level security;

-- Enable Supabase Realtime on Saala tables (harmless if already registered)
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'saala_requests'
  ) then
    alter publication supabase_realtime add table public.saala_requests;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'saala_contributions'
  ) then
    alter publication supabase_realtime add table public.saala_contributions;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'saala_repayments'
  ) then
    alter publication supabase_realtime add table public.saala_repayments;
  end if;
exception
  when others then
    null;
end $$;

-- 2. Internal formatting & visibility predicates (zero admin override!)

create or replace function public._format_paise_inr(p_paise bigint)
returns text
language plpgsql
immutable
security definer
set search_path = public
as $$
declare
  v_abs bigint;
  v_rupees bigint;
  v_rem bigint;
  v_digits text;
  v_len int;
  v_head text;
  v_tail text;
  v_grouped text := '';
  v_res text;
begin
  v_abs := abs(coalesce(p_paise, 0));
  v_rupees := v_abs / 100;
  v_rem := v_abs % 100;
  v_digits := v_rupees::text;
  v_len := char_length(v_digits);

  if v_len <= 3 then
    v_grouped := v_digits;
  else
    v_tail := right(v_digits, 3);
    v_head := left(v_digits, v_len - 3);
    while char_length(v_head) > 2 loop
      v_grouped := ',' || right(v_head, 2) || v_grouped;
      v_head := left(v_head, char_length(v_head) - 2);
    end loop;
    v_grouped := v_head || v_grouped || ',' || v_tail;
  end if;

  v_res := '₹' || v_grouped;
  if v_rem <> 0 then
    v_res := v_res || '.' || lpad(v_rem::text, 2, '0');
  end if;
  if p_paise < 0 then
    v_res := '-' || v_res;
  end if;
  return v_res;
end;
$$;

revoke all on function public._format_paise_inr(bigint) from public;

create or replace function public.can_view_saala_request(p_request_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    auth.uid() is not null
    and public.get_my_role() in ('member', 'admin')
    and exists (
      select 1
      from public.saala_requests sr
      where sr.id = p_request_id
        and (
          sr.visibility = 'all'
          or sr.borrower_id = auth.uid()
          or exists (
            select 1
            from public.saala_request_recipients r
            where r.request_id = sr.id
              and r.user_id = auth.uid()
          )
        )
    );
$$;

revoke all on function public.can_view_saala_request(uuid) from public;
grant execute on function public.can_view_saala_request(uuid) to authenticated;

create or replace function public.can_view_saala_contribution(p_contribution_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    auth.uid() is not null
    and public.get_my_role() in ('member', 'admin')
    and exists (
      select 1
      from public.saala_contributions sc
      join public.saala_requests sr on sr.id = sc.request_id
      where sc.id = p_contribution_id
        and (sc.lender_id = auth.uid() or sr.borrower_id = auth.uid())
        and public.can_view_saala_request(sr.id)
    );
$$;

revoke all on function public.can_view_saala_contribution(uuid) from public;
grant execute on function public.can_view_saala_contribution(uuid) to authenticated;

create or replace function public.can_view_saala_repayment(p_repayment_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    auth.uid() is not null
    and public.get_my_role() in ('member', 'admin')
    and exists (
      select 1
      from public.saala_repayments rp
      where rp.id = p_repayment_id
        and auth.uid() in (rp.borrower_id, rp.lender_id)
    );
$$;

revoke all on function public.can_view_saala_repayment(uuid) from public;
grant execute on function public.can_view_saala_repayment(uuid) to authenticated;

-- 3. Row-Level Security Policies (SELECT only on Saala tables; tightened chat messages RLS)

drop policy if exists "Eligible members can read visible saala requests" on public.saala_requests;
create policy "Eligible members can read visible saala requests"
  on public.saala_requests
  for select
  to authenticated
  using (public.can_view_saala_request(id));

drop policy if exists "Borrower and recipient can read saala recipients" on public.saala_request_recipients;
create policy "Borrower and recipient can read saala recipients"
  on public.saala_request_recipients
  for select
  to authenticated
  using (
    public.get_my_role() in ('member', 'admin')
    and (
      user_id = auth.uid()
      or exists (
        select 1
        from public.saala_requests sr
        where sr.id = request_id
          and sr.borrower_id = auth.uid()
      )
    )
  );

drop policy if exists "Borrower and specific lender can read contribution" on public.saala_contributions;
create policy "Borrower and specific lender can read contribution"
  on public.saala_contributions
  for select
  to authenticated
  using (public.can_view_saala_contribution(id));

drop policy if exists "Borrower and specific lender can read repayment" on public.saala_repayments;
create policy "Borrower and specific lender can read repayment"
  on public.saala_repayments
  for select
  to authenticated
  using (public.can_view_saala_repayment(id));

-- Update messages RLS so:
-- 1) Users can only see saala_card / system messages they are permitted to view
-- 2) Clients CANNOT directly insert 'saala_card' or 'system' messages or set saala_*_id
drop policy if exists "Conversation members can read messages" on public.messages;
create policy "Conversation members can read messages"
  on public.messages
  for select
  to authenticated
  using (
    public.is_conversation_member(conversation_id)
    and (saala_request_id is null or public.can_view_saala_request(saala_request_id))
    and (saala_contribution_id is null or public.can_view_saala_contribution(saala_contribution_id))
    and (saala_repayment_id is null or public.can_view_saala_repayment(saala_repayment_id))
  );

drop policy if exists "Members can send messages to own conversations" on public.messages;
create policy "Members can send messages to own conversations"
  on public.messages
  for insert
  to authenticated
  with check (
    auth.uid() = sender_id
    and public.is_conversation_member(conversation_id)
    and kind in ('text', 'sticker', 'image', 'video')
    and saala_request_id is null
    and saala_contribution_id is null
    and saala_repayment_id is null
  );

-- 4. Update message triggers / delete RPC / get_my_conversations for Saala cards & server receipts

create or replace function public.prepare_and_rate_limit_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_min_count int;
  v_daily_media_count int;
begin
  new.created_at := coalesce(new.created_at, now());
  new.deleted_at := null;
  new.media_expired := false;

  if new.kind in ('image', 'video') then
    new.media_expires_at := new.created_at + interval '30 days';
  else
    new.media_expires_at := null;
  end if;

  -- Server-created Saala cards & payment receipts bypass personal text rate limits
  if new.kind in ('saala_card', 'system') then
    return new;
  end if;

  select count(*)
  into v_min_count
  from public.messages m
  where m.sender_id = new.sender_id
    and m.kind not in ('saala_card', 'system')
    and m.created_at >= now() - interval '1 minute';

  if v_min_count >= 30 then
    raise exception 'Slow down a bit: you can send at most 30 messages per minute.';
  end if;

  if new.kind in ('image', 'video') then
    select count(*)
    into v_daily_media_count
    from public.messages m
    where m.sender_id = new.sender_id
      and m.kind in ('image', 'video')
      and (m.created_at at time zone 'Asia/Kolkata')::date
        = (now() at time zone 'Asia/Kolkata')::date;

    if v_daily_media_count >= 40 then
      raise exception 'Daily media limit reached: you can share at most 40 photos/videos per day.';
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.delete_my_message(p_message_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_msg record;
  v_media_path text;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  select m.*
  into v_msg
  from public.messages m
  where m.id = p_message_id
  for update;

  if not found then
    raise exception 'Message not found.';
  end if;

  if not public.is_conversation_member(v_msg.conversation_id) then
    raise exception 'You are not a member of this conversation.';
  end if;

  if v_msg.kind in ('saala_card', 'system') then
    raise exception 'Saala loan updates in chat cannot be deleted.';
  end if;

  if v_msg.sender_id <> v_uid then
    raise exception 'You can only delete messages you sent.';
  end if;

  if v_msg.deleted_at is not null then
    return null;
  end if;

  v_media_path := v_msg.media_path;

  update public.messages
  set
    deleted_at = now(),
    body = null,
    sticker_id = null,
    media_path = null,
    media_w = null,
    media_h = null,
    media_bytes = null,
    media_expired = true
  where id = p_message_id;

  return v_media_path;
end;
$$;

revoke all on function public.delete_my_message(uuid) from public;
grant execute on function public.delete_my_message(uuid) to authenticated;

drop function if exists public.get_my_conversations();
create function public.get_my_conversations()
returns table (
  id uuid,
  type text,
  name text,
  circle_id uuid,
  other_user_id uuid,
  other_display_name text,
  other_avatar_url text,
  last_message_id uuid,
  last_message_kind text,
  last_message_preview text,
  last_message_sender_id uuid,
  last_message_sender_name text,
  last_message_at timestamptz,
  last_message_deleted boolean,
  last_read_at timestamptz,
  unread_count bigint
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
    c.id,
    c.type,
    c.name,
    c.circle_id,
    other_prof.id as other_user_id,
    coalesce(nullif(trim(other_prof.display_name), ''), 'KSL Friend') as other_display_name,
    other_prof.avatar_url as other_avatar_url,
    last_m.id as last_message_id,
    last_m.kind as last_message_kind,
    case
      when last_m.id is null then null
      when last_m.deleted_at is not null then 'Message deleted'
      when last_m.kind = 'text' then left(trim(coalesce(last_m.body, '')), 100)
      when last_m.kind = 'sticker' then 'Sent a sticker'
      when last_m.kind = 'image' then case when last_m.media_expired then 'Photo expired' else 'Photo' end
      when last_m.kind = 'video' then case when last_m.media_expired then 'Video expired' else 'Video' end
      when last_m.kind = 'saala_card' then 'Asked for Saala'
      when last_m.kind = 'system' then left(trim(coalesce(last_m.body, '')), 100)
      else 'Message'
    end as last_message_preview,
    last_m.sender_id as last_message_sender_id,
    coalesce(nullif(trim(sender_prof.display_name), ''), 'KSL Friend') as last_message_sender_name,
    last_m.created_at as last_message_at,
    (last_m.deleted_at is not null) as last_message_deleted,
    cm.last_read_at,
    (
      select count(*)::bigint
      from public.messages um
      where um.conversation_id = c.id
        and um.created_at > cm.last_read_at
        and um.sender_id <> v_uid
        and um.deleted_at is null
        and (um.saala_request_id is null or public.can_view_saala_request(um.saala_request_id))
        and (um.saala_contribution_id is null or public.can_view_saala_contribution(um.saala_contribution_id))
        and (um.saala_repayment_id is null or public.can_view_saala_repayment(um.saala_repayment_id))
    ) as unread_count
  from public.conversation_members cm
  join public.conversations c on c.id = cm.conversation_id
  left join lateral (
    select
      pr.id,
      pr.display_name,
      pr.avatar_url
    from public.conversation_members ocm
    join public.profiles pr on pr.id = ocm.user_id
    where ocm.conversation_id = c.id
      and c.type = 'direct'
      and ocm.user_id <> v_uid
    limit 1
  ) other_prof on true
  left join lateral (
    select m.*
    from public.messages m
    where m.conversation_id = c.id
      and (m.saala_request_id is null or public.can_view_saala_request(m.saala_request_id))
      and (m.saala_contribution_id is null or public.can_view_saala_contribution(m.saala_contribution_id))
      and (m.saala_repayment_id is null or public.can_view_saala_repayment(m.saala_repayment_id))
    order by m.created_at desc, m.id desc
    limit 1
  ) last_m on true
  left join public.profiles sender_prof on sender_prof.id = last_m.sender_id
  where cm.user_id = v_uid
  order by
    (c.type = 'group' and c.circle_id is null) desc,
    (c.type = 'group') desc,
    coalesce(last_m.created_at, c.created_at) desc;
end;
$$;

revoke all on function public.get_my_conversations() from public;
grant execute on function public.get_my_conversations() to authenticated;

-- 5. Write RPCs (SECURITY DEFINER, safe search_path = public)

create or replace function public.create_request(
  p_amount_paise bigint,
  p_reason text,
  p_due_date date default null,
  p_visibility text default 'all',
  p_recipient_ids uuid[] default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_reason text;
  v_visibility text;
  v_today_ist date;
  v_daily_count int;
  v_group_conv_id uuid;
  v_req_id uuid;
  v_msg_id uuid;
  v_rec_ids uuid[];
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  if p_amount_paise is null or p_amount_paise < 100 or p_amount_paise > 100000000 then
    raise exception 'Saala amount must be between ₹1 and ₹10,00,000.';
  end if;

  v_reason := trim(coalesce(p_reason, ''));
  if char_length(v_reason) < 1 or char_length(v_reason) > 200 then
    raise exception 'Reason must be between 1 and 200 characters.';
  end if;

  v_today_ist := (now() at time zone 'Asia/Kolkata')::date;
  if p_due_date is not null and p_due_date < v_today_ist then
    raise exception 'Due date cannot be in the past.';
  end if;

  v_visibility := coalesce(nullif(trim(p_visibility), ''), 'all');
  if v_visibility not in ('all', 'specific') then
    raise exception 'Invalid visibility setting.';
  end if;

  -- Abuse limit: max 20 Saala requests per IST day per user
  select count(*)
  into v_daily_count
  from public.saala_requests sr
  where sr.borrower_id = v_uid
    and (sr.created_at at time zone 'Asia/Kolkata')::date = v_today_ist;

  if v_daily_count >= 20 then
    raise exception 'Daily limit reached: you can post at most 20 Saala requests per day.';
  end if;

  if v_visibility = 'specific' then
    select array_agg(distinct u)
    into v_rec_ids
    from unnest(coalesce(p_recipient_ids, array[]::uuid[])) as u
    where u is not null and u <> v_uid;

    if coalesce(array_length(v_rec_ids, 1), 0) < 1 then
      raise exception 'Pick at least one friend when sharing with specific members.';
    end if;

    if array_length(v_rec_ids, 1) > 50 then
      raise exception 'You can pick at most 50 members.';
    end if;

    if exists (
      select 1
      from unnest(v_rec_ids) as uid
      where not exists (
        select 1
        from public.profiles pr
        where pr.id = uid
          and pr.role in ('member', 'admin')
          and pr.is_blocked = false
      )
    ) then
      raise exception 'Every picked friend must be an active KSL member.';
    end if;
  end if;

  select c.id
  into v_group_conv_id
  from public.conversations c
  where c.type = 'group'
    and c.circle_id is null
  limit 1;

  if v_group_conv_id is null then
    raise exception 'Main KSL group chat not found.';
  end if;

  insert into public.saala_requests (
    borrower_id,
    amount_paise,
    confirmed_paise,
    repaid_paise,
    reason,
    due_date,
    visibility,
    status,
    conversation_id
  )
  values (
    v_uid,
    p_amount_paise,
    0,
    0,
    v_reason,
    p_due_date,
    v_visibility,
    'open',
    v_group_conv_id
  )
  returning id into v_req_id;

  if v_visibility = 'specific' then
    insert into public.saala_request_recipients (request_id, user_id)
    select v_req_id, uid
    from unnest(v_rec_ids) as uid
    on conflict (request_id, user_id) do nothing;
  end if;

  -- Ensure caller is enrolled in the group chat (safety fallback)
  insert into public.conversation_members (conversation_id, user_id)
  values (v_group_conv_id, v_uid)
  on conflict (conversation_id, user_id) do nothing;

  insert into public.messages (
    conversation_id,
    sender_id,
    kind,
    saala_request_id
  )
  values (
    v_group_conv_id,
    v_uid,
    'saala_card',
    v_req_id
  )
  returning id into v_msg_id;

  update public.saala_requests
  set chat_message_id = v_msg_id
  where id = v_req_id;

  return v_req_id;
end;
$$;

revoke all on function public.create_request(bigint, text, date, text, uuid[]) from public;
grant execute on function public.create_request(bigint, text, date, text, uuid[]) to authenticated;

create or replace function public.cancel_request(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_req record;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  select sr.*
  into v_req
  from public.saala_requests sr
  where sr.id = p_request_id
  for update;

  if not found then
    raise exception 'Saala request not found.';
  end if;

  if v_req.borrower_id <> v_uid then
    raise exception 'Only the borrower can cancel this Saala request.';
  end if;

  if v_req.status <> 'open' then
    raise exception 'Only open Saala requests can be cancelled.';
  end if;

  if v_req.confirmed_paise > 0 or exists (
    select 1
    from public.saala_contributions sc
    where sc.request_id = p_request_id
      and sc.status = 'confirmed'
  ) then
    raise exception 'Cannot cancel once contributions are confirmed. Use "Close request" instead.';
  end if;

  update public.saala_contributions
  set status = 'cancelled',
      resolved_at = now()
  where request_id = p_request_id
    and status = 'pending';

  update public.saala_requests
  set status = 'cancelled',
      cancelled_at = now()
  where id = p_request_id;
end;
$$;

revoke all on function public.cancel_request(uuid) from public;
grant execute on function public.cancel_request(uuid) to authenticated;

create or replace function public.close_request(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_req record;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  select sr.*
  into v_req
  from public.saala_requests sr
  where sr.id = p_request_id
  for update;

  if not found then
    raise exception 'Saala request not found.';
  end if;

  if v_req.borrower_id <> v_uid then
    raise exception 'Only the borrower can close this Saala request early.';
  end if;

  if v_req.status <> 'open' then
    raise exception 'Only open Saala requests can be closed early.';
  end if;

  -- Cancel any still-pending contributions so no dangling items remain
  update public.saala_contributions
  set status = 'cancelled',
      resolved_at = now()
  where request_id = p_request_id
    and status = 'pending';

  if v_req.confirmed_paise = 0 then
    update public.saala_requests
    set status = 'closed',
        closed_at = now()
    where id = p_request_id;
  else
    update public.saala_requests
    set status = 'repaying'
    where id = p_request_id;
  end if;
end;
$$;

revoke all on function public.close_request(uuid) from public;
grant execute on function public.close_request(uuid) to authenticated;

create or replace function public.mark_contribution_paid(
  p_request_id uuid,
  p_amount_paise bigint,
  p_method text,
  p_reference text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_req record;
  v_remaining bigint;
  v_method text;
  v_ref text;
  v_contrib_id uuid;
  v_lender_name text;
  v_borrower_name text;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  if not public.can_view_saala_request(p_request_id) then
    raise exception 'You do not have access to this Saala request.';
  end if;

  select sr.*
  into v_req
  from public.saala_requests sr
  where sr.id = p_request_id
  for update;

  if not found then
    raise exception 'Saala request not found.';
  end if;

  if v_req.borrower_id = v_uid then
    raise exception 'You cannot lend to your own Saala request.';
  end if;

  if v_req.status <> 'open' then
    raise exception 'This Saala request is no longer accepting contributions.';
  end if;

  v_remaining := v_req.amount_paise - v_req.confirmed_paise;
  if v_remaining <= 0 then
    raise exception 'This Saala request is already funded.';
  end if;

  if p_amount_paise is null or p_amount_paise < 100 then
    raise exception 'Minimum lend amount is ₹1.';
  end if;

  if p_amount_paise > v_remaining then
    raise exception 'Contribution exceeds the remaining % needed.', public._format_paise_inr(v_remaining);
  end if;

  v_method := coalesce(nullif(trim(p_method), ''), 'upi');
  if v_method not in ('upi', 'cash', 'other') then
    raise exception 'Unsupported payment method.';
  end if;

  v_ref := nullif(trim(coalesce(p_reference, '')), '');
  if v_ref is not null and char_length(v_ref) > 40 then
    raise exception 'Payment reference must be 40 characters or less.';
  end if;

  insert into public.saala_contributions (
    request_id,
    lender_id,
    amount_paise,
    method,
    reference,
    status
  )
  values (
    p_request_id,
    v_uid,
    p_amount_paise,
    v_method,
    v_ref,
    'pending'
  )
  returning id into v_contrib_id;

  select coalesce(nullif(trim(pr.display_name), ''), 'KSL Friend')
  into v_lender_name
  from public.profiles pr
  where pr.id = v_uid;

  select coalesce(nullif(trim(pr.display_name), ''), 'KSL Friend')
  into v_borrower_name
  from public.profiles pr
  where pr.id = v_req.borrower_id;

  -- Server-created chat system notice visible ONLY to this lender and the borrower
  insert into public.messages (
    conversation_id,
    sender_id,
    kind,
    body,
    saala_request_id,
    saala_contribution_id
  )
  values (
    v_req.conversation_id,
    v_uid,
    'system',
    v_lender_name || ' paid ' || v_borrower_name || ' ' || public._format_paise_inr(p_amount_paise) || ' (waiting for confirmation)',
    v_req.id,
    v_contrib_id
  );

  return v_contrib_id;
end;
$$;

revoke all on function public.mark_contribution_paid(uuid, bigint, text, text) from public;
grant execute on function public.mark_contribution_paid(uuid, bigint, text, text) to authenticated;

create or replace function public.confirm_contribution(p_contribution_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_contrib record;
  v_req record;
  v_new_confirmed bigint;
  v_lender_name text;
  v_borrower_name text;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  select sc.*
  into v_contrib
  from public.saala_contributions sc
  where sc.id = p_contribution_id
  for update;

  if not found then
    raise exception 'Contribution not found.';
  end if;

  select sr.*
  into v_req
  from public.saala_requests sr
  where sr.id = v_contrib.request_id
  for update;

  if not found then
    raise exception 'Saala request not found.';
  end if;

  if v_req.borrower_id <> v_uid then
    raise exception 'Only the borrower can confirm this contribution.';
  end if;

  if v_contrib.status <> 'pending' then
    raise exception 'This contribution has already been resolved.';
  end if;

  if v_req.status <> 'open' then
    raise exception 'Cannot confirm contributions because this request is %.', v_req.status;
  end if;

  v_new_confirmed := v_req.confirmed_paise + v_contrib.amount_paise;
  if v_new_confirmed > v_req.amount_paise then
    raise exception 'Confirming this payment would exceed the asked amount.';
  end if;

  update public.saala_contributions
  set status = 'confirmed',
      resolved_at = now()
  where id = p_contribution_id;

  if v_new_confirmed = v_req.amount_paise then
    update public.saala_requests
    set confirmed_paise = v_new_confirmed,
        status = 'funded',
        funded_at = now()
    where id = v_req.id;

    -- Cancel leftover pending contributions once full target is confirmed
    update public.saala_contributions
    set status = 'cancelled',
        resolved_at = now()
    where request_id = v_req.id
      and status = 'pending';
  else
    update public.saala_requests
    set confirmed_paise = v_new_confirmed
    where id = v_req.id;
  end if;

  select coalesce(nullif(trim(pr.display_name), ''), 'KSL Friend')
  into v_lender_name
  from public.profiles pr
  where pr.id = v_contrib.lender_id;

  select coalesce(nullif(trim(pr.display_name), ''), 'KSL Friend')
  into v_borrower_name
  from public.profiles pr
  where pr.id = v_req.borrower_id;

  -- Server-created chat confirmation notice visible ONLY to this lender and the borrower
  insert into public.messages (
    conversation_id,
    sender_id,
    kind,
    body,
    saala_request_id,
    saala_contribution_id
  )
  values (
    v_req.conversation_id,
    v_uid,
    'system',
    v_borrower_name || ' received ' || public._format_paise_inr(v_contrib.amount_paise) || ' from ' || v_lender_name,
    v_req.id,
    v_contrib.id
  );
end;
$$;

revoke all on function public.confirm_contribution(uuid) from public;
grant execute on function public.confirm_contribution(uuid) to authenticated;

create or replace function public.reject_contribution(
  p_contribution_id uuid,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_contrib record;
  v_req record;
  v_reason text;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  v_reason := trim(coalesce(p_reason, ''));
  if char_length(v_reason) < 1 or char_length(v_reason) > 300 then
    raise exception 'Enter a brief reason (1 to 300 characters).';
  end if;

  select sc.*
  into v_contrib
  from public.saala_contributions sc
  where sc.id = p_contribution_id
  for update;

  if not found then
    raise exception 'Contribution not found.';
  end if;

  select sr.*
  into v_req
  from public.saala_requests sr
  where sr.id = v_contrib.request_id
  for update;

  if not found then
    raise exception 'Saala request not found.';
  end if;

  if v_req.borrower_id <> v_uid then
    raise exception 'Only the borrower can mark this payment as not received.';
  end if;

  if v_contrib.status <> 'pending' then
    raise exception 'This contribution has already been resolved.';
  end if;

  if v_req.status <> 'open' then
    raise exception 'Cannot update contributions because this request is %.', v_req.status;
  end if;

  update public.saala_contributions
  set status = 'rejected',
      rejection_reason = v_reason,
      resolved_at = now()
  where id = p_contribution_id;
end;
$$;

revoke all on function public.reject_contribution(uuid, text) from public;
grant execute on function public.reject_contribution(uuid, text) to authenticated;

create or replace function public.cancel_contribution(p_contribution_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_contrib record;
  v_req record;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  select sc.*
  into v_contrib
  from public.saala_contributions sc
  where sc.id = p_contribution_id
  for update;

  if not found then
    raise exception 'Contribution not found.';
  end if;

  if v_contrib.lender_id <> v_uid then
    raise exception 'Only the lender can cancel their pending payment.';
  end if;

  if v_contrib.status <> 'pending' then
    raise exception 'Only pending contributions can be cancelled.';
  end if;

  select sr.*
  into v_req
  from public.saala_requests sr
  where sr.id = v_contrib.request_id
  for update;

  if not found or v_req.status <> 'open' then
    raise exception 'This contribution can no longer be cancelled.';
  end if;

  update public.saala_contributions
  set status = 'cancelled',
      resolved_at = now()
  where id = p_contribution_id;
end;
$$;

revoke all on function public.cancel_contribution(uuid) from public;
grant execute on function public.cancel_contribution(uuid) to authenticated;

create or replace function public.mark_repayment_paid(
  p_request_id uuid,
  p_lender_id uuid,
  p_amount_paise bigint,
  p_method text,
  p_reference text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_req record;
  v_lender_confirmed bigint;
  v_lender_repaid bigint;
  v_lender_pending bigint;
  v_available bigint;
  v_method text;
  v_ref text;
  v_repay_id uuid;
  v_lender_name text;
  v_borrower_name text;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  select sr.*
  into v_req
  from public.saala_requests sr
  where sr.id = p_request_id
  for update;

  if not found then
    raise exception 'Saala request not found.';
  end if;

  if v_req.borrower_id <> v_uid then
    raise exception 'Only the borrower can record repayments on this loan.';
  end if;

  if v_req.status not in ('funded', 'repaying') then
    raise exception 'Repayments can only be sent once the request is funded or closed early.';
  end if;

  if p_lender_id is null or p_lender_id = v_uid then
    raise exception 'Choose a valid lender to repay.';
  end if;

  select coalesce(sum(sc.amount_paise), 0)::bigint
  into v_lender_confirmed
  from public.saala_contributions sc
  where sc.request_id = p_request_id
    and sc.lender_id = p_lender_id
    and sc.status = 'confirmed';

  if v_lender_confirmed <= 0 then
    raise exception 'This member has no confirmed contribution on this loan.';
  end if;

  select
    coalesce(sum(rp.amount_paise) filter (where rp.status = 'confirmed'), 0)::bigint,
    coalesce(sum(rp.amount_paise) filter (where rp.status = 'pending'), 0)::bigint
  into v_lender_repaid, v_lender_pending
  from public.saala_repayments rp
  where rp.request_id = p_request_id
    and rp.lender_id = p_lender_id;

  v_available := v_lender_confirmed - v_lender_repaid - v_lender_pending;
  if v_available <= 0 then
    raise exception 'There is no remaining unpaid balance to send to this lender right now.';
  end if;

  if p_amount_paise is null or p_amount_paise < 100 then
    raise exception 'Minimum repayment amount is ₹1.';
  end if;

  if p_amount_paise > v_available then
    raise exception 'Repayment exceeds the remaining % owed to this lender.', public._format_paise_inr(v_available);
  end if;

  v_method := coalesce(nullif(trim(p_method), ''), 'upi');
  if v_method not in ('upi', 'cash', 'other') then
    raise exception 'Unsupported payment method.';
  end if;

  v_ref := nullif(trim(coalesce(p_reference, '')), '');
  if v_ref is not null and char_length(v_ref) > 40 then
    raise exception 'Payment reference must be 40 characters or less.';
  end if;

  insert into public.saala_repayments (
    request_id,
    borrower_id,
    lender_id,
    amount_paise,
    method,
    reference,
    status
  )
  values (
    p_request_id,
    v_uid,
    p_lender_id,
    p_amount_paise,
    v_method,
    v_ref,
    'pending'
  )
  returning id into v_repay_id;

  select coalesce(nullif(trim(pr.display_name), ''), 'KSL Friend')
  into v_lender_name
  from public.profiles pr
  where pr.id = p_lender_id;

  select coalesce(nullif(trim(pr.display_name), ''), 'KSL Friend')
  into v_borrower_name
  from public.profiles pr
  where pr.id = v_uid;

  -- Server-created notice visible ONLY to this borrower and this lender
  insert into public.messages (
    conversation_id,
    sender_id,
    kind,
    body,
    saala_request_id,
    saala_repayment_id
  )
  values (
    v_req.conversation_id,
    v_uid,
    'system',
    v_borrower_name || ' repaid ' || v_lender_name || ' ' || public._format_paise_inr(p_amount_paise) || ' (waiting for confirmation)',
    v_req.id,
    v_repay_id
  );

  return v_repay_id;
end;
$$;

revoke all on function public.mark_repayment_paid(uuid, uuid, bigint, text, text) from public;
grant execute on function public.mark_repayment_paid(uuid, uuid, bigint, text, text) to authenticated;

create or replace function public.confirm_repayment(p_repayment_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_repay record;
  v_req record;
  v_lender_confirmed bigint;
  v_lender_repaid bigint;
  v_new_req_repaid bigint;
  v_lender_name text;
  v_borrower_name text;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  select rp.*
  into v_repay
  from public.saala_repayments rp
  where rp.id = p_repayment_id
  for update;

  if not found then
    raise exception 'Repayment record not found.';
  end if;

  if v_repay.lender_id <> v_uid then
    raise exception 'Only the lender can confirm receipt of this repayment.';
  end if;

  if v_repay.status <> 'pending' then
    raise exception 'This repayment has already been resolved.';
  end if;

  select sr.*
  into v_req
  from public.saala_requests sr
  where sr.id = v_repay.request_id
  for update;

  if not found then
    raise exception 'Saala request not found.';
  end if;

  if v_req.status not in ('funded', 'repaying') then
    raise exception 'Cannot confirm repayment because this loan is %.', v_req.status;
  end if;

  select coalesce(sum(sc.amount_paise), 0)::bigint
  into v_lender_confirmed
  from public.saala_contributions sc
  where sc.request_id = v_req.id
    and sc.lender_id = v_uid
    and sc.status = 'confirmed';

  select coalesce(sum(rp.amount_paise), 0)::bigint
  into v_lender_repaid
  from public.saala_repayments rp
  where rp.request_id = v_req.id
    and rp.lender_id = v_uid
    and rp.status = 'confirmed';

  if v_lender_repaid + v_repay.amount_paise > v_lender_confirmed then
    raise exception 'Repayment exceeds the outstanding amount owed to you.';
  end if;

  update public.saala_repayments
  set status = 'confirmed',
      resolved_at = now()
  where id = p_repayment_id;

  v_new_req_repaid := v_req.repaid_paise + v_repay.amount_paise;
  if v_new_req_repaid > v_req.confirmed_paise then
    raise exception 'Repaid total cannot exceed the confirmed raised amount.';
  end if;

  if v_new_req_repaid = v_req.confirmed_paise then
    update public.saala_requests
    set repaid_paise = v_new_req_repaid,
        status = 'closed',
        closed_at = now()
    where id = v_req.id;

    update public.saala_repayments
    set status = 'cancelled',
        resolved_at = now()
    where request_id = v_req.id
      and status = 'pending';
  else
    update public.saala_requests
    set repaid_paise = v_new_req_repaid,
        status = 'repaying'
    where id = v_req.id;
  end if;

  select coalesce(nullif(trim(pr.display_name), ''), 'KSL Friend')
  into v_lender_name
  from public.profiles pr
  where pr.id = v_repay.lender_id;

  select coalesce(nullif(trim(pr.display_name), ''), 'KSL Friend')
  into v_borrower_name
  from public.profiles pr
  where pr.id = v_repay.borrower_id;

  insert into public.messages (
    conversation_id,
    sender_id,
    kind,
    body,
    saala_request_id,
    saala_repayment_id
  )
  values (
    v_req.conversation_id,
    v_uid,
    'system',
    v_lender_name || ' received ' || public._format_paise_inr(v_repay.amount_paise) || ' from ' || v_borrower_name,
    v_req.id,
    v_repay.id
  );
end;
$$;

revoke all on function public.confirm_repayment(uuid) from public;
grant execute on function public.confirm_repayment(uuid) to authenticated;

create or replace function public.reject_repayment(
  p_repayment_id uuid,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_repay record;
  v_req record;
  v_reason text;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  v_reason := trim(coalesce(p_reason, ''));
  if char_length(v_reason) < 1 or char_length(v_reason) > 300 then
    raise exception 'Enter a brief reason (1 to 300 characters).';
  end if;

  select rp.*
  into v_repay
  from public.saala_repayments rp
  where rp.id = p_repayment_id
  for update;

  if not found then
    raise exception 'Repayment record not found.';
  end if;

  if v_repay.lender_id <> v_uid then
    raise exception 'Only the lender can mark this repayment as not received.';
  end if;

  if v_repay.status <> 'pending' then
    raise exception 'This repayment has already been resolved.';
  end if;

  select sr.*
  into v_req
  from public.saala_requests sr
  where sr.id = v_repay.request_id
  for update;

  if not found or v_req.status not in ('funded', 'repaying') then
    raise exception 'This repayment can no longer be modified.';
  end if;

  update public.saala_repayments
  set status = 'rejected',
      rejection_reason = v_reason,
      resolved_at = now()
  where id = p_repayment_id;
end;
$$;

revoke all on function public.reject_repayment(uuid, text) from public;
grant execute on function public.reject_repayment(uuid, text) to authenticated;

create or replace function public.cancel_repayment(p_repayment_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_repay record;
  v_req record;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  select rp.*
  into v_repay
  from public.saala_repayments rp
  where rp.id = p_repayment_id
  for update;

  if not found then
    raise exception 'Repayment record not found.';
  end if;

  if v_repay.borrower_id <> v_uid then
    raise exception 'Only the borrower can cancel their pending repayment.';
  end if;

  if v_repay.status <> 'pending' then
    raise exception 'Only pending repayments can be cancelled.';
  end if;

  select sr.*
  into v_req
  from public.saala_requests sr
  where sr.id = v_repay.request_id
  for update;

  if not found or v_req.status not in ('funded', 'repaying') then
    raise exception 'This repayment can no longer be cancelled.';
  end if;

  update public.saala_repayments
  set status = 'cancelled',
      resolved_at = now()
  where id = p_repayment_id;
end;
$$;

revoke all on function public.cancel_repayment(uuid) from public;
grant execute on function public.cancel_repayment(uuid) to authenticated;

-- 6. Read RPCs (privacy-safe: NEVER return lender names/amounts to unrelated members or uninvolved admins)

create or replace function public.get_saala_cards(p_request_ids uuid[])
returns table (
  id uuid,
  borrower_id uuid,
  borrower_name text,
  borrower_avatar_url text,
  amount_paise bigint,
  confirmed_paise bigint,
  repaid_paise bigint,
  reason text,
  due_date date,
  visibility text,
  status text,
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
  select
    sr.id,
    sr.borrower_id,
    coalesce(nullif(trim(bp.display_name), ''), 'KSL Friend') as borrower_name,
    bp.avatar_url as borrower_avatar_url,
    sr.amount_paise,
    sr.confirmed_paise,
    sr.repaid_paise,
    sr.reason,
    sr.due_date,
    sr.visibility,
    sr.status,
    sr.created_at
  from public.saala_requests sr
  join public.profiles bp on bp.id = sr.borrower_id
  where sr.id = any(coalesce(p_request_ids, array[]::uuid[]))
    and public.can_view_saala_request(sr.id);
end;
$$;

revoke all on function public.get_saala_cards(uuid[]) from public;
grant execute on function public.get_saala_cards(uuid[]) to authenticated;

create or replace function public.get_saala_feed()
returns table (
  id uuid,
  borrower_id uuid,
  borrower_name text,
  borrower_avatar_url text,
  amount_paise bigint,
  confirmed_paise bigint,
  repaid_paise bigint,
  reason text,
  due_date date,
  visibility text,
  status text,
  conversation_id uuid,
  chat_message_id uuid,
  created_at timestamptz,
  funded_at timestamptz,
  closed_at timestamptz,
  cancelled_at timestamptz,
  my_confirmed_lent_paise bigint,
  my_pending_lent_paise bigint,
  my_confirmed_repaid_paise bigint,
  my_pending_repaid_paise bigint,
  my_waiting_confirm_count bigint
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
    sr.id,
    sr.borrower_id,
    coalesce(nullif(trim(bp.display_name), ''), 'KSL Friend') as borrower_name,
    bp.avatar_url as borrower_avatar_url,
    sr.amount_paise,
    sr.confirmed_paise,
    sr.repaid_paise,
    sr.reason,
    sr.due_date,
    sr.visibility,
    sr.status,
    sr.conversation_id,
    sr.chat_message_id,
    sr.created_at,
    sr.funded_at,
    sr.closed_at,
    sr.cancelled_at,
    coalesce((
      select sum(sc.amount_paise)::bigint
      from public.saala_contributions sc
      where sc.request_id = sr.id
        and sc.lender_id = v_uid
        and sc.status = 'confirmed'
    ), 0::bigint) as my_confirmed_lent_paise,
    coalesce((
      select sum(sc.amount_paise)::bigint
      from public.saala_contributions sc
      where sc.request_id = sr.id
        and sc.lender_id = v_uid
        and sc.status = 'pending'
    ), 0::bigint) as my_pending_lent_paise,
    coalesce((
      select sum(rp.amount_paise)::bigint
      from public.saala_repayments rp
      where rp.request_id = sr.id
        and rp.lender_id = v_uid
        and rp.status = 'confirmed'
    ), 0::bigint) as my_confirmed_repaid_paise,
    coalesce((
      select sum(rp.amount_paise)::bigint
      from public.saala_repayments rp
      where rp.request_id = sr.id
        and rp.lender_id = v_uid
        and rp.status = 'pending'
    ), 0::bigint) as my_pending_repaid_paise,
    (
      case
        when sr.borrower_id = v_uid and sr.status = 'open' then (
          select count(*)::bigint
          from public.saala_contributions sc
          where sc.request_id = sr.id and sc.status = 'pending'
        )
        when sr.borrower_id <> v_uid and sr.status in ('funded', 'repaying') then (
          select count(*)::bigint
          from public.saala_repayments rp
          where rp.request_id = sr.id and rp.lender_id = v_uid and rp.status = 'pending'
        )
        else 0::bigint
      end
    ) as my_waiting_confirm_count
  from public.saala_requests sr
  join public.profiles bp on bp.id = sr.borrower_id
  where public.can_view_saala_request(sr.id)
  order by sr.created_at desc, sr.id desc;
end;
$$;

revoke all on function public.get_saala_feed() from public;
grant execute on function public.get_saala_feed() to authenticated;

create or replace function public.get_saala_request_detail(p_request_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_req jsonb;
  v_is_borrower boolean;
  v_contribs jsonb;
  v_repays jsonb;
  v_recipients jsonb;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  if not public.can_view_saala_request(p_request_id) then
    raise exception 'You do not have access to this Saala request.';
  end if;

  select jsonb_build_object(
    'id', sr.id,
    'borrower_id', sr.borrower_id,
    'borrower_name', coalesce(nullif(trim(bp.display_name), ''), 'KSL Friend'),
    'borrower_avatar_url', bp.avatar_url,
    'amount_paise', sr.amount_paise,
    'confirmed_paise', sr.confirmed_paise,
    'repaid_paise', sr.repaid_paise,
    'reason', sr.reason,
    'due_date', sr.due_date,
    'visibility', sr.visibility,
    'status', sr.status,
    'conversation_id', sr.conversation_id,
    'chat_message_id', sr.chat_message_id,
    'created_at', sr.created_at,
    'funded_at', sr.funded_at,
    'closed_at', sr.closed_at,
    'cancelled_at', sr.cancelled_at
  )
  into v_req
  from public.saala_requests sr
  join public.profiles bp on bp.id = sr.borrower_id
  where sr.id = p_request_id;

  if v_req is null then
    raise exception 'Saala request not found.';
  end if;

  v_is_borrower := (v_req ->> 'borrower_id')::uuid = v_uid;

  -- Strictly scoped: only borrower sees all lenders; a lender sees ONLY their own rows.
  -- Unrelated members & uninvolved admins receive empty arrays [].
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', sc.id,
      'request_id', sc.request_id,
      'lender_id', sc.lender_id,
      'lender_name', coalesce(nullif(trim(lp.display_name), ''), 'KSL Friend'),
      'lender_avatar_url', lp.avatar_url,
      'amount_paise', sc.amount_paise,
      'method', sc.method,
      'reference', sc.reference,
      'status', sc.status,
      'rejection_reason', sc.rejection_reason,
      'created_at', sc.created_at,
      'resolved_at', sc.resolved_at
    )
    order by sc.created_at desc, sc.id desc
  ), '[]'::jsonb)
  into v_contribs
  from public.saala_contributions sc
  join public.profiles lp on lp.id = sc.lender_id
  where sc.request_id = p_request_id
    and (v_is_borrower or sc.lender_id = v_uid);

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', rp.id,
      'request_id', rp.request_id,
      'borrower_id', rp.borrower_id,
      'lender_id', rp.lender_id,
      'lender_name', coalesce(nullif(trim(lp.display_name), ''), 'KSL Friend'),
      'lender_avatar_url', lp.avatar_url,
      'amount_paise', rp.amount_paise,
      'method', rp.method,
      'reference', rp.reference,
      'status', rp.status,
      'rejection_reason', rp.rejection_reason,
      'created_at', rp.created_at,
      'resolved_at', rp.resolved_at
    )
    order by rp.created_at desc, rp.id desc
  ), '[]'::jsonb)
  into v_repays
  from public.saala_repayments rp
  join public.profiles lp on lp.id = rp.lender_id
  where rp.request_id = p_request_id
    and (v_is_borrower or rp.lender_id = v_uid);

  if v_is_borrower then
    select coalesce(jsonb_agg(
      jsonb_build_object(
        'user_id', r.user_id,
        'display_name', coalesce(nullif(trim(pr.display_name), ''), 'KSL Friend'),
        'avatar_url', pr.avatar_url
      )
      order by pr.display_name asc
    ), '[]'::jsonb)
    into v_recipients
    from public.saala_request_recipients r
    join public.profiles pr on pr.id = r.user_id
    where r.request_id = p_request_id;
  else
    v_recipients := '[]'::jsonb;
  end if;

  return jsonb_build_object(
    'request', v_req,
    'contributions', v_contribs,
    'repayments', v_repays,
    'recipients', v_recipients
  );
end;
$$;

revoke all on function public.get_saala_request_detail(uuid) from public;
grant execute on function public.get_saala_request_detail(uuid) to authenticated;

create or replace function public.get_saala_waiting_count()
returns int
language sql
stable
security definer
set search_path = public
as $$
  select
    case
      when auth.uid() is null or public.get_my_role() not in ('member', 'admin') then 0
      else (
        (
          select count(*)::int
          from public.saala_contributions sc
          join public.saala_requests sr on sr.id = sc.request_id
          where sr.borrower_id = auth.uid()
            and sr.status = 'open'
            and sc.status = 'pending'
        )
        +
        (
          select count(*)::int
          from public.saala_repayments rp
          join public.saala_requests sr on sr.id = rp.request_id
          where rp.lender_id = auth.uid()
            and sr.status in ('funded', 'repaying')
            and rp.status = 'pending'
        )
      )
    end;
$$;

revoke all on function public.get_saala_waiting_count() from public;
grant execute on function public.get_saala_waiting_count() to authenticated;

create or replace function public.get_my_saala_waiting()
returns table (
  payment_kind text,
  id uuid,
  request_id uuid,
  request_reason text,
  counterparty_id uuid,
  counterparty_name text,
  counterparty_avatar_url text,
  amount_paise bigint,
  method text,
  reference text,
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
      'contribution'::text as payment_kind,
      sc.id,
      sc.request_id,
      sr.reason as request_reason,
      sc.lender_id as counterparty_id,
      coalesce(nullif(trim(lp.display_name), ''), 'KSL Friend') as counterparty_name,
      lp.avatar_url as counterparty_avatar_url,
      sc.amount_paise,
      sc.method,
      sc.reference,
      sc.created_at
    from public.saala_contributions sc
    join public.saala_requests sr on sr.id = sc.request_id
    join public.profiles lp on lp.id = sc.lender_id
    where sr.borrower_id = v_uid
      and sr.status = 'open'
      and sc.status = 'pending'

    union all

    select
      'repayment'::text as payment_kind,
      rp.id,
      rp.request_id,
      sr.reason as request_reason,
      rp.borrower_id as counterparty_id,
      coalesce(nullif(trim(bp.display_name), ''), 'KSL Friend') as counterparty_name,
      bp.avatar_url as counterparty_avatar_url,
      rp.amount_paise,
      rp.method,
      rp.reference,
      rp.created_at
    from public.saala_repayments rp
    join public.saala_requests sr on sr.id = rp.request_id
    join public.profiles bp on bp.id = rp.borrower_id
    where rp.lender_id = v_uid
      and sr.status in ('funded', 'repaying')
      and rp.status = 'pending'
  ) w
  order by w.created_at desc, w.id desc;
end;
$$;

revoke all on function public.get_my_saala_waiting() from public;
grant execute on function public.get_my_saala_waiting() to authenticated;
