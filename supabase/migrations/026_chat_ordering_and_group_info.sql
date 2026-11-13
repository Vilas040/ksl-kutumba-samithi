-- Migration 026: Chat sorting by latest message, group info editing, and custom member nicknames

-- 1. Add avatar_url & description to conversations table
alter table public.conversations
  add column if not exists avatar_url text,
  add column if not exists description text;

-- 2. Member nicknames table: personal aliases set by a member for another member
create table if not exists public.member_nicknames (
  owner_id uuid not null references public.profiles(id) on delete cascade,
  target_id uuid not null references public.profiles(id) on delete cascade,
  nickname text not null check (char_length(trim(nickname)) between 1 and 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (owner_id, target_id)
);

alter table public.member_nicknames enable row level security;

drop policy if exists "Users manage their own nicknames" on public.member_nicknames;
create policy "Users manage their own nicknames"
  on public.member_nicknames
  for all
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

-- 3. RPC: set_member_nickname
create or replace function public.set_member_nickname(
  p_target_id uuid,
  p_nickname text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_clean text;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  if p_target_id is null or p_target_id = v_uid then
    return;
  end if;

  v_clean := trim(coalesce(p_nickname, ''));
  if v_clean = '' then
    delete from public.member_nicknames
    where owner_id = v_uid and target_id = p_target_id;
  else
    insert into public.member_nicknames (owner_id, target_id, nickname, updated_at)
    values (v_uid, p_target_id, substring(v_clean from 1 for 40), now())
    on conflict (owner_id, target_id) do update
      set nickname = excluded.nickname,
          updated_at = now();
  end if;
end;
$$;

revoke all on function public.set_member_nickname(uuid, text) from public;
grant execute on function public.set_member_nickname(uuid, text) to authenticated;

-- 4. RPC: get_my_nicknames
create or replace function public.get_my_nicknames()
returns table (
  target_id uuid,
  nickname text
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
    return;
  end if;

  return query
  select mn.target_id, mn.nickname
  from public.member_nicknames mn
  where mn.owner_id = v_uid;
end;
$$;

revoke all on function public.get_my_nicknames() from public;
grant execute on function public.get_my_nicknames() to authenticated;

-- 5. RPC: update_group_info
create or replace function public.update_group_info(
  p_conversation_id uuid,
  p_name text,
  p_description text default null,
  p_avatar_url text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_conv_type text;
  v_clean_name text;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  if not public.is_conversation_member(p_conversation_id) then
    raise exception 'You must be a member of this group to update its details.';
  end if;

  select c.type into v_conv_type
  from public.conversations c
  where c.id = p_conversation_id;

  if v_conv_type <> 'group' then
    raise exception 'Only group chats have editable details.';
  end if;

  v_clean_name := trim(coalesce(p_name, ''));
  if char_length(v_clean_name) < 1 or char_length(v_clean_name) > 80 then
    raise exception 'Group name must be between 1 and 80 characters.';
  end if;

  update public.conversations
  set name = v_clean_name,
      description = nullif(trim(coalesce(p_description, '')), ''),
      avatar_url = nullif(trim(coalesce(p_avatar_url, '')), '')
  where id = p_conversation_id;
end;
$$;

revoke all on function public.update_group_info(uuid, text, text, text) from public;
grant execute on function public.update_group_info(uuid, text, text, text) to authenticated;

-- 6. Update get_my_conversations(): strictly sort by latest message time
drop function if exists public.get_my_conversations();
create or replace function public.get_my_conversations()
returns table (
  id uuid,
  type text,
  name text,
  circle_id uuid,
  avatar_url text,
  description text,
  other_user_id uuid,
  other_display_name text,
  other_avatar_url text,
  unread_count bigint,
  last_message_id uuid,
  last_message_sender_id uuid,
  last_message_sender_name text,
  last_message_kind text,
  last_message_preview text,
  last_message_at timestamptz,
  last_message_deleted boolean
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
    return;
  end if;

  return query
  select
    c.id,
    c.type,
    c.name,
    c.circle_id,
    c.avatar_url,
    c.description,
    other_prof.id as other_user_id,
    other_prof.display_name as other_display_name,
    other_prof.avatar_url as other_avatar_url,
    coalesce(unread.cnt, 0)::bigint as unread_count,
    last_m.id as last_message_id,
    last_m.sender_id as last_message_sender_id,
    sender_prof.display_name as last_message_sender_name,
    last_m.kind as last_message_kind,
    case
      when last_m.id is null then null
      when last_m.deleted_at is not null then 'Message deleted'
      when last_m.kind = 'text' then last_m.body
      when last_m.kind = 'sticker' then 'Sticker'
      when last_m.kind = 'image' then 'Photo'
      when last_m.kind = 'video' then 'Video'
      when last_m.kind = 'saala_card' then 'Saala card'
      when last_m.kind = 'saala_receipt' then 'Saala receipt'
      when last_m.kind = 'saala_close' then 'Saala closed'
      when last_m.kind = 'saala_system' then 'Saala notice'
      when last_m.kind = 'post_share' then 'Shared a photo post'
      else 'Message'
    end as last_message_preview,
    last_m.created_at as last_message_at,
    (last_m.deleted_at is not null) as last_message_deleted
  from public.conversation_members cm
  join public.conversations c on c.id = cm.conversation_id
  left join lateral (
    select count(*) as cnt
    from public.messages m
    where m.conversation_id = c.id
      and m.created_at > cm.last_read_at
      and m.sender_id <> v_uid
      and m.deleted_at is null
      and (m.saala_request_id is null or public.can_view_saala_request(m.saala_request_id))
      and (m.saala_contribution_id is null or public.can_view_saala_contribution(m.saala_contribution_id))
      and (m.saala_repayment_id is null or public.can_view_saala_repayment(m.saala_repayment_id))
  ) unread on true
  left join lateral (
    select pr.id, pr.display_name, pr.avatar_url
    from public.conversation_members ocm
    join public.profiles pr on pr.id = ocm.user_id
    where ocm.conversation_id = c.id
      and ocm.user_id <> v_uid
      and c.type = 'direct'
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
    coalesce(last_m.created_at, c.created_at) desc;
end;
$$;

revoke all on function public.get_my_conversations() from public;
grant execute on function public.get_my_conversations() to authenticated;

