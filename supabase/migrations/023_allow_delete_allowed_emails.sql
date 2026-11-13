-- Migration 023: Allow admins to delete allowed emails from the record
-- Replaces restrictive prevent_remove_logged_in_allowed_email trigger
-- so admins can cleanly delete emails from allowed_emails.
-- Upon delete, the user's profile is marked is_blocked = true to terminate active sessions.
-- If the admin later re-adds the email, the existing after_allowed_emails_sync_profile
-- trigger will automatically restore is_blocked = false and update their role.

drop trigger if exists before_allowed_emails_delete on public.allowed_emails;
drop function if exists public.prevent_remove_logged_in_allowed_email();

create or replace function public.handle_allowed_email_deleted()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Terminate access immediately for deleted account
  update public.profiles
  set is_blocked = true
  where lower(trim(email)) = old.email;

  return old;
end;
$$;

drop trigger if exists after_allowed_emails_delete on public.allowed_emails;
create trigger after_allowed_emails_delete
  after delete on public.allowed_emails
  for each row
  execute function public.handle_allowed_email_deleted();

