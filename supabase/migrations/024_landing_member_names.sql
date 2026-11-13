-- Migration 024: get_landing_member_names RPC
-- Provides public and authenticated callers on the Landing Page with the display names
-- of real active members and admins present in the site, preventing random mock names.

create or replace function public.get_landing_member_names()
returns table (
  name text
)
language sql
stable
security definer
set search_path = public
as $$
  with member_records as (
    -- 1. Active, non-blocked members and admins from public.profiles
    select
      coalesce(
        nullif(trim(p.display_name), ''),
        nullif(initcap(regexp_replace(split_part(p.email, '@', 1), '[0-9._-]+', ' ', 'g')), ''),
        'KSL Member'
      ) as clean_name
    from public.profiles p
    where p.is_blocked = false
      and p.role in ('member', 'admin')

    union

    -- 2. Approved members and admins in public.allowed_emails
    select
      coalesce(
        nullif(initcap(regexp_replace(split_part(a.email, '@', 1), '[0-9._-]+', ' ', 'g')), ''),
        'KSL Member'
      ) as clean_name
    from public.allowed_emails a
    where a.status = 'active'
      and a.role in ('member', 'admin')
      and not exists (
        select 1 from public.profiles p2
        where lower(p2.email) = lower(a.email)
          and p2.is_blocked = true
      )
  )
  select distinct trim(clean_name) as name
  from member_records
  where clean_name is not null
    and trim(clean_name) <> ''
  order by name asc;
$$;

revoke all on function public.get_landing_member_names() from public;
grant execute on function public.get_landing_member_names() to anon, authenticated;

