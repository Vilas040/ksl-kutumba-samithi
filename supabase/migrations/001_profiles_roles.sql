-- ============================================================================
-- Milestone 2: Profiles & Roles for KSL Kutumba Samithi
-- Paste this entire file into Supabase Dashboard -> SQL Editor -> New query
-- ============================================================================

-- 1. Profiles table
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  display_name text,
  avatar_url text,
  role text not null default 'visitor' check (role in ('visitor', 'member', 'admin')),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz
);

create index if not exists profiles_email_idx on public.profiles (lower(email));
create index if not exists profiles_role_idx on public.profiles (role);

-- 2. Role helper functions (named get_my_role to avoid Postgres built-in current_role)
create or replace function public.get_my_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.get_my_role() = 'admin', false);
$$;

-- 3. Auto-create profile row when a new auth user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, coalesce(lower(trim(new.email)), ''))
  on conflict (id) do update
    set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

-- 4. Database-enforced column & role protection on updates
create or replace function public.protect_profile_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Allow manual SQL Editor / service_role administration
  if current_user in ('postgres', 'supabase_admin')
     or coalesce(current_setting('request.jwt.claim.role', true), '') = 'service_role' then
    return new;
  end if;

  -- Only admins can change role; nobody can tamper with id, email, or created_at
  if not public.is_admin() then
    if new.role is distinct from old.role then
      raise exception 'Permission denied: only admins can change roles.';
    end if;

    if new.id is distinct from old.id
       or new.email is distinct from old.email
       or new.created_at is distinct from old.created_at then
      raise exception 'Permission denied: cannot modify protected profile fields.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists protect_profiles_before_update on public.profiles;
create trigger protect_profiles_before_update
  before update on public.profiles
  for each row
  execute function public.protect_profile_columns();

-- 5. Row-Level Security (RLS)
alter table public.profiles enable row level security;

drop policy if exists "Users can read own profile" on public.profiles;
create policy "Users can read own profile"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);

drop policy if exists "Admins can read all profiles" on public.profiles;
create policy "Admins can read all profiles"
  on public.profiles
  for select
  to authenticated
  using (public.is_admin());

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "Admins can update any profile" on public.profiles;
create policy "Admins can update any profile"
  on public.profiles
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ============================================================================
-- MANUAL STEP: Promote your own email to admin
-- 1. First log in once on the website with your email OTP so your profile exists.
-- 2. Replace the email below and run ONLY these 3 lines in the SQL Editor:
--
-- update public.profiles
-- set role = 'admin'
-- where lower(email) = lower('your-email@example.com');
-- ============================================================================

