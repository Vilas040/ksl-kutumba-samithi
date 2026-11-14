-- Migration 028: Message reactions in 1:1 and group chat & quick reactions
-- Adds message_reactions table, user_quick_reactions table, rate limits,
-- SECURITY DEFINER RPCs for setting/clearing reactions and custom quick emoji,
-- single-query reaction summaries in get_chat_messages, and realtime publication.

-- 1. Create message_reactions table
create table if not exists public.message_reactions (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null check (char_length(emoji) between 1 and 16),
  created_at timestamptz not null default now(),
  constraint message_reactions_user_message_unique unique (message_id, user_id)
);

create index if not exists idx_message_reactions_message_id
  on public.message_reactions (message_id);

create index if not exists idx_message_reactions_user_id
  on public.message_reactions (user_id);

-- 2. Create user_quick_reactions table (per-user custom 4 quick emojis)
create table if not exists public.user_quick_reactions (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  emojis text[] not null check (cardinality(emojis) = 4),
  updated_at timestamptz not null default now()
);

-- 3. Dedicated reaction rate-limit tracking table (max 60 reactions / minute / user)
create table if not exists public.reaction_rate_limits (
  user_id uuid not null references public.profiles(id) on delete cascade,
  action_time timestamptz not null default now()
);

create index if not exists idx_reaction_rate_limits_user_time
  on public.reaction_rate_limits (user_id, action_time);

-- 4. Enable Row-Level Security (strict RLS, no direct client writes)
alter table public.message_reactions enable row level security;
alter table public.user_quick_reactions enable row level security;
alter table public.reaction_rate_limits enable row level security;

-- Revoke direct writes from client roles
revoke all on public.message_reactions from anon, authenticated, public;
revoke all on public.user_quick_reactions from anon, authenticated, public;
revoke all on public.reaction_rate_limits from anon, authenticated, public;

-- Grant select to authenticated
grant select on public.message_reactions to authenticated;
grant select on public.user_quick_reactions to authenticated;

-- Policies: only chat members can read message reactions
drop policy if exists "Chat members can read message reactions" on public.message_reactions;
create policy "Chat members can read message reactions"
  on public.message_reactions
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.messages m
      where m.id = message_reactions.message_id
        and public.is_conversation_member(m.conversation_id)
    )
  );

-- Policy: users can read their own quick reaction preferences
drop policy if exists "Users can read own quick reactions" on public.user_quick_reactions;
create policy "Users can read own quick reactions"
  on public.user_quick_reactions
  for select
  to authenticated
  using (auth.uid() = user_id);

-- 5. Helper function: validate emoji character sequences
create or replace function public.is_valid_chat_emoji(p_emoji text)
returns boolean
language plpgsql
immutable
as $$
declare
  v_len int;
begin
  if p_emoji is null then
    return false;
  end if;

  v_len := char_length(p_emoji);
  if v_len < 1 or v_len > 16 then
    return false;
  end if;

  -- Reject ASCII letters, digits, whitespace, control characters, or common punctuation
  if p_emoji ~ '[a-zA-Z0-9[:cntrl:][:space:]`~!@#$%^&*()_+=|\\{\\}\\[\\]:;"''<>,.?/\-]' then
    return false;
  end if;

  -- Match standard Unicode emoji blocks, pictographs, symbols, dingbats, transport, flags, modifiers
  if p_emoji ~ '[\u200D\uFE0E\uFE0F\u00A9\u00AE\u203C\u2049\u2122\u2139\u2194-\u21AA\u231A-\u23FA\u24C2\u25AA-\u27BF\u2934-\u2B55\u3030\u303D\u3297\u3299\U0001F000-\U0001FAFF]' then
    return true;
  end if;

  return false;
end;
$$;

-- 6. RPC: toggle_message_reaction
-- Adds reaction if not set; replaces if different; removes if same.
create or replace function public.toggle_message_reaction(
  p_message_id uuid,
  p_emoji text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_role text;
  v_conv_id uuid;
  v_deleted_at timestamptz;
  v_saala_req uuid;
  v_saala_contrib uuid;
  v_saala_repay uuid;
  v_clean_emoji text;
  v_rate_count int;
  v_existing_id uuid;
  v_existing_emoji text;
begin
  v_uid := auth.uid();
  v_role := public.get_my_role();

  if v_uid is null or v_role not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  v_clean_emoji := trim(p_emoji);
  if not public.is_valid_chat_emoji(v_clean_emoji) then
    raise exception 'Invalid emoji: %', p_emoji;
  end if;

  -- Verify message exists and is not soft-deleted
  select
    conversation_id,
    deleted_at,
    saala_request_id,
    saala_contribution_id,
    saala_repayment_id
  into
    v_conv_id,
    v_deleted_at,
    v_saala_req,
    v_saala_contrib,
    v_saala_repay
  from public.messages
  where id = p_message_id;

  if not found then
    raise exception 'Message does not exist.';
  end if;

  if v_deleted_at is not null then
    raise exception 'Cannot react to a deleted message.';
  end if;

  if not public.is_conversation_member(v_conv_id) then
    raise exception 'You are not a member of this conversation.';
  end if;

  -- Saala visibility check if message is a loan card or transaction receipt
  if v_saala_req is not null and not public.can_view_saala_request(v_saala_req) then
    raise exception 'Message is not visible to you.';
  end if;
  if v_saala_contrib is not null and not public.can_view_saala_contribution(v_saala_contrib) then
    raise exception 'Message is not visible to you.';
  end if;
  if v_saala_repay is not null and not public.can_view_saala_repayment(v_saala_repay) then
    raise exception 'Message is not visible to you.';
  end if;

  -- Purge stale rate limit rows (> 2 min) and enforce max 60/min limit
  delete from public.reaction_rate_limits
  where action_time < now() - interval '2 minutes';

  select count(*)
  into v_rate_count
  from public.reaction_rate_limits
  where user_id = v_uid and action_time >= now() - interval '1 minute';

  if v_rate_count >= 60 then
    raise exception 'Slow down a bit: reaction rate limit exceeded (max 60 per minute).';
  end if;

  insert into public.reaction_rate_limits (user_id, action_time)
  values (v_uid, now());

  -- Check existing reaction
  select id, emoji
  into v_existing_id, v_existing_emoji
  from public.message_reactions
  where message_id = p_message_id and user_id = v_uid;

  if found then
    if v_existing_emoji = v_clean_emoji then
      -- Same emoji: remove it
      delete from public.message_reactions where id = v_existing_id;
      return jsonb_build_object(
        'action', 'removed',
        'message_id', p_message_id,
        'emoji', v_clean_emoji,
        'user_id', v_uid
      );
    else
      -- Different emoji: replace it
      update public.message_reactions
      set emoji = v_clean_emoji, created_at = now()
      where id = v_existing_id;

      return jsonb_build_object(
        'action', 'updated',
        'message_id', p_message_id,
        'emoji', v_clean_emoji,
        'user_id', v_uid
      );
    end if;
  else
    -- New reaction: insert
    insert into public.message_reactions (message_id, user_id, emoji)
    values (p_message_id, v_uid, v_clean_emoji);

    return jsonb_build_object(
      'action', 'added',
      'message_id', p_message_id,
      'emoji', v_clean_emoji,
      'user_id', v_uid
    );
  end if;
end;
$$;

revoke all on function public.toggle_message_reaction(uuid, text) from public;
grant execute on function public.toggle_message_reaction(uuid, text) to authenticated;

-- 7. RPC: get_message_reactions_detail
-- Returns list of all reactions on a message with user profile information
create or replace function public.get_message_reactions_detail(p_message_id uuid)
returns table (
  user_id uuid,
  display_name text,
  avatar_url text,
  emoji text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_role text;
  v_conv_id uuid;
begin
  v_uid := auth.uid();
  v_role := public.get_my_role();

  if v_uid is null or v_role not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  select conversation_id into v_conv_id
  from public.messages
  where id = p_message_id and deleted_at is null;

  if not found then
    raise exception 'Message not found.';
  end if;

  if not public.is_conversation_member(v_conv_id) then
    raise exception 'You are not a member of this conversation.';
  end if;

  return query
  select
    mr.user_id,
    coalesce(p.display_name, 'KSL Member') as display_name,
    p.avatar_url,
    mr.emoji,
    mr.created_at
  from public.message_reactions mr
  join public.profiles p on p.id = mr.user_id
  where mr.message_id = p_message_id
  order by mr.created_at asc;
end;
$$;

revoke all on function public.get_message_reactions_detail(uuid) from public;
grant execute on function public.get_message_reactions_detail(uuid) to authenticated;

-- 8. Quick reactions RPCs: get, set, reset
create or replace function public.get_my_quick_reactions()
returns text[]
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_role text;
  v_res text[];
begin
  v_uid := auth.uid();
  v_role := public.get_my_role();

  if v_uid is null or v_role not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  select emojis into v_res
  from public.user_quick_reactions
  where user_id = v_uid;

  if v_res is null or cardinality(v_res) <> 4 then
    return array['😂', '😭', '❤️', '😮'];
  end if;

  return v_res;
end;
$$;

revoke all on function public.get_my_quick_reactions() from public;
grant execute on function public.get_my_quick_reactions() to authenticated;

create or replace function public.set_my_quick_reactions(p_emojis text[])
returns text[]
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_role text;
  v_distinct_count int;
  v_i int;
  v_e text;
begin
  v_uid := auth.uid();
  v_role := public.get_my_role();

  if v_uid is null or v_role not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  if p_emojis is null or cardinality(p_emojis) <> 4 then
    raise exception 'Must provide exactly 4 emojis.';
  end if;

  select count(distinct e) into v_distinct_count
  from unnest(p_emojis) as e;

  if v_distinct_count <> 4 then
    raise exception 'Quick reactions must contain exactly 4 distinct emojis.';
  end if;

  for v_i in 1..4 loop
    v_e := trim(p_emojis[v_i]);
    if not public.is_valid_chat_emoji(v_e) then
      raise exception 'Invalid emoji in quick reactions: %', v_e;
    end if;
  end loop;

  insert into public.user_quick_reactions (user_id, emojis, updated_at)
  values (v_uid, p_emojis, now())
  on conflict (user_id) do update
  set emojis = excluded.emojis,
      updated_at = now();

  return p_emojis;
end;
$$;

revoke all on function public.set_my_quick_reactions(text[]) from public;
grant execute on function public.set_my_quick_reactions(text[]) to authenticated;

create or replace function public.reset_my_quick_reactions()
returns text[]
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_role text;
begin
  v_uid := auth.uid();
  v_role := public.get_my_role();

  if v_uid is null or v_role not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  delete from public.user_quick_reactions
  where user_id = v_uid;

  return array['😂', '😭', '❤️', '😮'];
end;
$$;

revoke all on function public.reset_my_quick_reactions() from public;
grant execute on function public.reset_my_quick_reactions() to authenticated;

-- 9. Update get_chat_messages to include aggregated reaction summaries (no N+1)
drop function if exists public.get_chat_messages(uuid, int, timestamptz, uuid);

create or replace function public.get_chat_messages(
  p_conversation_id uuid,
  p_limit int default 30,
  p_before_created_at timestamptz default null,
  p_before_id uuid default null
)
returns table (
  id uuid,
  conversation_id uuid,
  sender_id uuid,
  kind text,
  body text,
  sticker_id uuid,
  media_path text,
  media_w int,
  media_h int,
  media_bytes int,
  media_expires_at timestamptz,
  media_expired boolean,
  saala_request_id uuid,
  saala_contribution_id uuid,
  saala_repayment_id uuid,
  post_id uuid,
  created_at timestamptz,
  deleted_at timestamptz,
  reply_to_message_id uuid,
  reply_sender_id uuid,
  reply_sender_name text,
  reply_kind text,
  reply_body text,
  reply_media_path text,
  reply_media_expired boolean,
  reply_deleted boolean,
  reactions jsonb
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_limit int;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    return;
  end if;

  if not public.is_conversation_member(p_conversation_id) then
    return;
  end if;

  v_limit := least(greatest(coalesce(p_limit, 30), 1), 100);

  return query
  select
    m.id,
    m.conversation_id,
    m.sender_id,
    m.kind,
    m.body,
    m.sticker_id,
    m.media_path,
    m.media_w,
    m.media_h,
    m.media_bytes,
    m.media_expires_at,
    m.media_expired,
    m.saala_request_id,
    m.saala_contribution_id,
    m.saala_repayment_id,
    m.post_id,
    m.created_at,
    m.deleted_at,
    m.reply_to_message_id,
    orig.sender_id as reply_sender_id,
    orig_prof.display_name as reply_sender_name,
    orig.kind as reply_kind,
    orig.body as reply_body,
    orig.media_path as reply_media_path,
    coalesce(orig.media_expired, false) as reply_media_expired,
    (orig.deleted_at is not null or (m.reply_to_message_id is not null and orig.id is null)) as reply_deleted,
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'emoji', r.emoji,
        'count', r.cnt,
        'reacted_by_me', r.reacted_by_me
      ) order by r.cnt desc, r.first_at asc)
      from (
        select
          mr.emoji,
          count(*)::int as cnt,
          bool_or(mr.user_id = v_uid) as reacted_by_me,
          min(mr.created_at) as first_at
        from public.message_reactions mr
        where mr.message_id = m.id
        group by mr.emoji
      ) r
    ), '[]'::jsonb) as reactions
  from public.messages m
  left join public.messages orig on orig.id = m.reply_to_message_id
  left join public.profiles orig_prof on orig_prof.id = orig.sender_id
  where m.conversation_id = p_conversation_id
    and (p_before_created_at is null or m.created_at < p_before_created_at or (m.created_at = p_before_created_at and m.id < p_before_id))
    and (m.saala_request_id is null or public.can_view_saala_request(m.saala_request_id))
    and (m.saala_contribution_id is null or public.can_view_saala_contribution(m.saala_contribution_id))
    and (m.saala_repayment_id is null or public.can_view_saala_repayment(m.saala_repayment_id))
  order by m.created_at desc, m.id desc
  limit v_limit;
end;
$$;

revoke all on function public.get_chat_messages(uuid, int, timestamptz, uuid) from public;
grant execute on function public.get_chat_messages(uuid, int, timestamptz, uuid) to authenticated;

-- 10. Realtime setup: ensure replica identity full and add to supabase_realtime publication
alter table public.message_reactions replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'message_reactions'
  ) then
    alter publication supabase_realtime add table public.message_reactions;
  end if;
end;
$$;

