-- ============================================================================
-- Milestone 4: Admin Extras — Admin Code Unlock & Visitor Log
-- Paste this entire file into Supabase Dashboard -> SQL Editor -> New query
-- ============================================================================

-- Ensure pgcrypto is available (free, included in Supabase)
create extension if not exists pgcrypto;

-- ============================================================================
-- 1. ADMIN CODE UNLOCK TABLES & FUNCTIONS
--    (Created first because visitor_log / allowed_emails RLS policies
--     reference public.is_admin_unlocked())
-- ============================================================================

-- Stores the hashed admin code. Only one row ever exists (singleton).
-- RLS is ON with NO policies — only SECURITY DEFINER functions touch it.
create table if not exists public.admin_secrets (
  id int primary key default 1 check (id = 1),
  code_hash text not null,
  failed_attempts int not null default 0,
  locked_until timestamptz
);

alter table public.admin_secrets enable row level security;
-- Intentionally NO policies: RLS blocks all direct access.

-- Tracks unlocked admin sessions (8-hour expiry).
-- RLS is ON with NO policies — only SECURITY DEFINER functions touch it.
create table if not exists public.admin_unlocks (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index if not exists admin_unlocks_user_expires_idx
  on public.admin_unlocks (user_id, expires_at desc);

alter table public.admin_unlocks enable row level security;
-- Intentionally NO policies: RLS blocks all direct access.

-- --------------------------------------------------------------------------
-- is_admin_code_set(): returns true if an admin code has been configured
-- --------------------------------------------------------------------------
create or replace function public.is_admin_code_set()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admin_secrets where id = 1);
$$;

revoke all on function public.is_admin_code_set() from public;
grant execute on function public.is_admin_code_set() to authenticated;

-- --------------------------------------------------------------------------
-- is_admin_unlocked(): true ONLY if caller is an active admin AND has an
-- unexpired row in admin_unlocks.
-- --------------------------------------------------------------------------
create or replace function public.is_admin_unlocked()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    public.is_admin()
    and exists (
      select 1
      from public.admin_unlocks
      where user_id = auth.uid()
        and expires_at > now()
    ),
    false
  );
$$;

revoke all on function public.is_admin_unlocked() from public;
grant execute on function public.is_admin_unlocked() to authenticated;

-- --------------------------------------------------------------------------
-- set_admin_code(new_code, old_code):
--   - Admin only.
--   - First time (no row in admin_secrets): old_code is not required; also
--     creates an initial 8-hour unlock session so setup flows straight in.
--   - Changing an existing code: requires matching old_code (and unlocked/valid).
--   - Minimum 8 characters, bcrypt-hashed via pgcrypto crypt + gen_salt('bf').
-- --------------------------------------------------------------------------
create or replace function public.set_admin_code(new_code text, old_code text default null)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_existing record;
begin
  if not public.is_admin() then
    raise exception 'Permission denied: only admins can set the admin code.';
  end if;

  if new_code is null or length(new_code) < 8 or length(trim(new_code)) < 8 then
    raise exception 'Admin code must be at least 8 characters.';
  end if;

  select code_hash, locked_until
  into v_existing
  from public.admin_secrets
  where id = 1;

  if found then
    if v_existing.locked_until is not null and v_existing.locked_until > now() then
      raise exception 'Too many wrong attempts. Try again after %.',
        to_char(v_existing.locked_until at time zone 'Asia/Kolkata', 'HH12:MI AM');
    end if;

    if old_code is null or old_code = '' then
      raise exception 'You must provide the current admin code to change it.';
    end if;

    if crypt(old_code, v_existing.code_hash) <> v_existing.code_hash then
      raise exception 'Current admin code is incorrect.';
    end if;

    update public.admin_secrets
    set code_hash = crypt(new_code, gen_salt('bf')),
        failed_attempts = 0,
        locked_until = null
    where id = 1;
  else
    insert into public.admin_secrets (id, code_hash, failed_attempts, locked_until)
    values (1, crypt(new_code, gen_salt('bf')), 0, null);

    -- Unlock the current admin session for 8 hours right after first-time setup
    delete from public.admin_unlocks where user_id = auth.uid();
    insert into public.admin_unlocks (user_id, expires_at)
    values (auth.uid(), now() + interval '8 hours');
  end if;
end;
$$;

revoke all on function public.set_admin_code(text, text) from public;
grant execute on function public.set_admin_code(text, text) to authenticated;

-- --------------------------------------------------------------------------
-- verify_admin_code(code):
--   - Admin only.
--   - After 5 wrong tries, locks for 15 minutes.
--   - On success, resets attempts and inserts an 8-hour row in admin_unlocks.
-- --------------------------------------------------------------------------
create or replace function public.verify_admin_code(code text)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_secret record;
  v_attempts int;
begin
  if not public.is_admin() then
    raise exception 'Permission denied: only admins can verify the admin code.';
  end if;

  select code_hash, failed_attempts, locked_until
  into v_secret
  from public.admin_secrets
  where id = 1;

  if not found then
    raise exception 'No admin code has been set. Set one first at /admin.';
  end if;

  if v_secret.locked_until is not null and v_secret.locked_until > now() then
    raise exception 'Too many wrong attempts. Try again after %.',
      to_char(v_secret.locked_until at time zone 'Asia/Kolkata', 'HH12:MI AM');
  end if;

  -- If an earlier lockout has expired, start fresh at 0 attempts
  if v_secret.locked_until is not null and v_secret.locked_until <= now() then
    v_attempts := 0;
  else
    v_attempts := v_secret.failed_attempts;
  end if;

  if code is not null and crypt(code, v_secret.code_hash) = v_secret.code_hash then
    update public.admin_secrets
    set failed_attempts = 0,
        locked_until = null
    where id = 1;

    delete from public.admin_unlocks where user_id = auth.uid();

    insert into public.admin_unlocks (user_id, expires_at)
    values (auth.uid(), now() + interval '8 hours');

    return true;
  else
    v_attempts := v_attempts + 1;

    update public.admin_secrets
    set failed_attempts = v_attempts,
        locked_until = case
          when v_attempts >= 5 then now() + interval '15 minutes'
          else null
        end
    where id = 1;

    return false;
  end if;
end;
$$;

revoke all on function public.verify_admin_code(text) from public;
grant execute on function public.verify_admin_code(text) to authenticated;

-- --------------------------------------------------------------------------
-- lock_admin_session(): deletes the caller's unlock rows
-- --------------------------------------------------------------------------
create or replace function public.lock_admin_session()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Permission denied.';
  end if;

  delete from public.admin_unlocks
  where user_id = auth.uid();
end;
$$;

revoke all on function public.lock_admin_session() from public;
grant execute on function public.lock_admin_session() to authenticated;

-- ============================================================================
-- 2. VISITOR LOG
-- ============================================================================

create table if not exists public.visitor_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  email text not null,
  logged_in_at timestamptz not null default now(),
  user_agent text,
  alert_sent boolean not null default false,
  alert_sent_at timestamptz
);

create index if not exists visitor_log_email_idx on public.visitor_log (email);
create index if not exists visitor_log_logged_in_at_idx on public.visitor_log (logged_in_at desc);
create index if not exists visitor_log_alert_idx on public.visitor_log (alert_sent, alert_sent_at desc);

alter table public.visitor_log enable row level security;

-- RLS: only an unlocked admin can SELECT.
-- Nobody can INSERT, UPDATE, or DELETE directly via API.
drop policy if exists "Unlocked admins can read visitor_log" on public.visitor_log;
create policy "Unlocked admins can read visitor_log"
  on public.visitor_log
  for select
  to authenticated
  using (public.is_admin_unlocked());

-- SECURITY DEFINER RPC: called once per new login session by frontend.
-- Does nothing unless caller's active role is 'visitor'.
create or replace function public.log_my_login(ua text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
  v_email text;
begin
  v_role := public.get_my_role();
  if v_role is null or v_role <> 'visitor' then
    return;
  end if;

  select email into v_email
  from public.profiles
  where id = auth.uid();

  if v_email is null or trim(v_email) = '' then
    return;
  end if;

  insert into public.visitor_log (user_id, email, user_agent)
  values (auth.uid(), lower(trim(v_email)), left(coalesce(ua, ''), 500));
end;
$$;

revoke all on function public.log_my_login(text) from public;
grant execute on function public.log_my_login(text) to authenticated;

-- Unlocked admin-only purge function
create or replace function public.purge_old_visitor_log(days int default 90)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_deleted int;
begin
  if not public.is_admin_unlocked() then
    raise exception 'Permission denied: unlock the admin panel first.';
  end if;

  if days is null or days < 1 then
    raise exception 'Days must be at least 1.';
  end if;

  delete from public.visitor_log
  where logged_in_at < now() - (days || ' days')::interval;

  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke all on function public.purge_old_visitor_log(int) from public;
grant execute on function public.purge_old_visitor_log(int) to authenticated;

-- ============================================================================
-- 3. UPDATE EXISTING /admin RLS POLICIES TO REQUIRE is_admin_unlocked()
-- ============================================================================

drop policy if exists "Admins can manage allowed_emails" on public.allowed_emails;
drop policy if exists "Unlocked admins can manage allowed_emails" on public.allowed_emails;
create policy "Unlocked admins can manage allowed_emails"
  on public.allowed_emails
  for all
  to authenticated
  using (public.is_admin_unlocked())
  with check (public.is_admin_unlocked());

drop policy if exists "Admins can manage app_settings" on public.app_settings;
drop policy if exists "Unlocked admins can manage app_settings" on public.app_settings;
create policy "Unlocked admins can manage app_settings"
  on public.app_settings
  for all
  to authenticated
  using (public.is_admin_unlocked())
  with check (public.is_admin_unlocked());

-- ============================================================================
-- MANUAL STEPS (after running this SQL):
-- 1. Open /admin in the app to set your admin code (first-time setup).
-- 2. (Optional for email alerts) Deploy the "notify-admin" Edge Function and
--    set secrets using the Supabase CLI — see README Section 10.
-- 3. Create a Database Webhook on INSERT into public.visitor_log calling
--    "notify-admin" with header x-webhook-secret — see README Section 10.
-- ============================================================================
