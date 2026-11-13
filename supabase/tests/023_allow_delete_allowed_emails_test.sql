-- Test Migration 023: Allow delete of allowed_emails
begin;

-- Create test fixture profile & allowed email
insert into public.allowed_emails (email, role, status)
values ('test_delete_readd@example.com', 'member', 'active')
on conflict (email) do update set status = 'active';

insert into public.profiles (id, email, role, is_blocked)
values (gen_random_uuid(), 'test_delete_readd@example.com', 'member', false)
on conflict (id) do nothing;

-- 1. Verify delete works without exception
delete from public.allowed_emails where email = 'test_delete_readd@example.com';

-- 2. Verify profile is_blocked = true
do $$
declare
  v_blocked boolean;
begin
  select is_blocked into v_blocked from public.profiles where email = 'test_delete_readd@example.com';
  if v_blocked is not true then
    raise exception 'Expected profile to be blocked after allowed_emails delete';
  end if;
end;
$$;

-- 3. Verify re-adding works and restores access
insert into public.allowed_emails (email, role, status)
values ('test_delete_readd@example.com', 'member', 'active');

do $$
declare
  v_blocked boolean;
begin
  select is_blocked into v_blocked from public.profiles where email = 'test_delete_readd@example.com';
  if v_blocked is not false then
    raise exception 'Expected profile to be unblocked after allowed_emails re-add';
  end if;
end;
$$;

rollback;

