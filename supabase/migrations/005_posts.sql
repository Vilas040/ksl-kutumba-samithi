-- ============================================================================
-- Milestone 5: Photo Posts, Likes, Comments & Private Post Images Storage
-- Paste this entire file into Supabase Dashboard -> SQL Editor -> New query
-- ============================================================================

-- 1. Tables: posts, post_images, post_likes, post_comments
create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  caption text,
  created_at timestamptz not null default now(),
  constraint posts_caption_length_check
    check (caption is null or char_length(caption) <= 500)
);

create index if not exists posts_created_at_id_idx
  on public.posts (created_at desc, id desc);
create index if not exists posts_author_created_idx
  on public.posts (author_id, created_at desc);

create table if not exists public.post_images (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  storage_path text not null check (trim(storage_path) <> ''),
  width int not null check (width > 0),
  height int not null check (height > 0),
  position int not null check (position >= 0 and position < 4),
  unique (post_id, position)
);

create index if not exists post_images_post_position_idx
  on public.post_images (post_id, position asc);

create table if not exists public.post_likes (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create index if not exists post_likes_user_id_idx
  on public.post_likes (user_id);

create table if not exists public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(trim(body)) >= 1 and char_length(body) <= 500),
  created_at timestamptz not null default now()
);

create index if not exists post_comments_post_created_idx
  on public.post_comments (post_id, created_at asc, id asc);

-- 2. Database Triggers (max 5 posts/day, max 4 images/post, immutable post owner)

-- 2a. Enforce at most 5 posts per IST day per user (protects 1 GB storage limit)
create or replace function public.enforce_daily_post_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today_count int;
begin
  select count(*)
  into v_today_count
  from public.posts
  where author_id = new.author_id
    and (created_at at time zone 'Asia/Kolkata')::date
      = (now() at time zone 'Asia/Kolkata')::date;

  if v_today_count >= 5 then
    raise exception 'Daily limit reached: you can create at most 5 posts per day.';
  end if;

  return new;
end;
$$;

drop trigger if exists check_daily_post_limit on public.posts;
create trigger check_daily_post_limit
  before insert on public.posts
  for each row
  execute function public.enforce_daily_post_limit();

-- 2b. Prevent changing author_id, id, or created_at on post caption edits
create or replace function public.protect_post_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.id is distinct from old.id
     or new.author_id is distinct from old.author_id
     or new.created_at is distinct from old.created_at then
    raise exception 'Permission denied: cannot modify immutable post fields.';
  end if;
  return new;
end;
$$;

drop trigger if exists protect_posts_before_update on public.posts;
create trigger protect_posts_before_update
  before update on public.posts
  for each row
  execute function public.protect_post_columns();

-- 2c. Enforce at most 4 images per post
create or replace function public.enforce_post_max_images()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_image_count int;
begin
  select count(*)
  into v_image_count
  from public.post_images
  where post_id = new.post_id;

  if v_image_count >= 4 then
    raise exception 'A post can have at most 4 images.';
  end if;

  return new;
end;
$$;

drop trigger if exists check_post_max_images on public.post_images;
create trigger check_post_max_images
  before insert on public.post_images
  for each row
  execute function public.enforce_post_max_images();

-- 3. Row-Level Security (RLS)
--    Note: Admin has NO special override over posts, post_images, or comments.
alter table public.posts enable row level security;
alter table public.post_images enable row level security;
alter table public.post_likes enable row level security;
alter table public.post_comments enable row level security;

-- posts RLS
drop policy if exists "Active users can read posts" on public.posts;
create policy "Active users can read posts"
  on public.posts
  for select
  to authenticated
  using (public.get_my_role() is not null);

drop policy if exists "Members can create own posts" on public.posts;
create policy "Members can create own posts"
  on public.posts
  for insert
  to authenticated
  with check (
    auth.uid() = author_id
    and public.get_my_role() in ('member', 'admin')
  );

drop policy if exists "Authors can update own posts" on public.posts;
create policy "Authors can update own posts"
  on public.posts
  for update
  to authenticated
  using (
    auth.uid() = author_id
    and public.get_my_role() is not null
  )
  with check (
    auth.uid() = author_id
    and public.get_my_role() is not null
  );

drop policy if exists "Authors can delete own posts" on public.posts;
create policy "Authors can delete own posts"
  on public.posts
  for delete
  to authenticated
  using (
    auth.uid() = author_id
    and public.get_my_role() is not null
  );

-- post_images RLS
drop policy if exists "Active users can read post_images" on public.post_images;
create policy "Active users can read post_images"
  on public.post_images
  for select
  to authenticated
  using (public.get_my_role() is not null);

drop policy if exists "Members can insert images for own posts" on public.post_images;
create policy "Members can insert images for own posts"
  on public.post_images
  for insert
  to authenticated
  with check (
    public.get_my_role() in ('member', 'admin')
    and exists (
      select 1
      from public.posts p
      where p.id = post_id
        and p.author_id = auth.uid()
    )
  );

drop policy if exists "Authors can delete images of own posts" on public.post_images;
create policy "Authors can delete images of own posts"
  on public.post_images
  for delete
  to authenticated
  using (
    public.get_my_role() is not null
    and exists (
      select 1
      from public.posts p
      where p.id = post_id
        and p.author_id = auth.uid()
    )
  );

-- post_likes RLS
drop policy if exists "Active users can read post_likes" on public.post_likes;
create policy "Active users can read post_likes"
  on public.post_likes
  for select
  to authenticated
  using (public.get_my_role() is not null);

drop policy if exists "Active users can like as themselves" on public.post_likes;
create policy "Active users can like as themselves"
  on public.post_likes
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and public.get_my_role() is not null
  );

drop policy if exists "Active users can unlike own likes" on public.post_likes;
create policy "Active users can unlike own likes"
  on public.post_likes
  for delete
  to authenticated
  using (
    auth.uid() = user_id
    and public.get_my_role() is not null
  );

-- post_comments RLS
drop policy if exists "Active users can read post_comments" on public.post_comments;
create policy "Active users can read post_comments"
  on public.post_comments
  for select
  to authenticated
  using (public.get_my_role() is not null);

drop policy if exists "Active users can comment as themselves" on public.post_comments;
create policy "Active users can comment as themselves"
  on public.post_comments
  for insert
  to authenticated
  with check (
    auth.uid() = author_id
    and public.get_my_role() is not null
  );

drop policy if exists "Comment author or post author can delete comment" on public.post_comments;
create policy "Comment author or post author can delete comment"
  on public.post_comments
  for delete
  to authenticated
  using (
    public.get_my_role() is not null
    and (
      auth.uid() = author_id
      or exists (
        select 1
        from public.posts p
        where p.id = post_id
          and p.author_id = auth.uid()
      )
    )
  );

-- 4. Feed & Detail RPCs (keyset pagination, 10 per page)

create or replace function public.get_posts_feed(
  p_cursor_created_at timestamptz default null,
  p_cursor_id uuid default null,
  p_limit int default 10
)
returns table (
  id uuid,
  author_id uuid,
  author_name text,
  author_avatar_url text,
  caption text,
  created_at timestamptz,
  images jsonb,
  like_count bigint,
  comment_count bigint,
  liked_by_me boolean
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_limit int;
begin
  if public.get_my_role() is null then
    raise exception 'Authentication required.';
  end if;

  v_limit := least(greatest(coalesce(p_limit, 10), 1), 25);

  return query
  select
    p.id,
    p.author_id,
    coalesce(nullif(trim(pr.display_name), ''), 'KSL Friend') as author_name,
    pr.avatar_url as author_avatar_url,
    p.caption,
    p.created_at,
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', pi.id,
            'storage_path', pi.storage_path,
            'width', pi.width,
            'height', pi.height,
            'position', pi.position
          )
          order by pi.position asc
        )
        from public.post_images pi
        where pi.post_id = p.id
      ),
      '[]'::jsonb
    ) as images,
    (select count(*) from public.post_likes pl where pl.post_id = p.id) as like_count,
    (select count(*) from public.post_comments pc where pc.post_id = p.id) as comment_count,
    exists (
      select 1
      from public.post_likes pl_me
      where pl_me.post_id = p.id
        and pl_me.user_id = auth.uid()
    ) as liked_by_me
  from public.posts p
  join public.profiles pr on pr.id = p.author_id
  where (
    p_cursor_created_at is null
    or p_cursor_id is null
    or (p.created_at, p.id) < (p_cursor_created_at, p_cursor_id)
  )
  order by p.created_at desc, p.id desc
  limit v_limit;
end;
$$;

revoke all on function public.get_posts_feed(timestamptz, uuid, int) from public;
grant execute on function public.get_posts_feed(timestamptz, uuid, int) to authenticated;

create or replace function public.get_post_by_id(p_post_id uuid)
returns table (
  id uuid,
  author_id uuid,
  author_name text,
  author_avatar_url text,
  caption text,
  created_at timestamptz,
  images jsonb,
  like_count bigint,
  comment_count bigint,
  liked_by_me boolean
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if public.get_my_role() is null then
    raise exception 'Authentication required.';
  end if;

  return query
  select
    p.id,
    p.author_id,
    coalesce(nullif(trim(pr.display_name), ''), 'KSL Friend') as author_name,
    pr.avatar_url as author_avatar_url,
    p.caption,
    p.created_at,
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', pi.id,
            'storage_path', pi.storage_path,
            'width', pi.width,
            'height', pi.height,
            'position', pi.position
          )
          order by pi.position asc
        )
        from public.post_images pi
        where pi.post_id = p.id
      ),
      '[]'::jsonb
    ) as images,
    (select count(*) from public.post_likes pl where pl.post_id = p.id) as like_count,
    (select count(*) from public.post_comments pc where pc.post_id = p.id) as comment_count,
    exists (
      select 1
      from public.post_likes pl_me
      where pl_me.post_id = p.id
        and pl_me.user_id = auth.uid()
    ) as liked_by_me
  from public.posts p
  join public.profiles pr on pr.id = p.author_id
  where p.id = p_post_id;
end;
$$;

revoke all on function public.get_post_by_id(uuid) from public;
grant execute on function public.get_post_by_id(uuid) to authenticated;

-- 5. Private Storage bucket "post-images" (max 500 KB, images only)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'post-images',
  'post-images',
  false,
  512000,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
  set public = false,
      file_size_limit = 512000,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

-- Any logged-in non-blocked user can read / request signed URLs for post-images
drop policy if exists "Active users can read post-images" on storage.objects;
create policy "Active users can read post-images"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'post-images'
    and public.get_my_role() is not null
  );

-- Members and admins can upload only into their own <uid>/... folder
drop policy if exists "Members can upload own post-images" on storage.objects;
create policy "Members can upload own post-images"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'post-images'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.get_my_role() in ('member', 'admin')
  );

-- Only the uploader can delete their own post image files
drop policy if exists "Authors can delete own post-images" on storage.objects;
create policy "Authors can delete own post-images"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'post-images'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.get_my_role() is not null
  );

-- ============================================================================
-- MANUAL CHECK:
-- After running this SQL in Supabase SQL Editor:
-- 1. Open Storage in Supabase Dashboard and confirm a bucket named
--    "post-images" exists and is marked Private (no Public badge).
-- ============================================================================

