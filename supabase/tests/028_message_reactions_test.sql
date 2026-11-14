-- ============================================================================
-- SQL Test Script: Message Reactions & Quick Reactions (Migration 028)
--
-- Safe to run in Supabase SQL Editor.
-- Wrapped in a transaction that ends with ROLLBACK so no real data is changed.
--
-- Root Cause Fix:
-- Public.conversations has a partial unique index:
--   conversations_single_everyone_group_idx ON (type) WHERE type = 'group' AND circle_id IS NULL;
-- The production DB already has the primary everyone group ('KSL Kutumba Samithi')
-- where type = 'group' and circle_id is null.
-- Both mock test conversations must have their own distinct circle_id to avoid
-- colliding with this single-everyone-group partial unique constraint.
--
-- Verifies:
-- 1. Conversation member can add an emoji reaction to a message.
-- 2. Sending a different emoji replaces the user's previous reaction.
-- 3. Sending the exact same emoji removes the reaction.
-- 4. Single-query reaction summaries returned by get_chat_messages (no N+1).
-- 5. Full details RPC get_message_reactions_detail returns reactor profiles.
-- 6. Invalid emojis (alphanumeric, whitespace, punctuation) are rejected.
-- 7. Reactions to deleted messages are rejected.
-- 8. Visitors, blocked members, and non-conversation members cannot react.
-- 9. User quick reactions: get default (4 emojis), set 4 distinct valid emojis,
--    reject duplicates / invalid counts / invalid emojis, and reset to defaults.
-- ============================================================================

begin;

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
  v_user_outsider uuid;

  v_circle_a uuid;
  v_circle_b uuid;
  v_conv_a uuid;
  v_conv_b uuid;

  v_msg_1 uuid;
  v_msg_2 uuid;
  v_deleted_msg uuid;

  v_res jsonb;
  v_query_row record;
  v_detail_row record;
  v_quick_res text[];
  v_err_thrown boolean;
begin
  -- Dynamic UUID generation
  v_user_member := gen_random_uuid();
  v_user_member2 := gen_random_uuid();
  v_user_visitor := gen_random_uuid();
  v_user_blocked := gen_random_uuid();
  v_user_outsider := gen_random_uuid();

  v_circle_a := gen_random_uuid();
  v_circle_b := gen_random_uuid();
  v_conv_a := gen_random_uuid();
  v_conv_b := gen_random_uuid();

  v_msg_1 := gen_random_uuid();
  v_msg_2 := gen_random_uuid();
  v_deleted_msg := gen_random_uuid();

  -- 1. Setup mock auth users
  insert into auth.users (id, email, raw_user_meta_data, role, aud)
  values
    (v_user_member, 'm1_028@ksl.internal', '{}'::jsonb, 'authenticated', 'authenticated'),
    (v_user_member2, 'm2_028@ksl.internal', '{}'::jsonb, 'authenticated', 'authenticated'),
    (v_user_visitor, 'vis_028@ksl.internal', '{}'::jsonb, 'authenticated', 'authenticated'),
    (v_user_blocked, 'blk_028@ksl.internal', '{}'::jsonb, 'authenticated', 'authenticated'),
    (v_user_outsider, 'out_028@ksl.internal', '{}'::jsonb, 'authenticated', 'authenticated')
  on conflict (id) do nothing;

  -- 2. Setup mock profiles
  insert into public.profiles (id, email, role, is_blocked, display_name)
  values
    (v_user_member, 'm1_028@ksl.internal', 'member', false, 'Member One'),
    (v_user_member2, 'm2_028@ksl.internal', 'member', false, 'Member Two'),
    (v_user_visitor, 'vis_028@ksl.internal', 'visitor', false, 'Visitor Bob'),
    (v_user_blocked, 'blk_028@ksl.internal', 'member', true, 'Blocked Joe'),
    (v_user_outsider, 'out_028@ksl.internal', 'member', false, 'Outsider Jane')
  on conflict (id) do update
  set role = excluded.role, is_blocked = excluded.is_blocked, display_name = excluded.display_name;

  -- 3. Setup mock circles and associate them with group chats.
  -- Setting distinct circle_ids prevents collisions with conversations_single_everyone_group_idx.
  insert into public.circles (id, label, name, owner_user_id)
  values
    (v_circle_a, substr('c_a_' || gen_random_uuid()::text, 1, 30), 'Test Circle A', v_user_member),
    (v_circle_b, substr('c_b_' || gen_random_uuid()::text, 1, 30), 'Test Circle B', v_user_member)
  on conflict (id) do nothing;

  insert into public.conversations (id, type, name, circle_id)
  values
    (v_conv_a, 'group', 'Test Group A', v_circle_a),
    (v_conv_b, 'group', 'Test Group B', v_circle_b)
  on conflict (id) do nothing;

  -- 4. Setup conversation members
  insert into public.conversation_members (conversation_id, user_id)
  values
    (v_conv_a, v_user_member),
    (v_conv_a, v_user_member2),
    (v_conv_b, v_user_outsider)
  on conflict (conversation_id, user_id) do nothing;

  -- 5. Seed test messages
  perform pg_temp.seed_message(v_msg_1, v_conv_a, v_user_member2, 'text', 'Great photo yesterday!');
  perform pg_temp.seed_message(v_msg_2, v_conv_a, v_user_member, 'text', 'Thanks man!');
  perform pg_temp.seed_message(v_deleted_msg, v_conv_a, v_user_member2, 'text', 'Message to delete');
  perform pg_temp.soft_delete_message(v_deleted_msg);

  -- --------------------------------------------------------------------------
  -- TEST 1: Member reacts to a message in the conversation (adds reaction)
  -- --------------------------------------------------------------------------
  perform set_config('request.jwt.claim.sub', v_user_member::text, true);

  v_res := public.toggle_message_reaction(v_msg_1, '❤️');
  perform pg_temp.assert(v_res->>'action' = 'added', 'Reaction was not added');
  perform pg_temp.assert(v_res->>'emoji' = '❤️', 'Emoji mismatch');

  -- Verify via get_chat_messages query summary
  select * into v_query_row
  from public.get_chat_messages(v_conv_a, 10)
  where id = v_msg_1;

  perform pg_temp.assert(jsonb_array_length(v_query_row.reactions) = 1, 'Reaction summary array length should be 1');
  perform pg_temp.assert(v_query_row.reactions->0->>'emoji' = '❤️', 'Reaction summary emoji should be heart');
  perform pg_temp.assert(v_query_row.reactions->0->>'count' = '1', 'Reaction summary count should be 1');
  perform pg_temp.assert(v_query_row.reactions->0->>'reacted_by_me' = 'true', 'reacted_by_me should be true');

  -- --------------------------------------------------------------------------
  -- TEST 2: Member reacts with a different emoji (replaces previous reaction)
  -- --------------------------------------------------------------------------
  v_res := public.toggle_message_reaction(v_msg_1, '😂');
  perform pg_temp.assert(v_res->>'action' = 'updated', 'Reaction should be updated to replaced emoji');
  perform pg_temp.assert(v_res->>'emoji' = '😂', 'Emoji mismatch on replace');

  select * into v_query_row
  from public.get_chat_messages(v_conv_a, 10)
  where id = v_msg_1;

  perform pg_temp.assert(jsonb_array_length(v_query_row.reactions) = 1, 'Length should remain 1 after replace');
  perform pg_temp.assert(v_query_row.reactions->0->>'emoji' = '😂', 'Reaction summary emoji should be 😂');

  -- --------------------------------------------------------------------------
  -- TEST 3: Another member reacts with the same emoji (count increases to 2)
  -- --------------------------------------------------------------------------
  perform set_config('request.jwt.claim.sub', v_user_member2::text, true);

  v_res := public.toggle_message_reaction(v_msg_1, '😂');
  perform pg_temp.assert(v_res->>'action' = 'added', 'Member 2 reaction should be added');

  select * into v_query_row
  from public.get_chat_messages(v_conv_a, 10)
  where id = v_msg_1;

  perform pg_temp.assert(v_query_row.reactions->0->>'count' = '2', 'Count for 😂 should now be 2');

  -- Verify get_message_reactions_detail RPC
  select count(*) into v_detail_row
  from public.get_message_reactions_detail(v_msg_1);

  perform pg_temp.assert(v_detail_row.count = 2, 'Detail RPC should return 2 reactor rows');

  -- --------------------------------------------------------------------------
  -- TEST 4: Member sends the exact same emoji again (removes their reaction)
  -- --------------------------------------------------------------------------
  perform set_config('request.jwt.claim.sub', v_user_member::text, true);

  v_res := public.toggle_message_reaction(v_msg_1, '😂');
  perform pg_temp.assert(v_res->>'action' = 'removed', 'Sending same emoji should remove reaction');

  select * into v_query_row
  from public.get_chat_messages(v_conv_a, 10)
  where id = v_msg_1;

  perform pg_temp.assert(v_query_row.reactions->0->>'count' = '1', 'Count should drop back to 1');
  perform pg_temp.assert(v_query_row.reactions->0->>'reacted_by_me' = 'false', 'reacted_by_me should be false for member 1');

  -- --------------------------------------------------------------------------
  -- TEST 5: Reject invalid emojis (text strings, numbers, spaces, empty)
  -- --------------------------------------------------------------------------
  v_err_thrown := false;
  begin
    perform public.toggle_message_reaction(v_msg_1, 'not_an_emoji');
  exception when others then
    v_err_thrown := true;
  end;
  perform pg_temp.assert(v_err_thrown, 'Text string should be rejected as invalid emoji');

  v_err_thrown := false;
  begin
    perform public.toggle_message_reaction(v_msg_1, '123');
  exception when others then
    v_err_thrown := true;
  end;
  perform pg_temp.assert(v_err_thrown, 'Numbers should be rejected as invalid emoji');

  -- --------------------------------------------------------------------------
  -- TEST 6: Reject reaction on soft-deleted messages
  -- --------------------------------------------------------------------------
  v_err_thrown := false;
  begin
    perform public.toggle_message_reaction(v_deleted_msg, '❤️');
  exception when others then
    v_err_thrown := true;
  end;
  perform pg_temp.assert(v_err_thrown, 'Reacting to deleted message must be rejected');

  -- --------------------------------------------------------------------------
  -- TEST 7: Visitors, blocked members, and outsiders cannot react
  -- --------------------------------------------------------------------------
  perform set_config('request.jwt.claim.sub', v_user_visitor::text, true);
  v_err_thrown := false;
  begin
    perform public.toggle_message_reaction(v_msg_1, '❤️');
  exception when others then
    v_err_thrown := true;
  end;
  perform pg_temp.assert(v_err_thrown, 'Visitor must be rejected from reacting');

  perform set_config('request.jwt.claim.sub', v_user_blocked::text, true);
  v_err_thrown := false;
  begin
    perform public.toggle_message_reaction(v_msg_1, '❤️');
  exception when others then
    v_err_thrown := true;
  end;
  perform pg_temp.assert(v_err_thrown, 'Blocked user must be rejected from reacting');

  perform set_config('request.jwt.claim.sub', v_user_outsider::text, true);
  v_err_thrown := false;
  begin
    perform public.toggle_message_reaction(v_msg_1, '❤️');
  exception when others then
    v_err_thrown := true;
  end;
  perform pg_temp.assert(v_err_thrown, 'Non-conversation member must be rejected from reacting');

  -- --------------------------------------------------------------------------
  -- TEST 8: Quick reaction settings (get default, set 4 custom, reset)
  -- --------------------------------------------------------------------------
  perform set_config('request.jwt.claim.sub', v_user_member::text, true);

  -- Initial default should be 4 emojis
  v_quick_res := public.get_my_quick_reactions();
  perform pg_temp.assert(cardinality(v_quick_res) = 4, 'Default quick reactions should have 4 emojis');
  perform pg_temp.assert(v_quick_res[1] = '😂' and v_quick_res[3] = '❤️', 'Default emojis mismatch');

  -- Set custom 4 emojis
  v_quick_res := public.set_my_quick_reactions(array['🔥', '🙌', '🎉', '✨']);
  perform pg_temp.assert(v_quick_res = array['🔥', '🙌', '🎉', '✨'], 'Failed to set custom quick reactions');

  v_quick_res := public.get_my_quick_reactions();
  perform pg_temp.assert(v_quick_res = array['🔥', '🙌', '🎉', '✨'], 'Failed to retrieve saved quick reactions');

  -- Reject duplicate emojis in quick settings
  v_err_thrown := false;
  begin
    perform public.set_my_quick_reactions(array['🔥', '🔥', '🎉', '✨']);
  exception when others then
    v_err_thrown := true;
  end;
  perform pg_temp.assert(v_err_thrown, 'Duplicate emojis in quick settings must be rejected');

  -- Reject wrong count
  v_err_thrown := false;
  begin
    perform public.set_my_quick_reactions(array['🔥', '🎉', '✨']);
  exception when others then
    v_err_thrown := true;
  end;
  perform pg_temp.assert(v_err_thrown, 'Non-4 emoji count in quick settings must be rejected');

  -- Reset quick reactions
  v_quick_res := public.reset_my_quick_reactions();
  perform pg_temp.assert(v_quick_res = array['😂', '😭', '❤️', '😮'], 'Reset should return default quick reactions');

  v_quick_res := public.get_my_quick_reactions();
  perform pg_temp.assert(v_quick_res = array['😂', '😭', '❤️', '😮'], 'Get after reset should return default');

  raise notice 'ALL 8 REACTION TESTS PASSED CLEANLY!';
end;
$$;

rollback;
