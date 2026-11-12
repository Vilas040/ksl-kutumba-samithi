-- ============================================================================
-- Milestone 10: Friend Circles ("I'm a friend of...")
-- Paste this entire file into Supabase Dashboard -> SQL Editor -> New query
-- ============================================================================

-- 1. Circles & circle_members tables

create table if not exists public.circles (
  id uuid primary key default gen_random_uuid(),
  label text not null unique check (char_length(trim(label)) between 1 and 40),
  name text not null check (char_length(trim(name)) between 1 and 80),
  owner_email text check (
    owner_email is null
    or (owner_email = lower(trim(owner_email)) and owner_email <> '')
  ),
  owner_user_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.circle_members (
  circle_id uuid not null references public.circles(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  source text not null check (source in ('self', 'admin', 'owner')),
  created_at timestamptz not null default now(),
  primary key (circle_id, user_id)
);

create index if not exists circle_members_user_idx
  on public.circle_members (user_id, circle_id);

-- 2. Extend conversations to support one group chat per circle alongside "everyone"

alter table public.conversations
  add column if not exists circle_id uuid references public.circles(id) on delete cascade;

drop index if exists public.conversations_single_group_idx;

create unique index if not exists conversations_single_everyone_group_idx
  on public.conversations (type)
  where type = 'group' and circle_id is null;

create unique index if not exists conversations_circle_unique_idx
  on public.conversations (circle_id)
  where circle_id is not null;

alter table public.conversations
  drop constraint if exists conversations_circle_group_check;

alter table public.conversations
  add constraint conversations_circle_group_check
  check (circle_id is null or type = 'group');

-- Ensure the "everyone" auto-membership trigger NEVER touches circle chats
create or replace function public.sync_group_chat_membership()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_group_id uuid;
begin
  select c.id into v_group_id
  from public.conversations c
  where c.type = 'group'
    and c.circle_id is null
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

-- Sync conversation_members <-> circle_members automatically
create or replace function public.sync_circle_chat_membership()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_conv_id uuid;
begin
  if (tg_op = 'DELETE') then
    select c.id into v_conv_id
    from public.conversations c
    where c.circle_id = old.circle_id
    limit 1;

    if v_conv_id is not null then
      delete from public.conversation_members cm
      where cm.conversation_id = v_conv_id
        and cm.user_id = old.user_id;
    end if;
    return old;
  end if;

  if (tg_op = 'UPDATE') and (old.circle_id <> new.circle_id or old.user_id <> new.user_id) then
    select c.id into v_conv_id
    from public.conversations c
    where c.circle_id = old.circle_id
    limit 1;

    if v_conv_id is not null then
      delete from public.conversation_members cm
      where cm.conversation_id = v_conv_id
        and cm.user_id = old.user_id;
    end if;
  end if;

  select c.id into v_conv_id
  from public.conversations c
  where c.circle_id = new.circle_id
  limit 1;

  if v_conv_id is not null then
    insert into public.conversation_members (conversation_id, user_id)
    values (v_conv_id, new.user_id)
    on conflict (conversation_id, user_id) do nothing;
  end if;

  return new;
end;
$$;

drop trigger if exists sync_circle_members_to_chat on public.circle_members;
create trigger sync_circle_members_to_chat
  after insert or update of circle_id, user_id or delete on public.circle_members
  for each row
  execute function public.sync_circle_chat_membership();

-- 3. Seed the two circles + one group chat per circle

insert into public.circles (id, label, name, owner_email)
values
  (
    '20000000-0000-4000-8000-000000000001',
    'Vilas',
    'Vilas''s circle',
    coalesce(
      (
        select ae.email
        from public.allowed_emails ae
        where ae.role = 'admin' and ae.status = 'active'
        order by ae.created_at asc
        limit 1
      ),
      'vilasgv800@gmail.com'
    )
  ),
  (
    '20000000-0000-4000-8000-000000000002',
    'Krithik',
    'Krithik''s circle',
    null
  )
on conflict (id) do nothing;

insert into public.conversations (id, type, name, direct_key, circle_id)
values
  (
    '00000000-0000-4000-8000-000000000002',
    'group',
    'Vilas''s circle',
    null,
    '20000000-0000-4000-8000-000000000001'
  ),
  (
    '00000000-0000-4000-8000-000000000003',
    'group',
    'Krithik''s circle',
    null,
    '20000000-0000-4000-8000-000000000002'
  )
on conflict do nothing;

-- 4. Owner reconciliation: owners are ALWAYS resolved & in BOTH circles ('owner')

create or replace function public.reconcile_circle_owners()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Match each circle's owner_email to an active non-blocked member/admin profile
  update public.circles c
  set owner_user_id = matched.profile_id
  from (
    select
      ci.id as circle_id,
      pr.id as profile_id
    from public.circles ci
    left join public.profiles pr
      on ci.owner_email is not null
     and lower(trim(pr.email)) = lower(trim(ci.owner_email))
     and pr.is_blocked = false
     and pr.role in ('member', 'admin')
  ) matched
  where c.id = matched.circle_id
    and c.owner_user_id is distinct from matched.profile_id;

  -- Every resolved owner must belong to BOTH circles with source 'owner'
  insert into public.circle_members (circle_id, user_id, source)
  select
    all_c.id,
    owner_rows.owner_user_id,
    'owner'
  from (
    select distinct ci.owner_user_id
    from public.circles ci
    where ci.owner_user_id is not null
  ) owner_rows
  cross join public.circles all_c
  on conflict (circle_id, user_id) do update
    set source = 'owner'
    where public.circle_members.source <> 'owner';
end;
$$;

revoke all on function public.reconcile_circle_owners() from public;

-- Re-check owners automatically whenever a profile is created or email/role/blocked changes
create or replace function public.handle_profile_circle_owner_sync()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.reconcile_circle_owners();
  return new;
end;
$$;

drop trigger if exists sync_profile_circle_owners on public.profiles;
create trigger sync_profile_circle_owners
  after insert or update of email, role, is_blocked on public.profiles
  for each row
  execute function public.handle_profile_circle_owner_sync();

-- Run reconciliation right now for existing profiles & backfill chat membership
select public.reconcile_circle_owners();

insert into public.conversation_members (conversation_id, user_id)
select
  conv.id,
  cm.user_id
from public.circle_members cm
join public.conversations conv on conv.circle_id = cm.circle_id
on conflict (conversation_id, user_id) do nothing;

-- 5. Row-Level Security (RLS) on circles & circle_members

alter table public.circles enable row level security;
alter table public.circle_members enable row level security;

drop policy if exists "Active members can read circles" on public.circles;
create policy "Active members can read circles"
  on public.circles
  for select
  to authenticated
  using (public.get_my_role() in ('member', 'admin'));

drop policy if exists "Users can read own circle memberships" on public.circle_members;
create policy "Users can read own circle memberships"
  on public.circle_members
  for select
  to authenticated
  using (
    auth.uid() = user_id
    and public.get_my_role() in ('member', 'admin')
  );

drop policy if exists "Unlocked admin can read all circle memberships" on public.circle_members;
create policy "Unlocked admin can read all circle memberships"
  on public.circle_members
  for select
  to authenticated
  using (public.is_admin_unlocked());

-- 6. Update get_my_conversations() to include circle_id & clean ordering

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
    (c.type = 'group' and c.circle_id is null) desc,
    (c.type = 'group') desc,
    coalesce(last_m.created_at, c.created_at) desc;
end;
$$;

revoke all on function public.get_my_conversations() from public;
grant execute on function public.get_my_conversations() to authenticated;

-- 7. Circle RPCs (SECURITY DEFINER, safe search_path = public)

-- Circle options for the "I'm a friend of..." screen (active members/admins only)
create or replace function public.get_circle_options()
returns table (
  id uuid,
  label text,
  name text,
  owner_display_name text,
  owner_avatar_url text
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or coalesce(public.get_my_role(), '') not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  return query
  select
    c.id,
    c.label,
    c.name,
    pr.display_name as owner_display_name,
    pr.avatar_url as owner_avatar_url
  from public.circles c
  left join public.profiles pr
    on pr.id = c.owner_user_id
   and pr.is_blocked = false
  order by c.created_at asc, c.id asc;
end;
$$;

revoke all on function public.get_circle_options() from public;
grant execute on function public.get_circle_options() to authenticated;

-- Caller's joined circles (active members/admins only; visitors/blocked get 0 rows)
create or replace function public.get_my_circles()
returns table (
  circle_id uuid,
  label text,
  name text,
  source text,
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
  if v_uid is null or coalesce(public.get_my_role(), '') not in ('member', 'admin') then
    return;
  end if;

  return query
  select
    c.id as circle_id,
    c.label,
    c.name,
    cm.source,
    cm.created_at
  from public.circle_members cm
  join public.circles c on c.id = cm.circle_id
  where cm.user_id = v_uid
  order by c.created_at asc, c.id asc;
end;
$$;

revoke all on function public.get_my_circles() from public;
grant execute on function public.get_my_circles() to authenticated;

-- One-time self-selection for an active member who has not joined any circle yet
create or replace function public.choose_circle(circle_id uuid)
returns table (
  chosen_circle_id uuid,
  label text,
  name text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_target_circle_id uuid;
  v_circle record;
begin
  v_uid := auth.uid();
  v_target_circle_id := circle_id;

  if v_uid is null or coalesce(public.get_my_role(), '') <> 'member' then
    raise exception 'Only active members can choose a circle.';
  end if;

  if v_target_circle_id is null then
    raise exception 'Please choose a circle.';
  end if;

  select c.id, c.label, c.name
  into v_circle
  from public.circles c
  where c.id = v_target_circle_id;

  if not found then
    raise exception 'Circle not found.';
  end if;

  -- Lock caller's profile row to make the one-time check atomic
  perform 1
  from public.profiles p
  where p.id = v_uid
  for update;

  if exists (
    select 1
    from public.circle_members cm
    where cm.user_id = v_uid
  ) then
    raise exception 'You already belong to a circle. Ask an admin to change it.';
  end if;

  insert into public.circle_members (circle_id, user_id, source)
  values (v_target_circle_id, v_uid, 'self');

  return query
  select v_circle.id, v_circle.label, v_circle.name;
end;
$$;

revoke all on function public.choose_circle(uuid) from public;
grant execute on function public.choose_circle(uuid) to authenticated;

-- 8. Admin Circles RPCs (ALL require is_admin_unlocked())

create or replace function public.admin_list_circles()
returns table (
  id uuid,
  label text,
  name text,
  owner_email text,
  owner_user_id uuid,
  owner_display_name text
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin_unlocked() then
    raise exception 'Admin code unlock required.';
  end if;

  perform public.reconcile_circle_owners();

  return query
  select
    c.id,
    c.label,
    c.name,
    c.owner_email,
    c.owner_user_id,
    pr.display_name as owner_display_name
  from public.circles c
  left join public.profiles pr on pr.id = c.owner_user_id
  order by c.created_at asc, c.id asc;
end;
$$;

revoke all on function public.admin_list_circles() from public;
grant execute on function public.admin_list_circles() to authenticated;

create or replace function public.admin_list_circle_members()
returns table (
  user_id uuid,
  display_name text,
  email text,
  avatar_url text,
  role text,
  is_blocked boolean,
  is_owner boolean,
  circle_ids uuid[],
  sources jsonb
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin_unlocked() then
    raise exception 'Admin code unlock required.';
  end if;

  perform public.reconcile_circle_owners();

  return query
  select
    p.id as user_id,
    p.display_name,
    p.email,
    p.avatar_url,
    p.role,
    p.is_blocked,
    exists (
      select 1
      from public.circles oc
      where oc.owner_user_id = p.id
    ) as is_owner,
    coalesce(
      array(
        select cm.circle_id
        from public.circle_members cm
        where cm.user_id = p.id
        order by cm.created_at asc
      ),
      '{}'::uuid[]
    ) as circle_ids,
    coalesce(
      (
        select jsonb_object_agg(cm.circle_id::text, cm.source)
        from public.circle_members cm
        where cm.user_id = p.id
      ),
      '{}'::jsonb
    ) as sources
  from public.profiles p
  where p.role in ('member', 'admin')
    and p.is_blocked = false
  order by
    exists (select 1 from public.circles oc where oc.owner_user_id = p.id) desc,
    (p.role = 'admin') desc,
    lower(coalesce(nullif(trim(p.display_name), ''), p.email, 'KSL Friend')) asc,
    p.id asc;
end;
$$;

revoke all on function public.admin_list_circle_members() from public;
grant execute on function public.admin_list_circle_members() to authenticated;

create or replace function public.admin_set_member_circles(user_id uuid, circle_ids uuid[])
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_target_user_id uuid;
  v_clean_ids uuid[];
  v_target_profile record;
  v_all_circle_count int;
  v_owned_missing boolean;
begin
  if not public.is_admin_unlocked() then
    raise exception 'Admin code unlock required.';
  end if;

  v_target_user_id := user_id;
  if v_target_user_id is null then
    raise exception 'Choose a member first.';
  end if;

  perform public.reconcile_circle_owners();

  select p.id, p.role, p.is_blocked
  into v_target_profile
  from public.profiles p
  where p.id = v_target_user_id;

  if not found or v_target_profile.is_blocked or v_target_profile.role not in ('member', 'admin') then
    raise exception 'Only active members or admins can belong to circles.';
  end if;

  v_clean_ids := coalesce(
    array(
      select distinct u.cid
      from unnest(coalesce(circle_ids, '{}'::uuid[])) as u(cid)
      where u.cid is not null
    ),
    '{}'::uuid[]
  );

  if exists (
    select 1
    from unnest(v_clean_ids) as u(cid)
    where not exists (select 1 from public.circles c where c.id = u.cid)
  ) then
    raise exception 'One or more selected circles do not exist.';
  end if;

  -- Admin/owner can never be removed from their own circle, and owners stay in BOTH circles
  if exists (
    select 1
    from public.circles oc
    where oc.owner_user_id = v_target_user_id
  ) then
    select count(*) into v_all_circle_count from public.circles;
    if coalesce(array_length(v_clean_ids, 1), 0) < v_all_circle_count then
      raise exception 'Circle owners stay in both circles and cannot be removed from their own circle.';
    end if;
  end if;

  -- Also explicitly guard against removing an admin from an owned/matched circle
  select exists (
    select 1
    from public.circles oc
    join public.profiles ap on ap.id = v_target_user_id
    where (oc.owner_user_id = v_target_user_id or lower(trim(oc.owner_email)) = lower(trim(ap.email)))
      and not (oc.id = any(v_clean_ids))
  )
  into v_owned_missing;

  if v_owned_missing then
    raise exception 'An owner/admin cannot be removed from their own circle.';
  end if;

  delete from public.circle_members cm
  where cm.user_id = v_target_user_id
    and not (cm.circle_id = any(v_clean_ids));

  insert into public.circle_members (circle_id, user_id, source)
  select cid, v_target_user_id, 'admin'
  from unnest(v_clean_ids) as cid
  on conflict (circle_id, user_id) do nothing;
end;
$$;

revoke all on function public.admin_set_member_circles(uuid, uuid[]) from public;
grant execute on function public.admin_set_member_circles(uuid, uuid[]) to authenticated;

create or replace function public.admin_set_circle_owner(circle_id uuid, email text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_circle_id uuid;
  v_clean_email text;
  v_allowed record;
  v_circle record;
  v_caller_email text;
begin
  if not public.is_admin_unlocked() then
    raise exception 'Admin code unlock required.';
  end if;

  v_circle_id := circle_id;
  v_clean_email := nullif(lower(trim(coalesce(email, ''))), '');

  select c.* into v_circle
  from public.circles c
  where c.id = v_circle_id;

  if not found then
    raise exception 'Circle not found.';
  end if;

  select lower(trim(p.email)) into v_caller_email
  from public.profiles p
  where p.id = auth.uid();

  if v_circle.owner_user_id = auth.uid()
     and (v_clean_email is null or v_clean_email <> v_caller_email) then
    raise exception 'You cannot remove yourself as owner of your own circle.';
  end if;

  if v_clean_email is not null then
    select ae.email, ae.role, ae.status
    into v_allowed
    from public.allowed_emails ae
    where ae.email = v_clean_email;

    if not found then
      raise exception 'That email must be on the Allowed Emails list first.';
    end if;

    if v_allowed.status <> 'active' then
      raise exception 'That email is currently blocked on the Allowed Emails list.';
    end if;

    if v_allowed.role not in ('member', 'admin') then
      raise exception 'A circle owner must be a Member or Admin on Allowed Emails.';
    end if;
  end if;

  update public.circles c
  set owner_email = v_clean_email
  where c.id = v_circle_id;

  perform public.reconcile_circle_owners();
end;
$$;

revoke all on function public.admin_set_circle_owner(uuid, text) from public;
grant execute on function public.admin_set_circle_owner(uuid, text) to authenticated;

-- ============================================================================
-- VERIFICATION CHECKLIST (SQL Editor):
-- - Confirm circles has Vilas (admin owner_email) and Krithik (null owner_email).
-- - Confirm conversations has "KSL Kutumba Samithi" (circle_id NULL) plus
--   "Vilas's circle" and "Krithik's circle".
-- - Confirm circle owner(s) appear in BOTH circles in circle_members with
--   source = 'owner' and are enrolled in both circle chats.
-- - Confirm sync_group_chat_membership only enrolls members into circle_id IS NULL.
-- ============================================================================

