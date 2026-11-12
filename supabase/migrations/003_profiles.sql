-- ============================================================================
-- Milestone 3: Profiles, Member Contacts & Avatars Storage
-- Paste this entire file into Supabase Dashboard -> SQL Editor -> New query
-- ============================================================================

-- 1. Ensure display_name, avatar_url, and bio (max 300 chars) on public.profiles
alter table public.profiles
  add column if not exists display_name text,
  add column if not exists avatar_url text,
  add column if not exists bio text;

alter table public.profiles
  drop constraint if exists profiles_bio_length_check;

alter table public.profiles
  add constraint profiles_bio_length_check
  check (bio is null or char_length(bio) <= 300);

-- 2. Create public.profile_contacts (members/admins only via RLS + RPC)
create table if not exists public.profile_contacts (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  phone_e164 text,
  upi_id text,
  show_phone boolean not null default false,
  show_upi boolean not null default false,
  updated_at timestamptz not null default now(),
  constraint profile_contacts_phone_e164_check
    check (phone_e164 is null or phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  constraint profile_contacts_upi_id_check
    check (upi_id is null or upi_id ~ '^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$')
);

create or replace function public.clean_profile_contacts()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.phone_e164 is not null and trim(new.phone_e164) = '' then
    new.phone_e164 := null;
  elsif new.phone_e164 is not null then
    new.phone_e164 := trim(new.phone_e164);
  end if;

  if new.upi_id is not null and trim(new.upi_id) = '' then
    new.upi_id := null;
  elsif new.upi_id is not null then
    new.upi_id := trim(new.upi_id);
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists before_profile_contacts_write on public.profile_contacts;
create trigger before_profile_contacts_write
  before insert or update on public.profile_contacts
  for each row
  execute function public.clean_profile_contacts();

-- 3. RLS on public.profile_contacts
-- Owner (if active member or admin) can read/insert/update/delete own row.
-- Nobody else can select the table directly. Visitors and blocked users get nothing.
alter table public.profile_contacts enable row level security;

drop policy if exists "Members can read own contacts" on public.profile_contacts;
create policy "Members can read own contacts"
  on public.profile_contacts
  for select
  to authenticated
  using (
    auth.uid() = user_id
    and public.get_my_role() in ('member', 'admin')
  );

drop policy if exists "Members can insert own contacts" on public.profile_contacts;
create policy "Members can insert own contacts"
  on public.profile_contacts
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and public.get_my_role() in ('member', 'admin')
  );

drop policy if exists "Members can update own contacts" on public.profile_contacts;
create policy "Members can update own contacts"
  on public.profile_contacts
  for update
  to authenticated
  using (
    auth.uid() = user_id
    and public.get_my_role() in ('member', 'admin')
  )
  with check (
    auth.uid() = user_id
    and public.get_my_role() in ('member', 'admin')
  );

drop policy if exists "Members can delete own contacts" on public.profile_contacts;
create policy "Members can delete own contacts"
  on public.profile_contacts
  for delete
  to authenticated
  using (
    auth.uid() = user_id
    and public.get_my_role() in ('member', 'admin')
  );

-- 4. SECURITY DEFINER function get_member_contact(target uuid)
-- Returns phone_e164 only if caller is an active member/admin AND show_phone is true,
-- and upi_id only if caller is an active member/admin AND show_upi is true.
-- Visitors and blocked users always get nulls.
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

-- 5. Profiles RLS: logged-in non-blocked users can read active profiles of others;
--    users can update only their own display_name, avatar_url, bio, last_seen_at
--    (protect_profile_columns from 002 blocks changes to role, is_blocked, id, email, created_at).
drop policy if exists "Active users can read active profiles" on public.profiles;
create policy "Active users can read active profiles"
  on public.profiles
  for select
  to authenticated
  using (
    public.get_my_role() is not null
    and is_blocked = false
  );

-- 6. Storage bucket "avatars" (public read, max 200 KB, images only, per-user folder)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'avatars',
  'avatars',
  true,
  204800,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
  set public = true,
      file_size_limit = 204800,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

drop policy if exists "Public can view avatars" on storage.objects;
create policy "Public can view avatars"
  on storage.objects
  for select
  to public
  using (bucket_id = 'avatars');

drop policy if exists "Users can upload own avatar" on storage.objects;
create policy "Users can upload own avatar"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.get_my_role() is not null
  );

drop policy if exists "Users can update own avatar" on storage.objects;
create policy "Users can update own avatar"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.get_my_role() is not null
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.get_my_role() is not null
  );

drop policy if exists "Users can delete own avatar" on storage.objects;
create policy "Users can delete own avatar"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.get_my_role() is not null
  );

-- ============================================================================
-- MANUAL CHECK:
-- After running this SQL in Supabase SQL Editor:
-- 1. Open Storage in Supabase Dashboard and confirm the "avatars" bucket exists
--    and is marked Public.
-- ============================================================================

