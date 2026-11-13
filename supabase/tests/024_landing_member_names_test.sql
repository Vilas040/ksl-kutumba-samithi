-- Test 024: get_landing_member_names RPC
begin;
select plan(3);

-- 1. Function exists and is callable
select has_function('public', 'get_landing_member_names', 'get_landing_member_names function exists');

-- 2. Execute returns records for active members
select ok(
  exists (
    select 1 from public.get_landing_member_names()
  ),
  'get_landing_member_names returns at least 1 active member'
);

-- 3. Does not return blocked members
select is_empty(
  $$
    select name from public.get_landing_member_names()
    where name in (
      select coalesce(p.display_name, p.email)
      from public.profiles p
      where p.is_blocked = true
    )
  $$,
  'Blocked members are never returned by get_landing_member_names'
);

select * from finish();
rollback;

