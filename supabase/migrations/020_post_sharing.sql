-- ============================================================================
-- Migration 020: Post Sharing via Chat and Public Route
-- Paste this entire file into Supabase Dashboard -> SQL Editor -> New query
-- ============================================================================

-- 1. Add nullable post_id column to public.messages
alter table public.messages
  add column if not exists post_id uuid references public.posts(id) on delete set null;

create index if not exists idx_messages_post_id
  on public.messages (post_id)
  where post_id is not null;

-- 2. Extend messages_kind_check to include 'post_share'
alter table public.messages
  drop constraint if exists messages_kind_check;

alter table public.messages
  add constraint messages_kind_check
  check (kind in ('text', 'sticker', 'image', 'video', 'saala_card', 'system', 'post_share'));

-- 3. Extend messages_kind_payload_check for post_share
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
          and post_id is null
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
          and post_id is null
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
          and post_id is null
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
          and post_id is null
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
          and post_id is null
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
          and post_id is null
        )
        or
        (
          kind = 'post_share'
          and (post_id is not null or deleted_at is not null)
          and (body is null or char_length(body) <= 140)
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
      )
    )
  );

-- 4. Update get_my_conversations preview for post_share
create or replace function public.get_my_conversations()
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
      when last_m.kind = 'post_share' then 'Shared a photo'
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

-- 5. RPC: share_post_to_chats
create or replace function public.share_post_to_chats(
  p_post_id uuid,
  p_targets jsonb,
  p_note text default null
)
returns table (
  target_id text,
  target_type text,
  success boolean,
  error text,
  conversation_id uuid
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_role text;
  v_is_blocked boolean;
  v_post_author_blocked boolean;
  v_note text;
  v_target_count int;
  v_recent_shares int;
  v_target jsonb;
  v_t_id text;
  v_t_type text;
  v_target_uuid uuid;
  v_dm_conv_id uuid;
  v_msg_id uuid;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  select pr.role, pr.is_blocked
  into v_role, v_is_blocked
  from public.profiles pr
  where pr.id = v_uid;

  if v_role not in ('member', 'admin') or v_is_blocked = true then
    raise exception 'Only active members and admins can share posts.';
  end if;

  -- Verify post exists and author is not blocked
  select pr.is_blocked
  into v_post_author_blocked
  from public.posts p
  join public.profiles pr on pr.id = p.author_id
  where p.id = p_post_id;

  if v_post_author_blocked is null or v_post_author_blocked = true then
    raise exception 'Post not found or not accessible.';
  end if;

  -- Trim note and validate max length 140
  v_note := nullif(trim(p_note), '');
  if v_note is not null and char_length(v_note) > 140 then
    raise exception 'Note must be at most 140 characters.';
  end if;

  -- Target count validation (1 to 10 targets)
  if p_targets is null or jsonb_typeof(p_targets) <> 'array' then
    raise exception 'Targets must be a valid array.';
  end if;

  v_target_count := jsonb_array_length(p_targets);
  if v_target_count <= 0 or v_target_count > 10 then
    raise exception 'You can select at most 10 chats at a time.';
  end if;

  -- Rate limit: at most 30 shares per hour
  select count(*)
  into v_recent_shares
  from public.messages
  where sender_id = v_uid
    and kind = 'post_share'
    and created_at >= now() - interval '1 hour';

  if v_recent_shares >= 30 then
    raise exception 'Rate limit reached: at most 30 shares per hour.';
  end if;

  -- Process each target
  for v_target in select * from jsonb_array_elements(p_targets)
  loop
    v_t_id := v_target->>'id';
    v_t_type := v_target->>'type';

    begin
      v_target_uuid := v_t_id::uuid;
    exception when others then
      target_id := v_t_id;
      target_type := v_t_type;
      success := false;
      error := 'Invalid ID format';
      conversation_id := null;
      return next;
      continue;
    end;

    if v_t_type = 'group' then
      -- Group target: caller must belong to the group conversation
      if exists (
        select 1
        from public.conversation_members cm
        join public.conversations c on c.id = cm.conversation_id
        where cm.conversation_id = v_target_uuid
          and cm.user_id = v_uid
          and c.type = 'group'
      ) then
        insert into public.messages (conversation_id, sender_id, kind, post_id, body)
        values (v_target_uuid, v_uid, 'post_share', p_post_id, v_note)
        returning id into v_msg_id;

        target_id := v_t_id;
        target_type := 'group';
        success := true;
        error := null;
        conversation_id := v_target_uuid;
        return next;
      else
        target_id := v_t_id;
        target_type := 'group';
        success := false;
        error := 'You are not a member of this group';
        conversation_id := null;
        return next;
      end if;

    elsif v_t_type = 'member' then
      -- Member target: must be an active, non-blocked member or admin, not me
      if exists (
        select 1
        from public.profiles
        where id = v_target_uuid
          and role in ('member', 'admin')
          and is_blocked = false
          and id <> v_uid
      ) then
        v_dm_conv_id := public._get_or_create_direct_internal(v_uid, v_target_uuid);

        insert into public.messages (conversation_id, sender_id, kind, post_id, body)
        values (v_dm_conv_id, v_uid, 'post_share', p_post_id, v_note)
        returning id into v_msg_id;

        target_id := v_t_id;
        target_type := 'member';
        success := true;
        error := null;
        conversation_id := v_dm_conv_id;
        return next;
      else
        target_id := v_t_id;
        target_type := 'member';
        success := false;
        error := 'Member is not available';
        conversation_id := null;
        return next;
      end if;

    else
      target_id := v_t_id;
      target_type := v_t_type;
      success := false;
      error := 'Unknown target type';
      conversation_id := null;
      return next;
    end if;
  end loop;
end;
$$;

revoke all on function public.share_post_to_chats(uuid, jsonb, text) from public;
grant execute on function public.share_post_to_chats(uuid, jsonb, text) to authenticated;

-- 6. RPC: get_shared_posts_cards
create or replace function public.get_shared_posts_cards(p_post_ids uuid[])
returns table (
  id uuid,
  author_id uuid,
  author_name text,
  author_avatar_url text,
  caption text,
  created_at timestamptz,
  storage_path text,
  width int,
  height int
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
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  if public.get_my_role() is null then
    raise exception 'Authentication required.';
  end if;

  return query
  select
    p.id,
    p.author_id,
    coalesce(nullif(trim(pr.display_name), ''), 'KSL Friend') as author_name,
    pr.avatar_url as author_avatar_url,
    p.caption,
    p.created_at,
    pi.storage_path,
    coalesce(p.image_width, pi.width) as width,
    coalesce(p.image_height, pi.height) as height
  from public.posts p
  join public.profiles pr on pr.id = p.author_id
  left join lateral (
    select pi_inner.storage_path, pi_inner.width, pi_inner.height
    from public.post_images pi_inner
    where pi_inner.post_id = p.id
    order by pi_inner.position asc
    limit 1
  ) pi on true
  where p.id = any(p_post_ids)
    and pr.is_blocked = false;
end;
$$;

revoke all on function public.get_shared_posts_cards(uuid[]) from public;
grant execute on function public.get_shared_posts_cards(uuid[]) to authenticated;

