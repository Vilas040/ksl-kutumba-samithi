-- Migration 027: Swipe to reply in 1:1 and group chat
-- Adds optional reply_to_message_id on public.messages, server validation,
-- rate limits, idempotency, and query support for quoted replies.

-- 1. Add reply_to_message_id column to public.messages
alter table public.messages
  add column if not exists reply_to_message_id uuid references public.messages(id) on delete set null;

create index if not exists idx_messages_reply_to_message_id
  on public.messages (reply_to_message_id)
  where reply_to_message_id is not null;

-- 2. Update prepare_and_rate_limit_message() trigger to validate replies
create or replace function public.prepare_and_rate_limit_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_min_count int;
  v_daily_media_count int;
  v_reply_conv_id uuid;
  v_reply_saala_req uuid;
  v_reply_saala_contrib uuid;
  v_reply_saala_repay uuid;
begin
  new.created_at := coalesce(new.created_at, now());
  new.deleted_at := null;
  new.media_expired := false;

  if new.kind in ('image', 'video') then
    new.media_expires_at := new.created_at + interval '30 days';
  else
    new.media_expires_at := null;
  end if;

  -- Validate reply_to_message_id if present
  if new.reply_to_message_id is not null then
    select
      m.conversation_id,
      m.saala_request_id,
      m.saala_contribution_id,
      m.saala_repayment_id
    into
      v_reply_conv_id,
      v_reply_saala_req,
      v_reply_saala_contrib,
      v_reply_saala_repay
    from public.messages m
    where m.id = new.reply_to_message_id;

    if not found then
      raise exception 'The message being replied to does not exist.';
    end if;

    if v_reply_conv_id <> new.conversation_id then
      raise exception 'Replies must belong to the same conversation.';
    end if;

    -- Visibility checks for Saala-linked messages
    if v_reply_saala_req is not null and not public.can_view_saala_request(v_reply_saala_req) then
      raise exception 'The message being replied to is not visible to you.';
    end if;
    if v_reply_saala_contrib is not null and not public.can_view_saala_contribution(v_reply_saala_contrib) then
      raise exception 'The message being replied to is not visible to you.';
    end if;
    if v_reply_saala_repay is not null and not public.can_view_saala_repayment(v_reply_saala_repay) then
      raise exception 'The message being replied to is not visible to you.';
    end if;
  end if;

  -- Server-created Saala cards & payment receipts bypass personal text rate limits
  if new.kind in ('saala_card', 'system') then
    return new;
  end if;

  -- Rate limit: max 30 messages per minute per sender
  select count(*)
  into v_min_count
  from public.messages m
  where m.sender_id = new.sender_id
    and m.created_at >= now() - interval '1 minute';

  if v_min_count >= 30 then
    raise exception 'Slow down a bit: you can send at most 30 messages per minute.';
  end if;

  -- Rate limit: max 40 media messages per IST day per sender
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

-- 3. Extend / Create send_chat_message RPC with reply parameter & idempotency
create or replace function public.send_chat_message(
  p_conversation_id uuid,
  p_kind text,
  p_body text default null,
  p_sticker_id uuid default null,
  p_media_path text default null,
  p_media_w int default null,
  p_media_h int default null,
  p_media_bytes int default null,
  p_reply_to_message_id uuid default null,
  p_client_message_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_role text;
  v_clean_body text;
  v_target_id uuid;
  v_inserted record;
  v_reply record;
  v_reply_sender_name text;
begin
  v_uid := auth.uid();
  v_role := public.get_my_role();

  if v_uid is null or v_role not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  if not public.is_conversation_member(p_conversation_id) then
    raise exception 'You are not a member of this conversation.';
  end if;

  if p_kind not in ('text', 'sticker', 'image', 'video') then
    raise exception 'Invalid message type: %', p_kind;
  end if;

  -- Idempotency check: if client_message_id already exists in this conversation, return it
  if p_client_message_id is not null then
    select m.*
    into v_inserted
    from public.messages m
    where m.id = p_client_message_id
      and m.conversation_id = p_conversation_id;

    if found then
      -- Format and return existing row
      select pr.display_name into v_reply_sender_name
      from public.messages rm
      left join public.profiles pr on pr.id = rm.sender_id
      where rm.id = v_inserted.reply_to_message_id;

      return jsonb_build_object(
        'id', v_inserted.id,
        'conversation_id', v_inserted.conversation_id,
        'sender_id', v_inserted.sender_id,
        'kind', v_inserted.kind,
        'body', v_inserted.body,
        'sticker_id', v_inserted.sticker_id,
        'media_path', v_inserted.media_path,
        'media_w', v_inserted.media_w,
        'media_h', v_inserted.media_h,
        'media_bytes', v_inserted.media_bytes,
        'media_expires_at', v_inserted.media_expires_at,
        'media_expired', v_inserted.media_expired,
        'created_at', v_inserted.created_at,
        'deleted_at', v_inserted.deleted_at,
        'reply_to_message_id', v_inserted.reply_to_message_id,
        'reply_sender_name', v_reply_sender_name
      );
    end if;
  end if;

  -- Validate reply_to_message_id if provided
  if p_reply_to_message_id is not null then
    select
      m.id,
      m.conversation_id,
      m.sender_id,
      m.kind,
      m.body,
      m.media_path,
      m.media_expired,
      m.deleted_at,
      coalesce(pr.display_name, 'KSL Member') as sender_name
    into v_reply
    from public.messages m
    left join public.profiles pr on pr.id = m.sender_id
    where m.id = p_reply_to_message_id;

    if not found then
      raise exception 'The message being replied to does not exist.';
    end if;

    if v_reply.conversation_id <> p_conversation_id then
      raise exception 'Replies must belong to the same conversation.';
    end if;

    v_reply_sender_name := v_reply.sender_name;
  end if;

  -- Validate body if text
  if p_kind = 'text' then
    v_clean_body := trim(coalesce(p_body, ''));
    if v_clean_body = '' then
      raise exception 'Message body cannot be empty.';
    end if;
    if char_length(p_body) > 2000 then
      raise exception 'Messages must be 2000 characters or less.';
    end if;
  end if;

  v_target_id := coalesce(p_client_message_id, gen_random_uuid());

  -- Insert the new message
  insert into public.messages (
    id,
    conversation_id,
    sender_id,
    kind,
    body,
    sticker_id,
    media_path,
    media_w,
    media_h,
    media_bytes,
    reply_to_message_id
  ) values (
    v_target_id,
    p_conversation_id,
    v_uid,
    p_kind,
    case when p_kind = 'text' then v_clean_body else null end,
    case when p_kind = 'sticker' then p_sticker_id else null end,
    case when p_kind in ('image', 'video') then p_media_path else null end,
    case when p_kind = 'image' then p_media_w else null end,
    case when p_kind = 'image' then p_media_h else null end,
    case when p_kind in ('image', 'video') then p_media_bytes else null end,
    p_reply_to_message_id
  )
  on conflict (id) do update
  set body = excluded.body,
      reply_to_message_id = excluded.reply_to_message_id,
      kind = excluded.kind
  returning * into v_inserted;

  return jsonb_build_object(
    'id', v_inserted.id,
    'conversation_id', v_inserted.conversation_id,
    'sender_id', v_inserted.sender_id,
    'kind', v_inserted.kind,
    'body', v_inserted.body,
    'sticker_id', v_inserted.sticker_id,
    'media_path', v_inserted.media_path,
    'media_w', v_inserted.media_w,
    'media_h', v_inserted.media_h,
    'media_bytes', v_inserted.media_bytes,
    'media_expires_at', v_inserted.media_expires_at,
    'media_expired', v_inserted.media_expired,
    'created_at', v_inserted.created_at,
    'deleted_at', v_inserted.deleted_at,
    'reply_to_message_id', v_inserted.reply_to_message_id,
    'reply_sender_name', v_reply_sender_name
  );
end;
$$;

-- Alias send_message matching prompt naming
create or replace function public.send_message(
  p_conversation_id uuid,
  p_kind text,
  p_body text default null,
  p_sticker_id uuid default null,
  p_media_path text default null,
  p_media_w int default null,
  p_media_h int default null,
  p_media_bytes int default null,
  p_reply_to_message_id uuid default null,
  p_client_message_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  return public.send_chat_message(
    p_conversation_id,
    p_kind,
    p_body,
    p_sticker_id,
    p_media_path,
    p_media_w,
    p_media_h,
    p_media_bytes,
    p_reply_to_message_id,
    p_client_message_id
  );
end;
$$;

revoke all on function public.send_chat_message from public;
grant execute on function public.send_chat_message to authenticated;

revoke all on function public.send_message from public;
grant execute on function public.send_message to authenticated;

-- 4. RPC get_chat_messages: returns messages with quoted original details in a single query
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
  reply_deleted boolean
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
    (orig.deleted_at is not null or (m.reply_to_message_id is not null and orig.id is null)) as reply_deleted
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

