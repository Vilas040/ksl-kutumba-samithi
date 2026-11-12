-- ============================================================================
-- Milestone 2b: Allowed Emails Allowlist, App Settings & Before-User-Created Hook
-- Paste this entire file into Supabase Dashboard -> SQL Editor -> New query
-- ============================================================================

-- 1. Allowed emails table
create table if not exists public.allowed_emails (
  email text primary key check (email = lower(trim(email)) and email <> ''),
  role text not null default 'member' check (role in ('member', 'visitor', 'admin')),
  status text not null default 'active' check (status in ('active', 'blocked')),
  added_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists allowed_emails_status_idx on public.allowed_emails (status);

-- Seed initial admin email
insert into public.allowed_emails (email, role, status)
values ('vilasgv800@gmail.com', 'admin', 'active')
on conflict (email) do update
  set role = 'admin',
      status = 'active';

-- 2. App settings key/value table
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null default 'false'::jsonb,
  updated_at timestamptz not null default now()
);

insert into public.app_settings (key, value)
values ('open_visitor_login', 'false'::jsonb)
on conflict (key) do nothing;

-- 3. Add is_blocked to profiles
alter table public.profiles
  add column if not exists is_blocked boolean not null default false;

create index if not exists profiles_is_blocked_idx on public.profiles (is_blocked);

-- 4. Update helper functions so blocked users have no access
create or replace function public.get_my_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role
  from public.profiles
  where id = auth.uid()
    and is_blocked = false;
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

-- Safe boolean check used by frontend to detect a blocked profile after login
create or replace function public.is_me_blocked()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select is_blocked from public.profiles where id = auth.uid()),
    false
  );
$$;

revoke all on function public.is_me_blocked() from public;
grant execute on function public.is_me_blocked() to authenticated;

-- 5. Update new-user trigger to assign role from allowed_emails (or visitor when open)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
  v_allowed record;
begin
  v_email := coalesce(lower(trim(new.email)), '');

  select email, role, status
  into v_allowed
  from public.allowed_emails
  where email = v_email;

  if found then
    insert into public.profiles (id, email, role, is_blocked)
    values (
      new.id,
      v_email,
      v_allowed.role,
      (v_allowed.status = 'blocked')
    )
    on conflict (id) do update
      set email = excluded.email,
          role = excluded.role,
          is_blocked = excluded.is_blocked;
  else
    insert into public.profiles (id, email, role, is_blocked)
    values (new.id, v_email, 'visitor', false)
    on conflict (id) do update
      set email = excluded.email;
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

-- 6. Database-enforced protection on profiles (never let users change role or is_blocked,
--    and prevent admins from demoting or blocking their own account)
create or replace function public.protect_profile_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Allow SQL Editor / service_role administration
  if current_user in ('postgres', 'supabase_admin')
     or coalesce(current_setting('request.jwt.claim.role', true), '') = 'service_role' then
    return new;
  end if;

  -- Non-admins cannot change role, is_blocked, id, email, or created_at
  if not public.is_admin() then
    if new.role is distinct from old.role then
      raise exception 'Permission denied: only admins can change roles.';
    end if;

    if new.is_blocked is distinct from old.is_blocked then
      raise exception 'Permission denied: only admins can change block status.';
    end if;

    if new.id is distinct from old.id
       or new.email is distinct from old.email
       or new.created_at is distinct from old.created_at then
      raise exception 'Permission denied: cannot modify protected profile fields.';
    end if;
  else
    -- Admin cannot demote or block themselves via API
    if auth.uid() = old.id then
      if new.role is distinct from 'admin' then
        raise exception 'Admins cannot demote their own account.';
      end if;
      if new.is_blocked = true then
        raise exception 'Admins cannot block their own account.';
      end if;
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

-- 7. Sync triggers between allowed_emails and profiles
create or replace function public.normalize_allowed_email()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.email := lower(trim(new.email));

  if tg_op = 'INSERT' and new.added_by is null then
    new.added_by := auth.uid();
  end if;

  -- Prevent admins from blocking or demoting their own email entry
  if auth.uid() is not null
     and current_user not in ('postgres', 'supabase_admin')
     and coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    if exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and lower(trim(p.email)) = new.email
    ) then
      if new.role <> 'admin' then
        raise exception 'Admins cannot demote their own account.';
      end if;
      if new.status = 'blocked' then
        raise exception 'Admins cannot block their own account.';
      end if;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists before_allowed_emails_write on public.allowed_emails;
create trigger before_allowed_emails_write
  before insert or update on public.allowed_emails
  for each row
  execute function public.normalize_allowed_email();

create or replace function public.sync_allowed_email_to_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profiles
  set
    role = new.role,
    is_blocked = (new.status = 'blocked')
  where lower(trim(email)) = new.email;

  return new;
end;
$$;

drop trigger if exists after_allowed_emails_sync_profile on public.allowed_emails;
create trigger after_allowed_emails_sync_profile
  after insert or update on public.allowed_emails
  for each row
  execute function public.sync_allowed_email_to_profile();

create or replace function public.prevent_remove_logged_in_allowed_email()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if current_user not in ('postgres', 'supabase_admin')
     and coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    if exists (
      select 1 from public.profiles p
      where lower(trim(p.email)) = old.email
    ) then
      raise exception 'This person has already logged in. Block them instead of removing.';
    end if;
  end if;

  return old;
end;
$$;

drop trigger if exists before_allowed_emails_delete on public.allowed_emails;
create trigger before_allowed_emails_delete
  before delete on public.allowed_emails
  for each row
  execute function public.prevent_remove_logged_in_allowed_email();

-- 8. Row-Level Security (RLS) across profiles, allowed_emails, app_settings
alter table public.profiles enable row level security;
alter table public.allowed_emails enable row level security;
alter table public.app_settings enable row level security;

-- Profiles RLS: blocked users get no access
drop policy if exists "Users can read own profile" on public.profiles;
create policy "Users can read own profile"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id and is_blocked = false);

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
  using (auth.uid() = id and is_blocked = false)
  with check (auth.uid() = id and is_blocked = false);

drop policy if exists "Admins can update any profile" on public.profiles;
create policy "Admins can update any profile"
  on public.profiles
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Allowed emails RLS: admins only
drop policy if exists "Admins can manage allowed_emails" on public.allowed_emails;
create policy "Admins can manage allowed_emails"
  on public.allowed_emails
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- App settings RLS: admins only
drop policy if exists "Admins can manage app_settings" on public.app_settings;
create policy "Admins can manage app_settings"
  on public.app_settings
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 9. Before User Created Auth Hook
create or replace function public.hook_check_allowed_email(event jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_email text;
  v_status text;
  v_open_visitor boolean;
begin
  v_email := lower(trim(coalesce(event->'user'->>'email', '')));

  if v_email = '' then
    return jsonb_build_object(
      'error', jsonb_build_object(
        'http_code', 403,
        'message', 'Email address is required.'
      )
    );
  end if;

  select status
  into v_status
  from public.allowed_emails
  where email = v_email;

  if v_status = 'active' then
    return '{}'::jsonb;
  end if;

  if v_status = 'blocked' then
    return jsonb_build_object(
      'error', jsonb_build_object(
        'http_code', 403,
        'message', 'Access for this email has been blocked.'
      )
    );
  end if;

  select coalesce(
    (select value = 'true'::jsonb
     from public.app_settings
     where key = 'open_visitor_login'),
    false
  )
  into v_open_visitor;

  if v_open_visitor then
    return '{}'::jsonb;
  end if;

  return jsonb_build_object(
    'error', jsonb_build_object(
      'http_code', 403,
      'message', 'Only invited KSL Kutumba Samithi emails can sign up.'
    )
  );
end;
$$;

grant usage on schema public to supabase_auth_admin;
grant select on table public.allowed_emails to supabase_auth_admin;
grant select on table public.app_settings to supabase_auth_admin;

revoke all on function public.hook_check_allowed_email(jsonb) from public;
revoke execute on function public.hook_check_allowed_email(jsonb) from anon, authenticated, public;
grant execute on function public.hook_check_allowed_email(jsonb) to supabase_auth_admin;

-- 10. One-time sync for existing profiles:
--     - Profiles whose email is in allowed_emails get its role and status synced.
--     - Existing profiles NOT on allowed_emails (earlier test accounts) are marked is_blocked = true.
update public.profiles p
set
  role = coalesce(sync_data.allowed_role, p.role),
  is_blocked = case
    when sync_data.allowed_email is null then true
    else (sync_data.allowed_status = 'blocked')
  end
from (
  select
    p2.id,
    ae.email as allowed_email,
    ae.role as allowed_role,
    ae.status as allowed_status
  from public.profiles p2
  left join public.allowed_emails ae
    on lower(trim(p2.email)) = ae.email
) sync_data
where p.id = sync_data.id;

-- ============================================================================
-- MANUAL DASHBOARD STEP (Required for Before User Created Hook):
-- 1. Open your Supabase Dashboard -> Authentication -> Hooks (Beta / Auth Hooks).
-- 2. Click "Add hook" (or choose "Before User Created").
-- 3. Select Hook type: "Postgres Function".
-- 4. Schema: "public" | Function: "hook_check_allowed_email".
-- 5. Click "Create hook" / "Save".
-- ============================================================================
