-- ============================================================================
-- Migration 019: Store image dimensions on public.posts
-- Paste this entire file into Supabase Dashboard -> SQL Editor -> New query
-- ============================================================================

-- 1. Add nullable image_width and image_height columns to public.posts
alter table public.posts
  add column if not exists image_width int check (image_width is null or image_width > 0),
  add column if not exists image_height int check (image_height is null or image_height > 0);

-- 2. Backfill existing posts from primary image (position 0) in public.post_images
update public.posts p
set image_width = pi.width,
    image_height = pi.height
from public.post_images pi
where pi.post_id = p.id
  and pi.position = 0
  and (p.image_width is null or p.image_height is null);

-- 3. Trigger to automatically keep posts.image_width and posts.image_height updated
--    when the primary image (position = 0) is inserted into post_images
create or replace function public.sync_post_primary_image_dimensions()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.position = 0 then
    update public.posts
    set image_width = new.width,
        image_height = new.height
    where id = new.post_id;
  end if;
  return new;
end;
$$;

drop trigger if exists sync_post_primary_image_dimensions_trigger on public.post_images;
create trigger sync_post_primary_image_dimensions_trigger
  after insert on public.post_images
  for each row
  execute function public.sync_post_primary_image_dimensions();

