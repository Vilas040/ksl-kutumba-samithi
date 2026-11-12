-- ============================================================================
-- Milestone 9: Visitor Members Browsing (View-Only Name, Avatar & Bio)
-- Paste this entire file into Supabase Dashboard -> SQL Editor -> New query
-- ============================================================================

-- 1. Confirm non-blocked logged-in users (including visitors) can read active
--    public.profiles rows for comment author names & member profiles, while
--    directory/profile RPCs expose strictly (id, display_name, avatar_url, bio, role)
--    for active members/admins only (never email, phone, UPI, or blocked rows).
drop policy if exists "Active users can read active profiles" on public.profiles;
create policy "Active users can read active profiles"
  on public.profiles
  for select
  to authenticated
  using (
    public.get_my_role() is not null
    and is_blocked = false
  );

-- 2. Directory RPC: returns display_name, avatar_url, bio, role, id for all
--    non-blocked active members and admins. Callable by authenticated non-blocked
--    visitors, members, and admins. Blocked or logged-out callers receive 0 rows.
create or replace function public.get_members_directory()
returns table (
  id uuid,
  display_name text,
  avatar_url text,
  bio text,
  role text
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if coalesce(public.get_my_role(), '') not in ('visitor', 'member', 'admin') then
    return;
  end if;

  return query
  select
    p.id,
    p.display_name,
    p.avatar_url,
    p.bio,
    p.role
  from public.profiles p
  where p.is_blocked = false
    and p.role in ('member', 'admin')
  order by
    lower(coalesce(nullif(trim(p.display_name), ''), 'KSL Friend')) asc,
    p.id asc;
end;
$$;

revoke all on function public.get_members_directory() from public;
grant execute on function public.get_members_directory() to authenticated;

-- 3. Single member public profile RPC: returns display_name, avatar_url, bio,
--    role, id only for a single active non-blocked member/admin.
create or replace function public.get_member_profile(target uuid)
returns table (
  id uuid,
  display_name text,
  avatar_url text,
  bio text,
  role text
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if coalesce(public.get_my_role(), '') not in ('visitor', 'member', 'admin') then
    return;
  end if;

  return query
  select
    p.id,
    p.display_name,
    p.avatar_url,
    p.bio,
    p.role
  from public.profiles p
  where p.id = target
    and p.is_blocked = false
    and p.role in ('member', 'admin');
end;
$$;

revoke all on function public.get_member_profile(uuid) from public;
grant execute on function public.get_member_profile(uuid) to authenticated;

-- 4. Re-affirm get_member_contact(target uuid): strictly returns nulls for
--    visitors, blocked users, logged-out callers, and hidden toggles.
create or replace function public.get_member_contact(target uuid)
returns table (
  phone_e164 text,
  upi_id text
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if coalesce(public.get_my_role(), '') not in ('member', 'admin') then
    return query select null::text, null::text;
    return;
  end if;

  return query
  select
    case when pc.show_phone then pc.phone_e164 else null::text end,
    case when pc.show_upi then pc.upi_id else null::text end
  from public.profiles p
  left join public.profile_contacts pc on pc.user_id = p.id
  where p.id = target
    and p.is_blocked = false
    and p.role in ('member', 'admin');
end;
$$;

revoke all on function public.get_member_contact(uuid) from public;
grant execute on function public.get_member_contact(uuid) to authenticated;

-- 5. Confirm profile_contacts remains members/admins self-only (no visitor reads)
alter table public.profile_contacts enable row level security;
revoke all on public.profile_contacts from anon;

-- ============================================================================
-- VERIFICATION CHECKLIST (SQL Editor):
-- - Confirm get_members_directory() and get_member_profile(uuid) exist and only
--   return (id, display_name, avatar_url, bio, role) for non-blocked members/admins.
-- - Confirm get_member_contact(target) returns (null, null) when role = 'visitor'.
-- - Confirm zero views expose public.profile_contacts.
-- ============================================================================

