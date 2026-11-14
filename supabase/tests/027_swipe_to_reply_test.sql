-- ============================================================================
-- SQL Test Script: Swipe to Reply & Quoted Replies (Migration 027)
--
-- Safe to run in Supabase SQL Editor.
-- Wrapped in a transaction that ends with ROLLBACK so no real data is changed.
--
-- Verifies:
-- 1. Reply to a message in the same chat works and returns quoted preview metadata.
-- 2. Reply to a message from another chat is rejected with an exception.
-- 3. A non-member, a visitor, a blocked user, and an anonymous user cannot send replies.
-- 4. Quoting a deleted message reports reply_deleted = true ("Original message deleted").
-- ============================================================================

begin;

-- Apply Migration 027 schema objects inside this transaction if not already present
alter table public.messages
  add column if not exists reply_to_message_id uuid references public.messages(id) on delete set null;

create index if not exists idx_messages_reply_to_message_id
  on public.messages (reply_to_message_id)
  where reply_to_message_id is not null;

-- Helper function to assert conditions inside the test block
create or replace function pg_temp.assert(condition boolean, message text)
returns void language plpgsql as $$
begin
  if not condition then
    raise exception 'TEST FAILED: %', message;
  end if;
end;
$$;

-- SECURITY DEFINER helper to seed messages without RLS or unique constraint collisions
create or replace function pg_temp.seed_message(
  p_id uuid,
  p_conv_id uuid,
  p_sender_id uuid,
  p_kind text,
  p_body text
) returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.messages (id, conversation_id, sender_id, kind, body)
  values (p_id, p_conv_id, p_sender_id, p_kind, p_body)
  on conflict (id) do update
  set conversation_id = excluded.conversation_id,
      sender_id = excluded.sender_id,
      kind = excluded.kind,
      body = excluded.body,
      deleted_at = null;
end;
$$;

-- SECURITY DEFINER helper to soft-delete messages without RLS policy conflicts
create or replace function pg_temp.soft_delete_message(
  p_id uuid
) returns void language plpgsql security definer set search_path = public as $$
begin
  update public.messages
  set deleted_at = now(), body = null
  where id = p_id;
end;
$$;

do $$
declare
  v_user_member uuid;
  v_user_member2 uuid;
  v_user_visitor uuid;
  v_user_blocked uuid;
  v_user_non_member uuid;

  v_circle_a uuid;
  v_circle_b uuid;

  v_conv_a uuid;
  v_conv_b uuid;

  v_orig_msg_id uuid;
  v_orig_msg_conv_b uuid;
  v_reply_msg_id uuid;
  v_deleted_orig_id uuid;
  v_reply_to_del_id uuid;

  v_res jsonb;
  v_query_row record;
  v_err_thrown boolean;
begin
  -- Dynamic UUID evaluation at runtime to guarantee fresh identifiers
  v_user_member := gen_random_uuid();
  v_user_member2 := gen_random_uuid();
  v_user_visitor := gen_random_uuid();
  v_user_blocked := gen_random_uuid();
  v_user_non_member := gen_random_uuid();

  v_circle_a := gen_random_uuid();
  v_circle_b := gen_random_uuid();

  v_conv_a := gen_random_uuid();
  v_conv_b := gen_random_uuid();

  v_orig_msg_id := gen_random_uuid();
  v_orig_msg_conv_b := gen_random_uuid();
  v_reply_msg_id := gen_random_uuid();
  v_deleted_orig_id := gen_random_uuid();
  v_reply_to_del_id := gen_random_uuid();

  -- 1. Setup mock auth users
  insert into auth.users (id, email, raw_user_meta_data, role, aud)
  values
    (v_user_member, 'm1_027@ksl.internal', '{}'::jsonb, 'authenticated', 'authenticated'),
    (v_user_member2, 'm2_027@ksl.internal', '{}'::jsonb, 'authenticated', 'authenticated'),
    (v_user_visitor, 'vis_027@ksl.internal', '{}'::jsonb, 'authenticated', 'authenticated'),
    (v_user_blocked, 'blk_027@ksl.internal', '{}'::jsonb, 'authenticated', 'authenticated'),
    (v_user_non_member, 'out_027@ksl.internal', '{}'::jsonb, 'authenticated', 'authenticated')
  on conflict (id) do nothing;

  -- 2. Setup mock profiles using actual columns (id, email, role, is_blocked, display_name)
  insert into public.profiles (id, email, role, is_blocked, display_name)
  values
    (v_user_member, 'm1_027@ksl.internal', 'member', false, 'Member One'),
    (v_user_member2, 'm2_027@ksl.internal', 'member', false, 'Member Two'),
    (v_user_visitor, 'vis_027@ksl.internal', 'visitor', false, 'Visitor Bob'),
    (v_user_blocked, 'blk_027@ksl.internal', 'member', true, 'Blocked Joe'),
    (v_user_non_member, 'out_027@ksl.internal', 'member', false, 'Outsider Jane')
  on conflict (id) do update
  set role = excluded.role, is_blocked = excluded.is_blocked, display_name = excluded.display_name;

  -- 3. Setup mock circles to associate with group chats
  insert into public.circles (id, label, name, owner_user_id)
  values
    (v_circle_a, substr('c_a_' || gen_random_uuid()::text, 1, 30), 'Test Circle A', v_user_member),
    (v_circle_b, substr('c_b_' || gen_random_uuid()::text, 1, 30), 'Test Circle B', v_user_member)
  on conflict (id) do nothing;

  -- 4. Setup mock conversations (attaching circle_id avoids conversations_single_everyone_group_idx unique constraint)
  insert into public.conversations (id, type, name, circle_id)
  values
    (v_conv_a, 'group', 'Test Group A', v_circle_a),
    (v_conv_b, 'group', 'Test Group B', v_circle_b)
  on conflict (id) do nothing;

  -- 5. Setup conversation members
  insert into public.conversation_members (conversation_id, user_id)
  values
    (v_conv_a, v_user_member),
    (v_conv_a, v_user_member2),
    (v_conv_b, v_user_member),
    (v_conv_b, v_user_non_member)
  on conflict (conversation_id, user_id) do nothing;

  -- 6. Insert original seed messages using SECURITY DEFINER helper with upsert
  perform pg_temp.seed_message(v_orig_msg_id, v_conv_a, v_user_member2, 'text', 'Hello from Member Two!');
  perform pg_temp.seed_message(v_orig_msg_conv_b, v_conv_b, v_user_member, 'text', 'Secret message in Chat B');

  -- --------------------------------------------------------------------------
  -- TEST 1: Reply to a message in the same chat works
  -- --------------------------------------------------------------------------
  perform set_config('request.jwt.claim.sub', v_user_member::text, true);

  v_res := public.send_chat_message(
    p_conversation_id => v_conv_a,
    p_kind => 'text',
    p_body => 'Replying to your hello!',
    p_reply_to_message_id => v_orig_msg_id,
    p_client_message_id => v_reply_msg_id
  );

  perform pg_temp.assert(v_res->>'id' = v_reply_msg_id::text, 'Reply message was not inserted');
  perform pg_temp.assert(v_res->>'reply_to_message_id' = v_orig_msg_id::text, 'reply_to_message_id mismatch');
  perform pg_temp.assert(v_res->>'reply_sender_name' = 'Member Two', 'Quoted sender name mismatch');

  -- Verify via get_chat_messages query
  select * into v_query_row
  from public.get_chat_messages(v_conv_a, 10)
  where id = v_reply_msg_id;

  perform pg_temp.assert(v_query_row.reply_to_message_id = v_orig_msg_id, 'Query failed to return reply_to_message_id');
  perform pg_temp.assert(v_query_row.reply_body = 'Hello from Member Two!', 'Query failed to return quoted original body');
  perform pg_temp.assert(v_query_row.reply_deleted = false, 'Query should report original as not deleted');

  -- --------------------------------------------------------------------------
  -- TEST 2: Reply to a message from another chat is REJECTED
  -- --------------------------------------------------------------------------
  v_err_thrown := false;
  begin
    perform public.send_chat_message(
      p_conversation_id => v_conv_a,
      p_kind => 'text',
      p_body => 'Trying cross-chat reply',
      p_reply_to_message_id => v_orig_msg_conv_b
    );
  exception when others then
    v_err_thrown := true;
  end;
  perform pg_temp.assert(v_err_thrown, 'Cross-conversation reply should have been rejected');

  -- --------------------------------------------------------------------------
  -- TEST 3A: Non-member cannot send reply
  -- --------------------------------------------------------------------------
  perform set_config('request.jwt.claim.sub', v_user_non_member::text, true);
  v_err_thrown := false;
  begin
    perform public.send_chat_message(
      p_conversation_id => v_conv_a,
      p_kind => 'text',
      p_body => 'I am not in Chat A',
      p_reply_to_message_id => v_orig_msg_id
    );
  exception when others then
    v_err_thrown := true;
  end;
  perform pg_temp.assert(v_err_thrown, 'Non-member of conversation should be rejected');

  -- --------------------------------------------------------------------------
  -- TEST 3B: Visitor cannot send reply
  -- --------------------------------------------------------------------------
  perform set_config('request.jwt.claim.sub', v_user_visitor::text, true);
  v_err_thrown := false;
  begin
    perform public.send_chat_message(
      p_conversation_id => v_conv_a,
      p_kind => 'text',
      p_body => 'Visitor reply attempt',
      p_reply_to_message_id => v_orig_msg_id
    );
  exception when others then
    v_err_thrown := true;
  end;
  perform pg_temp.assert(v_err_thrown, 'Visitor role must be rejected');

  -- --------------------------------------------------------------------------
  -- TEST 3C: Blocked user cannot send reply
  -- --------------------------------------------------------------------------
  perform set_config('request.jwt.claim.sub', v_user_blocked::text, true);
  v_err_thrown := false;
  begin
    perform public.send_chat_message(
      p_conversation_id => v_conv_a,
      p_kind => 'text',
      p_body => 'Blocked reply attempt',
      p_reply_to_message_id => v_orig_msg_id
    );
  exception when others then
    v_err_thrown := true;
  end;
  perform pg_temp.assert(v_err_thrown, 'Blocked user must be rejected');

  -- --------------------------------------------------------------------------
  -- TEST 3D: Anonymous user cannot send reply
  -- --------------------------------------------------------------------------
  perform set_config('request.jwt.claim.sub', '', true);
  v_err_thrown := false;
  begin
    perform public.send_chat_message(
      p_conversation_id => v_conv_a,
      p_kind => 'text',
      p_body => 'Anon reply attempt',
      p_reply_to_message_id => v_orig_msg_id
    );
  exception when others then
    v_err_thrown := true;
  end;
  perform pg_temp.assert(v_err_thrown, 'Anonymous user must be rejected');

  -- --------------------------------------------------------------------------
  -- TEST 4: Deleted original message is reported as deleted
  -- --------------------------------------------------------------------------
  -- Seed the message to be deleted using SECURITY DEFINER helper with upsert
  perform pg_temp.seed_message(v_deleted_orig_id, v_conv_a, v_user_member2, 'text', 'Will be deleted soon');

  -- Member One sends a reply quoting it
  perform set_config('request.jwt.claim.sub', v_user_member::text, true);

  perform public.send_chat_message(
    p_conversation_id => v_conv_a,
    p_kind => 'text',
    p_body => 'Replying to soon-to-be-deleted message',
    p_reply_to_message_id => v_deleted_orig_id,
    p_client_message_id => v_reply_to_del_id
  );

  -- Soft delete the original message using SECURITY DEFINER helper
  perform pg_temp.soft_delete_message(v_deleted_orig_id);

  -- Query messages as Member One to inspect the quote
  select * into v_query_row
  from public.get_chat_messages(v_conv_a, 10)
  where id = v_reply_to_del_id;

  perform pg_temp.assert(v_query_row.reply_to_message_id = v_deleted_orig_id, 'reply_to_message_id was lost');
  perform pg_temp.assert(v_query_row.reply_deleted = true, 'reply_deleted must be true when original is deleted');

  raise notice 'All Swipe-to-Reply SQL verification tests passed successfully!';
end;
$$;

rollback;
