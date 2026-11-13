-- ============================================================================
-- Migration 022: Atomic Profile Save & Unified UPI ID Rules
--
-- 1. Normalises existing profile_contacts UPI IDs and verifies no violations.
-- 2. Updates profile_contacts_upi_id_check constraint to canonical NPCI pattern
--    with POSIX-compatible repetition count (max 255).
-- 3. Creates SECURITY DEFINER RPC save_my_profile(...) to atomically save
--    profiles and profile_contacts in one transaction.
-- 4. Revokes direct INSERT/UPDATE/DELETE on profile_contacts from authenticated,
--    making save_my_profile the sole write path.
-- ============================================================================

-- 1. Scan and normalise existing profile_contacts rows
do $$
declare
  r record;
  v_norm text;
  v_changes int := 0;
  v_invalid int := 0;
begin
  for r in
    select user_id, upi_id
    from public.profile_contacts
    where upi_id is not null
  loop
    v_norm := lower(trim(
      regexp_replace(
        regexp_replace(r.upi_id, E'[\u00A0\u202F\u2007\u2000-\u200A]', ' ', 'g'),
        E'[\u200B-\u200D\u2060\uFEFF\u00AD\x01-\x1F\x7F]', '', 'g'
      )
    ));

    if v_norm = '' then
      v_norm := null;
    end if;

    if v_norm is distinct from r.upi_id then
      raise notice 'Normalising user % UPI ID: "%" -> "%"', r.user_id, r.upi_id, v_norm;
      update public.profile_contacts
      set upi_id = v_norm
      where user_id = r.user_id;
      v_changes := v_changes + 1;
    end if;

    if v_norm is not null and not (v_norm ~ '^[a-zA-Z0-9._-]{2,255}@[a-zA-Z][a-zA-Z0-9._-]{1,63}$') then
      raise warning 'Existing UPI ID for user % violates canonical rule: %', r.user_id, v_norm;
      v_invalid := v_invalid + 1;
    end if;
  end loop;

  raise notice 'Scan completed: % rows normalized, % invalid rows found.', v_changes, v_invalid;
end;
$$;

-- 2. Update table check constraint for UPI ID
alter table public.profile_contacts
  drop constraint if exists profile_contacts_upi_id_check;

alter table public.profile_contacts
  add constraint profile_contacts_upi_id_check
  check (
    upi_id is null or (
      upi_id <> '' and
      upi_id ~ '^[a-zA-Z0-9._-]{2,255}@[a-zA-Z][a-zA-Z0-9._-]{1,63}$'
    )
  );

-- Update clean_profile_contacts trigger
create or replace function public.clean_profile_contacts()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_upi text;
begin
  if new.phone_e164 is not null and trim(new.phone_e164) = '' then
    new.phone_e164 := null;
  elsif new.phone_e164 is not null then
    new.phone_e164 := trim(new.phone_e164);
  end if;

  if new.upi_id is not null then
    v_upi := lower(trim(
      regexp_replace(
        regexp_replace(new.upi_id, E'[\u00A0\u202F\u2007\u2000-\u200A]', ' ', 'g'),
        E'[\u200B-\u200D\u2060\uFEFF\u00AD\x01-\x1F\x7F]', '', 'g'
      )
    ));
    if v_upi = '' then
      new.upi_id := null;
    else
      new.upi_id := v_upi;
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

-- 3. Atomic Profile Save RPC
create or replace function public.save_my_profile(
  p_display_name text,
  p_bio text default null,
  p_phone_e164 text default null,
  p_show_phone boolean default false,
  p_upi_id text default null,
  p_show_upi boolean default false,
  p_avatar_url text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_role text;
  v_clean_name text;
  v_clean_bio text;
  v_clean_phone text;
  v_show_phone boolean;
  v_clean_upi text;
  v_show_upi boolean;
  v_final_avatar text;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  v_role := public.get_my_role();
  if v_role is null or v_role not in ('visitor', 'member', 'admin') then
    raise exception 'Blocked or unauthorized users cannot save profile.';
  end if;

  -- 1. Validate display name
  v_clean_name := trim(coalesce(p_display_name, ''));
  if char_length(v_clean_name) < 2 or char_length(v_clean_name) > 40 then
    raise exception 'Display name must be between 2 and 40 characters.';
  end if;

  -- 2. Validate bio
  v_clean_bio := nullif(trim(coalesce(p_bio, '')), '');
  if v_clean_bio is not null and char_length(v_clean_bio) > 300 then
    raise exception 'Bio must be 300 characters or fewer.';
  end if;

  -- 3. Contact validation based on role
  if v_role = 'visitor' then
    if p_phone_e164 is not null or p_upi_id is not null then
      raise exception 'Visitors cannot set contact details.';
    end if;
    v_clean_phone := null;
    v_show_phone := false;
    v_clean_upi := null;
    v_show_upi := false;
  else
    -- Phone validation
    v_clean_phone := nullif(trim(coalesce(p_phone_e164, '')), '');
    if v_clean_phone is not null then
      if not (v_clean_phone ~ '^\+[1-9][0-9]{7,14}$') then
        raise exception 'Enter a valid phone number (8 to 15 digits total with country code).';
      end if;
    end if;
    v_show_phone := coalesce(p_show_phone, false);

    -- UPI ID normalization & validation
    if p_upi_id is not null then
      v_clean_upi := lower(trim(
        regexp_replace(
          regexp_replace(p_upi_id, E'[\u00A0\u202F\u2007\u2000-\u200A]', ' ', 'g'),
          E'[\u200B-\u200D\u2060\uFEFF\u00AD\x01-\x1F\x7F]', '', 'g'
        )
      ));
      if v_clean_upi = '' then
        v_clean_upi := null;
      end if;
    else
      v_clean_upi := null;
    end if;

    if v_clean_upi is not null then
      if not (v_clean_upi ~ '^[a-zA-Z0-9._-]{2,255}@[a-zA-Z][a-zA-Z0-9._-]{1,63}$') then
        raise exception 'Enter a valid UPI ID (for example: name@okaxis or 9876543210@ybl).';
      end if;
    end if;
    v_show_upi := coalesce(p_show_upi, false);
  end if;

  -- 4. Atomic writes: profiles table
  update public.profiles
  set
    display_name = v_clean_name,
    bio = v_clean_bio,
    avatar_url = coalesce(p_avatar_url, avatar_url)
  where id = v_uid
  returning avatar_url into v_final_avatar;

  -- 5. Atomic writes: profile_contacts table (members/admins only)
  if v_role in ('member', 'admin') then
    insert into public.profile_contacts (
      user_id,
      phone_e164,
      show_phone,
      upi_id,
      show_upi,
      updated_at
    )
    values (
      v_uid,
      v_clean_phone,
      v_show_phone,
      v_clean_upi,
      v_show_upi,
      now()
    )
    on conflict (user_id) do update
    set
      phone_e164 = excluded.phone_e164,
      show_phone = excluded.show_phone,
      upi_id = excluded.upi_id,
      show_upi = excluded.show_upi,
      updated_at = now();
  end if;

  -- 6. Return saved payload
  return jsonb_build_object(
    'display_name', v_clean_name,
    'bio', v_clean_bio,
    'avatar_url', v_final_avatar,
    'phone_e164', v_clean_phone,
    'show_phone', v_show_phone,
    'upi_id', v_clean_upi,
    'show_upi', v_show_upi
  );
end;
$$;

revoke all on function public.save_my_profile(text, text, text, boolean, text, boolean, text) from public;
grant execute on function public.save_my_profile(text, text, text, boolean, text, boolean, text) to authenticated;

-- 4. Remove direct write policies on profile_contacts for authenticated users
--    (save_my_profile is now the sole write path)
drop policy if exists "Members can insert own contacts" on public.profile_contacts;
drop policy if exists "Members can update own contacts" on public.profile_contacts;
drop policy if exists "Members can delete own contacts" on public.profile_contacts;

revoke insert, update, delete on public.profile_contacts from authenticated;
revoke insert, update, delete on public.profile_contacts from anon;

