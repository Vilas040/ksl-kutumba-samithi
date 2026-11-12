-- ============================================================================
-- Milestone 5 Fix: Safe Profile Backfill & Post Read Policy Repair
-- Paste this entire file into Supabase Dashboard -> SQL Editor -> New query
-- ============================================================================

-- 1. Safe one-time backfill for any auth user missing a public.profiles row.
--    - Existing profiles (including admin/members) are never modified.
--    - Unlisted emails always get role = 'visitor' and is_blocked = true
--      (never upgrades anyone).
insert into public.profiles (id, email, role, is_blocked)
select
  u.id,
  coalesce(lower(trim(u.email)), ''),
  coalesce(ae.role, 'visitor'),
  case
    when ae.email is null then true
    else (ae.status = 'blocked')
  end
from auth.users u
left join public.allowed_emails ae
  on lower(trim(u.email)) = ae.email
where not exists (
  select 1
  from public.profiles p
  where p.id = u.id
)
on conflict (id) do nothing;

-- 2. Ensure authenticated users have EXECUTE on post feed/detail read functions
grant execute on function public.get_my_role() to authenticated;
grant execute on function public.get_posts_feed(timestamptz, uuid, int) to authenticated;
grant execute on function public.get_post_by_id(uuid) to authenticated;

-- 3. Repair only Milestone 5 SELECT policies (leaving 002/003 profiles policies,
--    admin policies, triggers, and Storage write/delete policies untouched)
drop policy if exists "Active users can read posts" on public.posts;
create policy "Active users can read posts"
  on public.posts
  for select
  to authenticated
  using (public.get_my_role() is not null);

drop policy if exists "Active users can read post_images" on public.post_images;
create policy "Active users can read post_images"
  on public.post_images
  for select
  to authenticated
  using (public.get_my_role() is not null);

drop policy if exists "Active users can read post_likes" on public.post_likes;
create policy "Active users can read post_likes"
  on public.post_likes
  for select
  to authenticated
  using (public.get_my_role() is not null);

drop policy if exists "Active users can read post_comments" on public.post_comments;
create policy "Active users can read post_comments"
  on public.post_comments
  for select
  to authenticated
  using (public.get_my_role() is not null);

drop policy if exists "Active users can read post-images" on storage.objects;
create policy "Active users can read post-images"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'post-images'
    and public.get_my_role() is not null
  );

