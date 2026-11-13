-- ============================================================================
-- Milestone 14 / Home Features: Birthdays, Admin Notes & On This Day
-- Paste this entire file into Supabase Dashboard -> SQL Editor -> New query
-- ============================================================================

-- ============================================================================
-- A. BIRTHDAYS
-- ============================================================================

-- 1. Private storage separate from profiles (one row per user)
create table if not exists public.user_birthdays (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  day int not null check (day between 1 and 31),
  month int not null check (month between 1 and 12),
  year int check (year is null or (year >= 1940 and year <= 2100)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists user_birthdays_month_day_idx
  on public.user_birthdays (month asc, day asc);

-- RLS: a user can read only their own row.
-- Nobody writes directly (no insert/update/delete policies; RPC only).
alter table public.user_birthdays enable row level security;

drop policy if exists "Users can read own birthday" on public.user_birthdays;
create policy "Users can read own birthday"
  on public.user_birthdays
  for select
  to authenticated
  using (
    auth.uid() = user_id
    and public.get_my_role() is not null
  );

-- 2. RPC: set_my_birthday(day, month, optional year)
-- Active members and admins only. Real calendar date validation (29 Feb allowed).
-- Year optional, between 1940 and (current year - 5). Upserts own row.
create or replace function public.set_my_birthday(
  day int default null,
  month int default null,
  year int default null,
  p_day int default null,
  p_month int default null,
  p_year int default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
#variable_conflict use_column
declare
  v_uid uuid;
  v_day int;
  v_month int;
  v_year int;
  v_curr_year int;
begin
  v_uid := auth.uid();
  if v_uid is null or coalesce(public.get_my_role(), '') not in ('member', 'admin') then
    raise exception 'Active member or admin access required.';
  end if;

  v_day := coalesce(day, p_day);
  v_month := coalesce(month, p_month);
  v_year := coalesce(year, p_year);

  if v_day is null or v_month is null then
    raise exception 'Day and month are required.';
  end if;

  if v_month < 1 or v_month > 12 or v_day < 1 or v_day > 31 then
    raise exception 'Invalid calendar date.';
  end if;

  v_curr_year := extract(year from (now() at time zone 'Asia/Kolkata'))::int;

  if v_year is not null then
    if v_year < 1940 or v_year > (v_curr_year - 5) then
      raise exception 'Year must be between 1940 and %.', (v_curr_year - 5);
    end if;

    begin
      perform make_date(v_year, v_month, v_day);
    exception when others then
      raise exception 'Invalid calendar date.';
    end;
  else
    -- Year omitted: validate with leap year 2024 to accept 29 Feb
    begin
      perform make_date(2024, v_month, v_day);
    exception when others then
      raise exception 'Invalid calendar date.';
    end;
  end if;

  insert into public.user_birthdays (user_id, day, month, year, updated_at)
  values (v_uid, v_day, v_month, v_year, now())
  on conflict (user_id) do update
  set day = excluded.day,
      month = excluded.month,
      year = excluded.year,
      updated_at = now();
end;
$$;

revoke all on function public.set_my_birthday(int, int, int, int, int, int) from public;
grant execute on function public.set_my_birthday(int, int, int, int, int, int) to authenticated;

-- 3. RPC: get_my_birthday()
-- Returns my own day, month and year.
create or replace function public.get_my_birthday()
returns table (
  day int,
  month int,
  year int
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
#variable_conflict use_column
declare
  v_uid uuid;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() is null then
    return;
  end if;

  return query
  select ub.day, ub.month, ub.year
  from public.user_birthdays ub
  where ub.user_id = v_uid;
end;
$$;

revoke all on function public.get_my_birthday() from public;
grant execute on function public.get_my_birthday() to authenticated;

-- 4. RPC: get_next_birthdays(limit default 3, max 10)
-- Active members and admins only. Returns non-blocked members/admins with birthdays:
-- user_id, display_name, avatar, day, month, next occurrence date and days left.
-- Computed in Asia/Kolkata and ordered by next date.
-- 29 Feb counts as 28 Feb in non-leap years. Today is 0 days left.
-- NEVER returns the year. People on the same date come back together.
create or replace function public.get_next_birthdays(
  limit_count int default null,
  "limit" int default null,
  p_limit int default null
)
returns table (
  user_id uuid,
  display_name text,
  avatar_url text,
  avatar text,
  day int,
  month int,
  next_date date,
  days_left int
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
#variable_conflict use_column
declare
  v_uid uuid;
  v_limit int;
  v_today_ist date;
  v_curr_year int;
begin
  v_uid := auth.uid();
  if v_uid is null or coalesce(public.get_my_role(), '') not in ('member', 'admin') then
    return;
  end if;

  v_limit := least(greatest(coalesce("limit", p_limit, limit_count, 3), 1), 10);
  v_today_ist := (now() at time zone 'Asia/Kolkata')::date;
  v_curr_year := extract(year from v_today_ist)::int;

  return query
  with member_birthdays as (
    select
      ub.user_id,
      coalesce(nullif(trim(p.display_name), ''), 'KSL Friend') as display_name,
      p.avatar_url,
      p.avatar_url as avatar,
      ub.day,
      ub.month,
      -- Occurrence in current year
      case
        when ub.month = 2 and ub.day = 29 then
          case
            when ((v_curr_year % 4 = 0 and v_curr_year % 100 <> 0) or (v_curr_year % 400 = 0))
              then make_date(v_curr_year, 2, 29)
            else make_date(v_curr_year, 2, 28)
          end
        else make_date(v_curr_year, ub.month, ub.day)
      end as this_year_date,
      -- Occurrence in next year
      case
        when ub.month = 2 and ub.day = 29 then
          case
            when (((v_curr_year + 1) % 4 = 0 and (v_curr_year + 1) % 100 <> 0) or ((v_curr_year + 1) % 400 = 0))
              then make_date(v_curr_year + 1, 2, 29)
            else make_date(v_curr_year + 1, 2, 28)
          end
        else make_date(v_curr_year + 1, ub.month, ub.day)
      end as next_year_date
    from public.user_birthdays ub
    join public.profiles p on p.id = ub.user_id
    where p.is_blocked = false
      and p.role in ('member', 'admin')
  ),
  computed as (
    select
      mb.user_id,
      mb.display_name,
      mb.avatar_url,
      mb.avatar,
      mb.day,
      mb.month,
      case
        when mb.this_year_date >= v_today_ist then mb.this_year_date
        else mb.next_year_date
      end as next_occ_date
    from member_birthdays mb
  ),
  ranked as (
    select
      c.user_id,
      c.display_name,
      c.avatar_url,
      c.avatar,
      c.day,
      c.month,
      c.next_occ_date,
      (c.next_occ_date - v_today_ist)::int as days_until,
      dense_rank() over (order by c.next_occ_date asc) as date_rank
    from computed c
  )
  select
    r.user_id,
    r.display_name,
    r.avatar_url,
    r.avatar,
    r.day,
    r.month,
    r.next_occ_date as next_date,
    r.days_until as days_left
  from ranked r
  where r.date_rank <= v_limit
  order by
    r.next_occ_date asc,
    lower(r.display_name) asc,
    r.user_id asc
  limit 25;
end;
$$;

revoke all on function public.get_next_birthdays(int, int, int) from public;
grant execute on function public.get_next_birthdays(int, int, int) to authenticated;


-- ============================================================================
-- B. ADMIN NOTES
-- ============================================================================

-- 1. Table public.admin_notes
create table if not exists public.admin_notes (
  id uuid primary key default gen_random_uuid(),
  title text check (title is null or char_length(trim(title)) <= 60),
  body text not null check (char_length(trim(body)) >= 1 and char_length(trim(body)) <= 600),
  audience text not null check (audience in ('members', 'everyone')),
  created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz check (expires_at is null or expires_at > created_at),
  retired_at timestamptz
);

create index if not exists admin_notes_created_at_idx
  on public.admin_notes (created_at desc);

create index if not exists admin_notes_audience_active_idx
  on public.admin_notes (audience, created_at desc)
  where retired_at is null;

-- 2. Table public.admin_note_receipts (seen_at, read_at per user)
create table if not exists public.admin_note_receipts (
  note_id uuid not null references public.admin_notes(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  seen_at timestamptz,
  read_at timestamptz,
  primary key (note_id, user_id)
);

create index if not exists admin_note_receipts_user_idx
  on public.admin_note_receipts (user_id);

create index if not exists admin_note_receipts_note_idx
  on public.admin_note_receipts (note_id);

-- 3. Row-Level Security
alter table public.admin_notes enable row level security;
alter table public.admin_note_receipts enable row level security;

-- Admins can read all notes (including expired and retired)
drop policy if exists "Admins can read all notes" on public.admin_notes;
create policy "Admins can read all notes"
  on public.admin_notes
  for select
  to authenticated
  using (public.is_admin());

-- Other active users read only non-retired, non-expired notes matching audience.
-- Visitors see 'everyone'. Members and admins see both.
-- Blocked and logged-out users get nothing.
drop policy if exists "Active users can read matching active notes" on public.admin_notes;
create policy "Active users can read matching active notes"
  on public.admin_notes
  for select
  to authenticated
  using (
    not public.is_admin()
    and public.get_my_role() is not null
    and retired_at is null
    and (expires_at is null or expires_at > now())
    and (
      (public.get_my_role() = 'visitor' and audience = 'everyone')
      or
      (public.get_my_role() = 'member' and audience in ('everyone', 'members'))
    )
  );

-- Users can read only their own receipts
drop policy if exists "Users can read own receipts" on public.admin_note_receipts;
create policy "Users can read own receipts"
  on public.admin_note_receipts
  for select
  to authenticated
  using (
    auth.uid() = user_id
    and public.get_my_role() is not null
  );

-- Direct writes disabled on both tables (no insert/update/delete policies; RPC only)

-- 4. Supabase Realtime publication
do $$
begin
  alter publication supabase_realtime add table public.admin_notes;
exception
  when duplicate_object then null;
  when undefined_object then null;
end $$;

-- 5. RPC: create_admin_note(title, body, audience, expires_in_hours nullable, 1 to 720)
-- Admin only. Trims text. Max 10 notes per hour per admin.
create or replace function public.create_admin_note(
  title text default null,
  body text default null,
  audience text default null,
  expires_in_hours int default null,
  p_title text default null,
  p_body text default null,
  p_audience text default null,
  p_expires_in_hours int default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
#variable_conflict use_column
declare
  v_uid uuid;
  v_title text;
  v_body text;
  v_audience text;
  v_hours int;
  v_expires_at timestamptz;
  v_recent_count int;
  v_note_id uuid;
begin
  v_uid := auth.uid();
  if v_uid is null or not public.is_admin() then
    raise exception 'Admins only.';
  end if;

  v_title := nullif(trim(coalesce(title, p_title)), '');
  v_body := trim(coalesce(body, p_body));
  v_audience := coalesce(audience, p_audience);
  v_hours := coalesce(expires_in_hours, p_expires_in_hours);

  if v_title is not null and char_length(v_title) > 60 then
    raise exception 'Title cannot exceed 60 characters.';
  end if;

  if v_body is null or char_length(v_body) < 1 or char_length(v_body) > 600 then
    raise exception 'Body must be between 1 and 600 characters.';
  end if;

  if v_audience is null or v_audience not in ('members', 'everyone') then
    raise exception 'Audience must be either members or everyone.';
  end if;

  if v_hours is not null then
    if v_hours < 1 or v_hours > 720 then
      raise exception 'Expiry must be between 1 and 720 hours.';
    end if;
    v_expires_at := now() + (v_hours || ' hours')::interval;
  else
    v_expires_at := null;
  end if;

  -- Max 10 notes per hour per admin
  select count(*)
  into v_recent_count
  from public.admin_notes
  where created_by = v_uid
    and created_at >= (now() - interval '1 hour');

  if v_recent_count >= 10 then
    raise exception 'Rate limit reached: maximum 10 notes per hour.';
  end if;

  insert into public.admin_notes (
    title,
    body,
    audience,
    created_by,
    created_at,
    expires_at
  )
  values (
    v_title,
    v_body,
    v_audience,
    v_uid,
    now(),
    v_expires_at
  )
  returning id into v_note_id;

  return v_note_id;
end;
$$;

revoke all on function public.create_admin_note(text, text, text, int, text, text, text, int) from public;
grant execute on function public.create_admin_note(text, text, text, int, text, text, text, int) to authenticated;

-- 6. RPC: retire_admin_note(note_id)
-- Admin only. Retires note immediately.
create or replace function public.retire_admin_note(
  note_id uuid default null,
  p_note_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_target_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Admins only.';
  end if;

  v_target_id := coalesce(note_id, p_note_id);
  if v_target_id is null then
    raise exception 'Note ID is required.';
  end if;

  update public.admin_notes
  set retired_at = now()
  where id = v_target_id
    and retired_at is null;
end;
$$;

revoke all on function public.retire_admin_note(uuid, uuid) from public;
grant execute on function public.retire_admin_note(uuid, uuid) to authenticated;

-- 7. RPC: admin_list_notes()
-- Admin only. Latest 50 notes with seen and read COUNTS (never names).
create or replace function public.admin_list_notes()
returns table (
  id uuid,
  title text,
  body text,
  audience text,
  created_by uuid,
  created_at timestamptz,
  expires_at timestamptz,
  retired_at timestamptz,
  seen_count bigint,
  read_count bigint
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.is_admin() then
    raise exception 'Admins only.';
  end if;

  return query
  select
    n.id,
    n.title,
    n.body,
    n.audience,
    n.created_by,
    n.created_at,
    n.expires_at,
    n.retired_at,
    coalesce(count(r.seen_at), 0)::bigint as seen_count,
    coalesce(count(r.read_at), 0)::bigint as read_count
  from public.admin_notes n
  left join public.admin_note_receipts r on r.note_id = n.id
  group by n.id
  order by n.created_at desc
  limit 50;
end;
$$;

revoke all on function public.admin_list_notes() from public;
grant execute on function public.admin_list_notes() to authenticated;

-- 8. RPC: get_my_admin_notes()
-- Latest 20 notes visible to me with my seen_at and read_at.
create or replace function public.get_my_admin_notes()
returns table (
  id uuid,
  title text,
  body text,
  audience text,
  created_at timestamptz,
  expires_at timestamptz,
  seen_at timestamptz,
  read_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_role text;
  v_uid uuid;
begin
  v_uid := auth.uid();
  v_role := public.get_my_role();

  if v_uid is null or v_role is null then
    return;
  end if;

  return query
  select
    n.id,
    n.title,
    n.body,
    n.audience,
    n.created_at,
    n.expires_at,
    r.seen_at,
    r.read_at
  from public.admin_notes n
  left join public.admin_note_receipts r
    on r.note_id = n.id and r.user_id = v_uid
  where n.retired_at is null
    and (n.expires_at is null or n.expires_at > now())
    and (
      (v_role = 'visitor' and n.audience = 'everyone')
      or
      (v_role in ('member', 'admin') and n.audience in ('everyone', 'members'))
    )
  order by n.created_at desc
  limit 20;
end;
$$;

revoke all on function public.get_my_admin_notes() from public;
grant execute on function public.get_my_admin_notes() to authenticated;

-- 9. RPC: mark_admin_note_seen(note_id)
-- Only if visible to me. Keeps the earliest seen_at.
create or replace function public.mark_admin_note_seen(
  note_id uuid default null,
  p_note_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
#variable_conflict use_column
declare
  v_uid uuid;
  v_role text;
  v_target_id uuid;
  v_visible boolean;
begin
  v_uid := auth.uid();
  v_role := public.get_my_role();
  v_target_id := coalesce(note_id, p_note_id);

  if v_uid is null or v_role is null or v_target_id is null then
    return;
  end if;

  select exists (
    select 1
    from public.admin_notes n
    where n.id = v_target_id
      and n.retired_at is null
      and (n.expires_at is null or n.expires_at > now())
      and (
        (v_role = 'visitor' and n.audience = 'everyone')
        or
        (v_role in ('member', 'admin') and n.audience in ('everyone', 'members'))
      )
  ) into v_visible;

  if not coalesce(v_visible, false) then
    return;
  end if;

  insert into public.admin_note_receipts (note_id, user_id, seen_at)
  values (v_target_id, v_uid, now())
  on conflict (note_id, user_id) do update
  set seen_at = coalesce(admin_note_receipts.seen_at, excluded.seen_at);
end;
$$;

revoke all on function public.mark_admin_note_seen(uuid, uuid) from public;
grant execute on function public.mark_admin_note_seen(uuid, uuid) to authenticated;

-- 10. RPC: mark_admin_notes_read()
-- Sets read_at (and seen_at if empty) for every note visible to me.
create or replace function public.mark_admin_notes_read()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
#variable_conflict use_column
declare
  v_uid uuid;
  v_role text;
begin
  v_uid := auth.uid();
  v_role := public.get_my_role();

  if v_uid is null or v_role is null then
    return;
  end if;

  insert into public.admin_note_receipts (note_id, user_id, seen_at, read_at)
  select
    n.id,
    v_uid,
    now(),
    now()
  from public.admin_notes n
  where n.retired_at is null
    and (n.expires_at is null or n.expires_at > now())
    and (
      (v_role = 'visitor' and n.audience = 'everyone')
      or
      (v_role in ('member', 'admin') and n.audience in ('everyone', 'members'))
    )
  on conflict (note_id, user_id) do update
  set read_at = coalesce(admin_note_receipts.read_at, excluded.read_at),
      seen_at = coalesce(admin_note_receipts.seen_at, excluded.seen_at);
end;
$$;

revoke all on function public.mark_admin_notes_read() from public;
grant execute on function public.mark_admin_notes_read() to authenticated;


-- ============================================================================
-- C. ON THIS DAY
-- ============================================================================

-- RPC: get_on_this_day_photos(limit default 12)
-- Returns photos from posts whose created_at date (Asia/Kolkata) has the same
-- month and day as today but an earlier year, newest year first.
-- Includes post id, image reference matching existing posts, year, author name.
-- Strictly respects post visibility: no deleted/hidden posts, non-blocked authors,
-- nothing for blocked or logged-out users.
create or replace function public.get_on_this_day_photos(
  limit_count int default null,
  "limit" int default null,
  p_limit int default null
)
returns table (
  post_id uuid,
  image_id uuid,
  storage_path text,
  image jsonb,
  year int,
  author_name text
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
#variable_conflict use_column
declare
  v_uid uuid;
  v_limit int;
  v_today_ist date;
  v_today_month int;
  v_today_day int;
  v_today_year int;
  v_is_leap boolean;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() is null then
    return;
  end if;

  v_limit := least(greatest(coalesce("limit", p_limit, limit_count, 12), 1), 50);

  v_today_ist := (now() at time zone 'Asia/Kolkata')::date;
  v_today_year := extract(year from v_today_ist)::int;
  v_today_month := extract(month from v_today_ist)::int;
  v_today_day := extract(day from v_today_ist)::int;
  v_is_leap := ((v_today_year % 4 = 0 and v_today_year % 100 <> 0) or (v_today_year % 400 = 0));

  return query
  select
    p.id as post_id,
    pi.id as image_id,
    pi.storage_path,
    jsonb_build_object(
      'id', pi.id,
      'storage_path', pi.storage_path,
      'width', pi.width,
      'height', pi.height,
      'position', pi.position
    ) as image,
    extract(year from (p.created_at at time zone 'Asia/Kolkata'))::int as year,
    coalesce(nullif(trim(pr.display_name), ''), 'KSL Friend') as author_name
  from public.posts p
  join public.profiles pr on pr.id = p.author_id
  join public.post_images pi on pi.post_id = p.id
  where pr.is_blocked = false
    -- Must be from an earlier calendar year
    and extract(year from (p.created_at at time zone 'Asia/Kolkata'))::int < v_today_year
    -- Match same month and day (including leap day 29 Feb on 28 Feb in non-leap years)
    and (
      (
        extract(month from (p.created_at at time zone 'Asia/Kolkata'))::int = v_today_month
        and extract(day from (p.created_at at time zone 'Asia/Kolkata'))::int = v_today_day
      )
      or (
        v_today_month = 2
        and v_today_day = 28
        and not v_is_leap
        and extract(month from (p.created_at at time zone 'Asia/Kolkata'))::int = 2
        and extract(day from (p.created_at at time zone 'Asia/Kolkata'))::int = 29
      )
    )
  order by
    extract(year from (p.created_at at time zone 'Asia/Kolkata'))::int desc,
    p.created_at desc,
    pi.position asc
  limit v_limit;
end;
$$;

revoke all on function public.get_on_this_day_photos(int, int, int) from public;
grant execute on function public.get_on_this_day_photos(int, int, int) to authenticated;

