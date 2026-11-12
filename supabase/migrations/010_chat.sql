-- ============================================================================
-- Milestone 8: Group & 1:1 Chat, Stickers, Chat Media & 30-Day Expiry
-- Paste this entire file into Supabase Dashboard -> SQL Editor -> New query
-- ============================================================================

-- 1. Core tables: conversations, conversation_members, sticker_packs, stickers, messages

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('group', 'direct')),
  name text,
  direct_key text unique,
  created_at timestamptz not null default now(),
  constraint conversations_type_fields_check check (
    (type = 'group'
      and name is not null
      and char_length(trim(name)) between 1 and 80
      and direct_key is null)
    or
    (type = 'direct'
      and name is null
      and direct_key is not null
      and trim(direct_key) <> '')
  )
);

-- Strictly one group chat ("KSL Kutumba Samithi")
create unique index if not exists conversations_single_group_idx
  on public.conversations (type)
  where type = 'group';

create table if not exists public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

create index if not exists conversation_members_user_idx
  on public.conversation_members (user_id, conversation_id);

create table if not exists public.sticker_packs (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 50),
  owner_id uuid references public.profiles(id) on delete cascade,
  is_builtin boolean not null default false,
  created_at timestamptz not null default now(),
  constraint sticker_packs_owner_check check (
    (is_builtin = true and owner_id is null)
    or
    (is_builtin = false and owner_id is not null)
  )
);

create unique index if not exists sticker_packs_user_pack_idx
  on public.sticker_packs (owner_id)
  where is_builtin = false;

create table if not exists public.stickers (
  id uuid primary key default gen_random_uuid(),
  pack_id uuid not null references public.sticker_packs(id) on delete cascade,
  label text not null default 'Sticker' check (char_length(trim(label)) between 1 and 40),
  storage_path text not null check (trim(storage_path) <> ''),
  uploaded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists stickers_pack_created_idx
  on public.stickers (pack_id, created_at asc, id asc);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('text', 'sticker', 'image', 'video')),
  body text,
  sticker_id uuid references public.stickers(id) on delete set null,
  media_path text,
  media_w int,
  media_h int,
  media_bytes int,
  media_expires_at timestamptz,
  media_expired boolean not null default false,
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint messages_kind_payload_check check (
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
        )
      )
    )
  )
);

create index if not exists messages_conv_created_idx
  on public.messages (conversation_id, created_at desc, id desc);
create index if not exists messages_sender_created_idx
  on public.messages (sender_id, created_at desc);
create index if not exists messages_media_cleanup_idx
  on public.messages (media_expires_at asc)
  where media_expired = false and media_path is not null;

-- 2. Helper: check active member/admin status AND membership in a conversation
--    Note: Admin has NO special override here!

create or replace function public.is_conversation_member(p_conversation_id uuid)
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
      from public.conversation_members cm
      where cm.conversation_id = p_conversation_id
        and cm.user_id = auth.uid()
    );
$$;

revoke all on function public.is_conversation_member(uuid) from public;
grant execute on function public.is_conversation_member(uuid) to authenticated;

-- 3. Seed group chat "KSL Kutumba Samithi" + sync every active member/admin

insert into public.conversations (id, type, name, direct_key)
values (
  '00000000-0000-4000-8000-000000000001',
  'group',
  'KSL Kutumba Samithi',
  null
)
on conflict do nothing;

insert into public.conversation_members (conversation_id, user_id)
select
  c.id,
  p.id
from public.conversations c
join public.profiles p on p.role in ('member', 'admin') and p.is_blocked = false
where c.type = 'group'
on conflict (conversation_id, user_id) do nothing;

create or replace function public.sync_group_chat_membership()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_group_id uuid;
begin
  select id into v_group_id
  from public.conversations
  where type = 'group'
  limit 1;

  if v_group_id is null then
    return new;
  end if;

  if new.role in ('member', 'admin') and new.is_blocked = false then
    insert into public.conversation_members (conversation_id, user_id)
    values (v_group_id, new.id)
    on conflict (conversation_id, user_id) do nothing;
  end if;

  return new;
end;
$$;

drop trigger if exists sync_profile_group_chat on public.profiles;
create trigger sync_profile_group_chat
  after insert or update of role, is_blocked on public.profiles
  for each row
  execute function public.sync_group_chat_membership();

-- 4. Seed the 2 built-in original sticker packs (12 stickers each, stored in /public/stickers)

insert into public.sticker_packs (id, name, owner_id, is_builtin)
values
  ('10000000-0000-4000-8000-000000000001', 'KSL Classics', null, true),
  ('10000000-0000-4000-8000-000000000002', 'Bengaluru Moods', null, true)
on conflict (id) do update
  set name = excluded.name,
      is_builtin = true,
      owner_id = null;

insert into public.stickers (id, pack_id, label, storage_path, uploaded_by)
values
  -- Pack 1: KSL Classics
  ('10000001-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Cutting Chai', '/stickers/pack1/01.svg', null),
  ('10000001-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'Masala Dosa', '/stickers/pack1/02.svg', null),
  ('10000001-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', 'Auto OMW', '/stickers/pack1/03.svg', null),
  ('10000001-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001', 'Filter Kaapi', '/stickers/pack1/04.svg', null),
  ('10000001-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000001', 'Namaskara', '/stickers/pack1/05.svg', null),
  ('10000001-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000001', 'Big Love', '/stickers/pack1/06.svg', null),
  ('10000001-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000001', 'Super!', '/stickers/pack1/07.svg', null),
  ('10000001-0000-4000-8000-000000000008', '10000000-0000-4000-8000-000000000001', 'Haha', '/stickers/pack1/08.svg', null),
  ('10000001-0000-4000-8000-000000000009', '10000000-0000-4000-8000-000000000001', 'Party!', '/stickers/pack1/09.svg', null),
  ('10000001-0000-4000-8000-000000000010', '10000000-0000-4000-8000-000000000001', 'Cricket?', '/stickers/pack1/10.svg', null),
  ('10000001-0000-4000-8000-000000000011', '10000000-0000-4000-8000-000000000001', 'Scene Set', '/stickers/pack1/11.svg', null),
  ('10000001-0000-4000-8000-000000000012', '10000000-0000-4000-8000-000000000001', 'Treat Time', '/stickers/pack1/12.svg', null),
  -- Pack 2: Bengaluru Moods
  ('10000002-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002', 'Rain!', '/stickers/pack2/01.svg', null),
  ('10000002-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002', 'Traffic Oops', '/stickers/pack2/02.svg', null),
  ('10000002-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000002', 'Chilling', '/stickers/pack2/03.svg', null),
  ('10000002-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000002', 'High Five', '/stickers/pack2/04.svg', null),
  ('10000002-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000002', 'Goodnight', '/stickers/pack2/05.svg', null),
  ('10000002-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000002', 'What?!', '/stickers/pack2/06.svg', null),
  ('10000002-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000002', 'Good Morning', '/stickers/pack2/07.svg', null),
  ('10000002-0000-4000-8000-000000000008', '10000000-0000-4000-8000-000000000002', 'Awesome', '/stickers/pack2/08.svg', null),
  ('10000002-0000-4000-8000-000000000009', '10000000-0000-4000-8000-000000000002', 'Warm Hug', '/stickers/pack2/09.svg', null),
  ('10000002-0000-4000-8000-000000000010', '10000000-0000-4000-8000-000000000002', 'Done!', '/stickers/pack2/10.svg', null),
  ('10000002-0000-4000-8000-000000000011', '10000000-0000-4000-8000-000000000002', 'Trip Plan?', '/stickers/pack2/11.svg', null),
  ('10000002-0000-4000-8000-000000000012', '10000000-0000-4000-8000-000000000002', 'Sorry!', '/stickers/pack2/12.svg', null)
on conflict (id) do update
  set label = excluded.label,
      storage_path = excluded.storage_path;

-- 5. Triggers on messages and stickers (abuse limits, 30-day expiry, sticker cap)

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
  -- Force canonical server timestamps & expiry
  new.created_at := coalesce(new.created_at, now());
  new.deleted_at := null;
  new.media_expired := false;

  if new.kind in ('image', 'video') then
    new.media_expires_at := new.created_at + interval '30 days';
  else
    new.media_expires_at := null;
  end if;

  -- Max 30 messages per minute per sender
  select count(*)
  into v_min_count
  from public.messages m
  where m.sender_id = new.sender_id
    and m.created_at >= now() - interval '1 minute';

  if v_min_count >= 30 then
    raise exception 'Slow down a bit: you can send at most 30 messages per minute.';
  end if;

  -- Max 40 media messages per IST day per sender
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

drop trigger if exists check_message_before_insert on public.messages;
create trigger check_message_before_insert
  before insert on public.messages
  for each row
  execute function public.prepare_and_rate_limit_message();

create or replace function public.enforce_max_user_stickers()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int;
begin
  if new.uploaded_by is null then
    return new;
  end if;

  select count(*)
  into v_count
  from public.stickers s
  where s.uploaded_by = new.uploaded_by;

  if v_count >= 30 then
    raise exception 'Sticker limit reached: you can upload at most 30 custom stickers.';
  end if;

  return new;
end;
$$;

drop trigger if exists check_max_user_stickers on public.stickers;
create trigger check_max_user_stickers
  before insert on public.stickers
  for each row
  execute function public.enforce_max_user_stickers();

-- 6. Row-Level Security (RLS) on every chat & sticker table
--    CRITICAL: Admin has NO special access to private chats or messages.

alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.sticker_packs enable row level security;
alter table public.stickers enable row level security;

-- conversations: read only when caller is an active member of that conversation
drop policy if exists "Conversation members can read conversations" on public.conversations;
create policy "Conversation members can read conversations"
  on public.conversations
  for select
  to authenticated
  using (public.is_conversation_member(id));

-- conversation_members: read only for conversations caller belongs to
drop policy if exists "Conversation members can read roster" on public.conversation_members;
create policy "Conversation members can read roster"
  on public.conversation_members
  for select
  to authenticated
  using (public.is_conversation_member(conversation_id));

-- messages: read only for conversations caller belongs to; insert only as self into own conversations;
--           no direct UPDATE/DELETE policies (must use delete_my_message RPC)
drop policy if exists "Conversation members can read messages" on public.messages;
create policy "Conversation members can read messages"
  on public.messages
  for select
  to authenticated
  using (public.is_conversation_member(conversation_id));

drop policy if exists "Members can send messages to own conversations" on public.messages;
create policy "Members can send messages to own conversations"
  on public.messages
  for insert
  to authenticated
  with check (
    auth.uid() = sender_id
    and public.is_conversation_member(conversation_id)
  );

-- sticker_packs: active members/admins can read all; insert only own custom pack
drop policy if exists "Members can read sticker packs" on public.sticker_packs;
create policy "Members can read sticker packs"
  on public.sticker_packs
  for select
  to authenticated
  using (public.get_my_role() in ('member', 'admin'));

drop policy if exists "Members can create own sticker pack" on public.sticker_packs;
create policy "Members can create own sticker pack"
  on public.sticker_packs
  for insert
  to authenticated
  with check (
    public.get_my_role() in ('member', 'admin')
    and is_builtin = false
    and owner_id = auth.uid()
  );

-- stickers: active members/admins can read all; upload only into own non-builtin pack; delete only own
drop policy if exists "Members can read stickers" on public.stickers;
create policy "Members can read stickers"
  on public.stickers
  for select
  to authenticated
  using (public.get_my_role() in ('member', 'admin'));

drop policy if exists "Members can add stickers to own pack" on public.stickers;
create policy "Members can add stickers to own pack"
  on public.stickers
  for insert
  to authenticated
  with check (
    public.get_my_role() in ('member', 'admin')
    and uploaded_by = auth.uid()
    and exists (
      select 1
      from public.sticker_packs sp
      where sp.id = pack_id
        and sp.is_builtin = false
        and sp.owner_id = auth.uid()
    )
  );

drop policy if exists "Members can delete own stickers" on public.stickers;
create policy "Members can delete own stickers"
  on public.stickers
  for delete
  to authenticated
  using (
    public.get_my_role() in ('member', 'admin')
    and uploaded_by = auth.uid()
  );

-- 7. RPCs (SECURITY DEFINER, safe search_path = public)

create or replace function public.get_or_create_direct(p_other_user uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_key text;
  v_conv_id uuid;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  if p_other_user is null or p_other_user = v_uid then
    raise exception 'Choose another KSL member to chat with.';
  end if;

  if not exists (
    select 1
    from public.profiles pr
    where pr.id = p_other_user
      and pr.role in ('member', 'admin')
      and pr.is_blocked = false
  ) then
    raise exception 'Direct chats are only allowed between active KSL members.';
  end if;

  v_key := case
    when v_uid::text < p_other_user::text then v_uid::text || ':' || p_other_user::text
    else p_other_user::text || ':' || v_uid::text
  end;

  insert into public.conversations (type, name, direct_key)
  values ('direct', null, v_key)
  on conflict (direct_key) do nothing;

  select c.id into v_conv_id
  from public.conversations c
  where c.direct_key = v_key;

  insert into public.conversation_members (conversation_id, user_id)
  values
    (v_conv_id, v_uid),
    (v_conv_id, p_other_user)
  on conflict (conversation_id, user_id) do nothing;

  return v_conv_id;
end;
$$;

revoke all on function public.get_or_create_direct(uuid) from public;
grant execute on function public.get_or_create_direct(uuid) to authenticated;

create or replace function public.get_my_conversations()
returns table (
  id uuid,
  type text,
  name text,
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
    order by m.created_at desc, m.id desc
    limit 1
  ) last_m on true
  left join public.profiles sender_prof on sender_prof.id = last_m.sender_id
  where cm.user_id = v_uid
  order by
    (c.type = 'group') desc,
    coalesce(last_m.created_at, c.created_at) desc;
end;
$$;

revoke all on function public.get_my_conversations() from public;
grant execute on function public.get_my_conversations() to authenticated;

create or replace function public.mark_conversation_read(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
begin
  v_uid := auth.uid();
  if not public.is_conversation_member(p_conversation_id) then
    raise exception 'You are not a member of this conversation.';
  end if;

  update public.conversation_members
  set last_read_at = now()
  where conversation_id = p_conversation_id
    and user_id = v_uid;
end;
$$;

revoke all on function public.mark_conversation_read(uuid) from public;
grant execute on function public.mark_conversation_read(uuid) to authenticated;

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

create or replace function public.get_or_create_my_sticker_pack()
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_pack_id uuid;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  select sp.id into v_pack_id
  from public.sticker_packs sp
  where sp.owner_id = v_uid
    and sp.is_builtin = false
  limit 1;

  if v_pack_id is null then
    insert into public.sticker_packs (name, owner_id, is_builtin)
    values ('My stickers', v_uid, false)
    on conflict do nothing
    returning id into v_pack_id;

    if v_pack_id is null then
      select sp.id into v_pack_id
      from public.sticker_packs sp
      where sp.owner_id = v_uid
        and sp.is_builtin = false
      limit 1;
    end if;
  end if;

  return v_pack_id;
end;
$$;

revoke all on function public.get_or_create_my_sticker_pack() from public;
grant execute on function public.get_or_create_my_sticker_pack() to authenticated;

-- 8. Enable Supabase Realtime on messages (Realtime strictly respects RLS!)

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;
end $$;

-- 9. Private Storage buckets: "chat-media" (8 MB) and "stickers" (100 KB)

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  (
    'chat-media',
    'chat-media',
    false,
    8388608,
    array[
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/gif',
      'video/mp4',
      'video/webm',
      'video/quicktime'
    ]
  ),
  (
    'stickers',
    'stickers',
    false,
    102400,
    array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
  )
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- chat-media storage RLS: path = <conversation_id>/<message_id>.<ext>
-- Only active members of that conversation can read/upload; no admin override.

drop policy if exists "Conversation members can read chat-media" on storage.objects;
create policy "Conversation members can read chat-media"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'chat-media'
    and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and public.is_conversation_member(((storage.foldername(name))[1])::uuid)
  );

drop policy if exists "Conversation members can upload chat-media" on storage.objects;
create policy "Conversation members can upload chat-media"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'chat-media'
    and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and public.is_conversation_member(((storage.foldername(name))[1])::uuid)
  );

drop policy if exists "Senders can delete own chat-media" on storage.objects;
create policy "Senders can delete own chat-media"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'chat-media'
    and owner = auth.uid()
    and public.get_my_role() in ('member', 'admin')
  );

-- stickers storage RLS: private bucket, active members can read all; upload/delete only in own <uid>/ folder

drop policy if exists "Active members can read stickers storage" on storage.objects;
create policy "Active members can read stickers storage"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'stickers'
    and public.get_my_role() in ('member', 'admin')
  );

drop policy if exists "Members can upload own stickers" on storage.objects;
create policy "Members can upload own stickers"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'stickers'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.get_my_role() in ('member', 'admin')
  );

drop policy if exists "Members can delete own stickers storage" on storage.objects;
create policy "Members can delete own stickers storage"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'stickers'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.get_my_role() in ('member', 'admin')
  );

