-- ============================================================================
-- Milestone 12 Addendum: Saala Visibility-Based Multi-Chat & 1:1 DM Routing
-- Paste this entire file into Supabase Dashboard -> SQL Editor -> New query
-- (Run AFTER 015_saala.sql)
-- ============================================================================
-- Behavior enforced cleanly on the server:
-- 1. Single saala_requests row per request (zero duplicate requests).
-- 2. visibility = 'all':
--    - Visible to all active members/admins in /saala.
--    - Sends one linked 'saala_card' message (same saala_request_id) into:
--      a) Every group chat the borrower belongs to ("Everyone" + Circle chat(s)), AND
--      b) Every active non-blocked KSL member's 1:1 direct chat with the borrower.
--    - When any member lends/confirms partial amount (e.g. ₹50 on ₹100), ALL cards
--      and /saala stay synced live to ₹50 raised & ₹50 remaining via the single row.
-- 3. visibility = 'specific':
--    - NEVER posts in any group chat ("Everyone" or Circle chats).
--    - Sends 'saala_card' + payment receipts strictly inside the 1:1 direct chat(s)
--      of the selected friend(s) only.
--    - Visible in /saala ONLY to the borrower and selected friend(s) (zero admin bypass).

-- 1. DDL adjustments first (saala_requests & saala_request_recipients)

alter table public.saala_requests
  alter column conversation_id drop not null;

alter table public.saala_request_recipients
  add column if not exists conversation_id uuid references public.conversations(id) on delete set null,
  add column if not exists chat_message_id uuid references public.messages(id) on delete set null;

-- 2. Internal 1:1 Direct Conversation & Saala Receipt Helpers

create or replace function public._get_or_create_direct_internal(
  p_user_a uuid,
  p_user_b uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_key text;
  v_conv_id uuid;
begin
  if p_user_a is null or p_user_b is null or p_user_a = p_user_b then
    raise exception 'Two distinct KSL members are required for a 1:1 conversation.';
  end if;

  v_key := case
    when p_user_a::text < p_user_b::text then p_user_a::text || ':' || p_user_b::text
    else p_user_b::text || ':' || p_user_a::text
  end;

  insert into public.conversations (type, name, direct_key)
  values ('direct', null, v_key)
  on conflict (direct_key) do nothing;

  select c.id
  into v_conv_id
  from public.conversations c
  where c.direct_key = v_key;

  -- Initiator (user_a) starts read at now(); recipient (user_b) starts 1s earlier
  -- so messages inserted in the same transaction reliably increment recipient unread counts.
  insert into public.conversation_members (conversation_id, user_id, last_read_at)
  values
    (v_conv_id, p_user_a, now()),
    (v_conv_id, p_user_b, now() - interval '1 second')
  on conflict (conversation_id, user_id) do nothing;

  return v_conv_id;
end;
$$;

revoke all on function public._get_or_create_direct_internal(uuid, uuid) from public;

-- Keep external get_or_create_direct(uuid) behavior identical via internal helper
create or replace function public.get_or_create_direct(p_other_user uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  if p_other_user is null or p_other_user = v_uid then
    raise exception 'Choose another KSL member to chat with.';
  end if;

  if not exists (
    select 1
    from public.profiles pr
    where pr.id = p_other_user
      and pr.role in ('member', 'admin')
      and pr.is_blocked = false
  ) then
    raise exception 'Direct chats are only allowed between active KSL members.';
  end if;

  return public._get_or_create_direct_internal(v_uid, p_other_user);
end;
$$;

revoke all on function public.get_or_create_direct(uuid) from public;
grant execute on function public.get_or_create_direct(uuid) to authenticated;

create or replace function public._insert_saala_system_notices(
  p_request_id uuid,
  p_visibility text,
  p_group_conv_id uuid,
  p_borrower_id uuid,
  p_lender_id uuid,
  p_sender_id uuid,
  p_body text,
  p_contribution_id uuid default null,
  p_repayment_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dm_conv_id uuid;
begin
  -- Always deliver payment receipt into the private borrower <-> lender 1:1 chat
  v_dm_conv_id := public._get_or_create_direct_internal(p_borrower_id, p_lender_id);

  insert into public.messages (
    conversation_id,
    sender_id,
    kind,
    body,
    saala_request_id,
    saala_contribution_id,
    saala_repayment_id
  )
  values (
    v_dm_conv_id,
    p_sender_id,
    'system',
    p_body,
    p_request_id,
    p_contribution_id,
    p_repayment_id
  );

  -- Only public ('all') requests also post an RLS-restricted receipt in Everyone group chat.
  -- 'specific' requests NEVER touch any group chat.
  if p_visibility = 'all' and p_group_conv_id is not null and p_group_conv_id <> v_dm_conv_id then
    insert into public.messages (
      conversation_id,
      sender_id,
      kind,
      body,
      saala_request_id,
      saala_contribution_id,
      saala_repayment_id
    )
    values (
      p_group_conv_id,
      p_sender_id,
      'system',
      p_body,
      p_request_id,
      p_contribution_id,
      p_repayment_id
    );
  end if;
end;
$$;

revoke all on function public._insert_saala_system_notices(uuid, text, uuid, uuid, uuid, uuid, text, uuid, uuid) from public;

-- 3. Updated create_request:
--    - ONE row in saala_requests always (never duplicated).
--    - 'all': broadcasts linked saala_card messages to all borrower group/circle chats + every active member's 1:1 DM.
--    - 'specific': sends linked saala_card messages ONLY to selected friend(s)' 1:1 DMs (zero group chat posts).

create or replace function public.create_request(
  p_amount_paise bigint,
  p_reason text,
  p_due_date date default null,
  p_visibility text default 'all',
  p_recipient_ids uuid[] default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_reason text;
  v_visibility text;
  v_today_ist date;
  v_daily_count int;
  v_group_conv_id uuid;
  v_req_id uuid;
  v_msg_id uuid;
  v_primary_conv_id uuid := null;
  v_primary_msg_id uuid := null;
  v_rec_ids uuid[];
  v_conv_id uuid;
  v_other_id uuid;
  v_sent_convs uuid[] := array[]::uuid[];
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  if p_amount_paise is null or p_amount_paise < 100 or p_amount_paise > 100000000 then
    raise exception 'Saala amount must be between ₹1 and ₹10,00,000.';
  end if;

  v_reason := trim(coalesce(p_reason, ''));
  if char_length(v_reason) < 1 or char_length(v_reason) > 200 then
    raise exception 'Reason must be between 1 and 200 characters.';
  end if;

  v_today_ist := (now() at time zone 'Asia/Kolkata')::date;
  if p_due_date is not null and p_due_date < v_today_ist then
    raise exception 'Due date cannot be in the past.';
  end if;

  v_visibility := coalesce(nullif(trim(p_visibility), ''), 'all');
  if v_visibility not in ('all', 'specific') then
    raise exception 'Invalid visibility setting.';
  end if;

  -- Abuse limit: max 20 Saala requests per IST day per user
  select count(*)
  into v_daily_count
  from public.saala_requests sr
  where sr.borrower_id = v_uid
    and (sr.created_at at time zone 'Asia/Kolkata')::date = v_today_ist;

  if v_daily_count >= 20 then
    raise exception 'Daily limit reached: you can post at most 20 Saala requests per day.';
  end if;

  if v_visibility = 'specific' then
    select array_agg(distinct u)
    into v_rec_ids
    from unnest(coalesce(p_recipient_ids, array[]::uuid[])) as u
    where u is not null and u <> v_uid;

    if coalesce(array_length(v_rec_ids, 1), 0) < 1 then
      raise exception 'Pick at least one friend when sharing with specific friends.';
    end if;

    if array_length(v_rec_ids, 1) > 50 then
      raise exception 'You can pick at most 50 members.';
    end if;

    if exists (
      select 1
      from unnest(v_rec_ids) as uid
      where not exists (
        select 1
        from public.profiles pr
        where pr.id = uid
          and pr.role in ('member', 'admin')
          and pr.is_blocked = false
      )
    ) then
      raise exception 'Every picked friend must be an active KSL member.';
    end if;
  end if;

  if v_visibility = 'all' then
    select c.id
    into v_group_conv_id
    from public.conversations c
    where c.type = 'group'
      and c.circle_id is null
    limit 1;

    if v_group_conv_id is null then
      raise exception 'Main KSL group chat not found.';
    end if;

    v_primary_conv_id := v_group_conv_id;
  end if;

  -- Always create ONE saala_requests row (zero duplicates)
  insert into public.saala_requests (
    borrower_id,
    amount_paise,
    confirmed_paise,
    repaid_paise,
    reason,
    due_date,
    visibility,
    status,
    conversation_id
  )
  values (
    v_uid,
    p_amount_paise,
    0,
    0,
    v_reason,
    p_due_date,
    v_visibility,
    'open',
    v_primary_conv_id
  )
  returning id into v_req_id;

  if v_visibility = 'all' then
    -- Ensure caller is enrolled in main Everyone group chat
    insert into public.conversation_members (conversation_id, user_id)
    values (v_group_conv_id, v_uid)
    on conflict (conversation_id, user_id) do nothing;

    -- 1) Post linked card into every group chat borrower belongs to (Everyone + Circle group chats)
    for v_conv_id in
      select distinct c.id
      from public.conversation_members cm
      join public.conversations c on c.id = cm.conversation_id
      where cm.user_id = v_uid
        and c.type = 'group'
      order by (c.circle_id is null) desc, c.id asc
    loop
      if not (v_conv_id = any(v_sent_convs)) then
        insert into public.messages (
          conversation_id,
          sender_id,
          kind,
          saala_request_id
        )
        values (
          v_conv_id,
          v_uid,
          'saala_card',
          v_req_id
        )
        returning id into v_msg_id;

        v_sent_convs := array_append(v_sent_convs, v_conv_id);
        if v_conv_id = v_group_conv_id then
          v_primary_msg_id := v_msg_id;
        end if;
      end if;
    end loop;

    -- 2) Also send that exact same linked card to every active member's 1:1 DM with borrower
    for v_other_id in
      select pr.id
      from public.profiles pr
      where pr.id <> v_uid
        and pr.role in ('member', 'admin')
        and pr.is_blocked = false
      order by pr.id asc
    loop
      v_conv_id := public._get_or_create_direct_internal(v_uid, v_other_id);
      if not (v_conv_id = any(v_sent_convs)) then
        insert into public.messages (
          conversation_id,
          sender_id,
          kind,
          saala_request_id
        )
        values (
          v_conv_id,
          v_uid,
          'saala_card',
          v_req_id
        )
        returning id into v_msg_id;

        v_sent_convs := array_append(v_sent_convs, v_conv_id);
      end if;
    end loop;

    update public.saala_requests
    set chat_message_id = v_primary_msg_id
    where id = v_req_id;
  else
    -- 'specific': NEVER touch any group/circle chat. Send ONLY to selected friend(s)' 1:1 DMs.
    foreach v_other_id in array v_rec_ids loop
      v_conv_id := public._get_or_create_direct_internal(v_uid, v_other_id);

      insert into public.messages (
        conversation_id,
        sender_id,
        kind,
        saala_request_id
      )
      values (
        v_conv_id,
        v_uid,
        'saala_card',
        v_req_id
      )
      returning id into v_msg_id;

      insert into public.saala_request_recipients (
        request_id,
        user_id,
        conversation_id,
        chat_message_id
      )
      values (
        v_req_id,
        v_other_id,
        v_conv_id,
        v_msg_id
      )
      on conflict (request_id, user_id) do update
        set conversation_id = excluded.conversation_id,
            chat_message_id = excluded.chat_message_id;

      if array_length(v_rec_ids, 1) = 1 then
        v_primary_conv_id := v_conv_id;
        v_primary_msg_id := v_msg_id;
      end if;
    end loop;

    if v_primary_conv_id is not null then
      update public.saala_requests
      set conversation_id = v_primary_conv_id,
          chat_message_id = v_primary_msg_id
      where id = v_req_id;
    end if;
  end if;

  return v_req_id;
end;
$$;

revoke all on function public.create_request(bigint, text, date, text, uuid[]) from public;
grant execute on function public.create_request(bigint, text, date, text, uuid[]) to authenticated;

-- 4. Update payment & repayment RPCs to route system notices strictly via _insert_saala_system_notices

create or replace function public.mark_contribution_paid(
  p_request_id uuid,
  p_amount_paise bigint,
  p_method text,
  p_reference text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_req record;
  v_remaining bigint;
  v_method text;
  v_ref text;
  v_contrib_id uuid;
  v_lender_name text;
  v_borrower_name text;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  if not public.can_view_saala_request(p_request_id) then
    raise exception 'You do not have access to this Saala request.';
  end if;

  select sr.*
  into v_req
  from public.saala_requests sr
  where sr.id = p_request_id
  for update;

  if not found then
    raise exception 'Saala request not found.';
  end if;

  if v_req.borrower_id = v_uid then
    raise exception 'You cannot lend to your own Saala request.';
  end if;

  if v_req.status <> 'open' then
    raise exception 'This Saala request is no longer accepting contributions.';
  end if;

  v_remaining := v_req.amount_paise - v_req.confirmed_paise;
  if v_remaining <= 0 then
    raise exception 'This Saala request is already funded.';
  end if;

  if p_amount_paise is null or p_amount_paise < 100 then
    raise exception 'Minimum lend amount is ₹1.';
  end if;

  if p_amount_paise > v_remaining then
    raise exception 'Contribution exceeds the remaining % needed.', public._format_paise_inr(v_remaining);
  end if;

  v_method := coalesce(nullif(trim(p_method), ''), 'upi');
  if v_method not in ('upi', 'cash', 'other') then
    raise exception 'Unsupported payment method.';
  end if;

  v_ref := nullif(trim(coalesce(p_reference, '')), '');
  if v_ref is not null and char_length(v_ref) > 40 then
    raise exception 'Payment reference must be 40 characters or less.';
  end if;

  insert into public.saala_contributions (
    request_id,
    lender_id,
    amount_paise,
    method,
    reference,
    status
  )
  values (
    p_request_id,
    v_uid,
    p_amount_paise,
    v_method,
    v_ref,
    'pending'
  )
  returning id into v_contrib_id;

  select coalesce(nullif(trim(pr.display_name), ''), 'KSL Friend')
  into v_lender_name
  from public.profiles pr
  where pr.id = v_uid;

  select coalesce(nullif(trim(pr.display_name), ''), 'KSL Friend')
  into v_borrower_name
  from public.profiles pr
  where pr.id = v_req.borrower_id;

  perform public._insert_saala_system_notices(
    v_req.id,
    v_req.visibility,
    v_req.conversation_id,
    v_req.borrower_id,
    v_uid,
    v_uid,
    v_lender_name || ' paid ' || v_borrower_name || ' ' || public._format_paise_inr(p_amount_paise) || ' (waiting for confirmation)',
    v_contrib_id,
    null
  );

  return v_contrib_id;
end;
$$;

revoke all on function public.mark_contribution_paid(uuid, bigint, text, text) from public;
grant execute on function public.mark_contribution_paid(uuid, bigint, text, text) to authenticated;

create or replace function public.confirm_contribution(p_contribution_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_contrib record;
  v_req record;
  v_new_confirmed bigint;
  v_lender_name text;
  v_borrower_name text;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  select sc.*
  into v_contrib
  from public.saala_contributions sc
  where sc.id = p_contribution_id
  for update;

  if not found then
    raise exception 'Contribution not found.';
  end if;

  select sr.*
  into v_req
  from public.saala_requests sr
  where sr.id = v_contrib.request_id
  for update;

  if not found then
    raise exception 'Saala request not found.';
  end if;

  if v_req.borrower_id <> v_uid then
    raise exception 'Only the borrower can confirm this contribution.';
  end if;

  if v_contrib.status <> 'pending' then
    raise exception 'This contribution has already been resolved.';
  end if;

  if v_req.status <> 'open' then
    raise exception 'Cannot confirm contributions because this request is %.', v_req.status;
  end if;

  v_new_confirmed := v_req.confirmed_paise + v_contrib.amount_paise;
  if v_new_confirmed > v_req.amount_paise then
    raise exception 'Confirming this payment would exceed the asked amount.';
  end if;

  update public.saala_contributions
  set status = 'confirmed',
      resolved_at = now()
  where id = p_contribution_id;

  if v_new_confirmed = v_req.amount_paise then
    update public.saala_requests
    set confirmed_paise = v_new_confirmed,
        status = 'funded',
        funded_at = now()
    where id = v_req.id;

    update public.saala_contributions
    set status = 'cancelled',
        resolved_at = now()
    where request_id = v_req.id
      and status = 'pending';
  else
    update public.saala_requests
    set confirmed_paise = v_new_confirmed
    where id = v_req.id;
  end if;

  select coalesce(nullif(trim(pr.display_name), ''), 'KSL Friend')
  into v_lender_name
  from public.profiles pr
  where pr.id = v_contrib.lender_id;

  select coalesce(nullif(trim(pr.display_name), ''), 'KSL Friend')
  into v_borrower_name
  from public.profiles pr
  where pr.id = v_req.borrower_id;

  perform public._insert_saala_system_notices(
    v_req.id,
    v_req.visibility,
    v_req.conversation_id,
    v_req.borrower_id,
    v_contrib.lender_id,
    v_uid,
    v_borrower_name || ' received ' || public._format_paise_inr(v_contrib.amount_paise) || ' from ' || v_lender_name,
    v_contrib.id,
    null
  );
end;
$$;

revoke all on function public.confirm_contribution(uuid) from public;
grant execute on function public.confirm_contribution(uuid) to authenticated;

create or replace function public.mark_repayment_paid(
  p_request_id uuid,
  p_lender_id uuid,
  p_amount_paise bigint,
  p_method text,
  p_reference text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_req record;
  v_lender_confirmed bigint;
  v_lender_repaid bigint;
  v_lender_pending bigint;
  v_available bigint;
  v_method text;
  v_ref text;
  v_repay_id uuid;
  v_lender_name text;
  v_borrower_name text;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  select sr.*
  into v_req
  from public.saala_requests sr
  where sr.id = p_request_id
  for update;

  if not found then
    raise exception 'Saala request not found.';
  end if;

  if v_req.borrower_id <> v_uid then
    raise exception 'Only the borrower can record repayments on this loan.';
  end if;

  if v_req.status not in ('funded', 'repaying') then
    raise exception 'Repayments can only be sent once the request is funded or closed early.';
  end if;

  if p_lender_id is null or p_lender_id = v_uid then
    raise exception 'Choose a valid lender to repay.';
  end if;

  select coalesce(sum(sc.amount_paise), 0)::bigint
  into v_lender_confirmed
  from public.saala_contributions sc
  where sc.request_id = p_request_id
    and sc.lender_id = p_lender_id
    and sc.status = 'confirmed';

  if v_lender_confirmed <= 0 then
    raise exception 'This member has no confirmed contribution on this loan.';
  end if;

  select
    coalesce(sum(rp.amount_paise) filter (where rp.status = 'confirmed'), 0)::bigint,
    coalesce(sum(rp.amount_paise) filter (where rp.status = 'pending'), 0)::bigint
  into v_lender_repaid, v_lender_pending
  from public.saala_repayments rp
  where rp.request_id = p_request_id
    and rp.lender_id = p_lender_id;

  v_available := v_lender_confirmed - v_lender_repaid - v_lender_pending;
  if v_available <= 0 then
    raise exception 'There is no remaining unpaid balance to send to this lender right now.';
  end if;

  if p_amount_paise is null or p_amount_paise < 100 then
    raise exception 'Minimum repayment amount is ₹1.';
  end if;

  if p_amount_paise > v_available then
    raise exception 'Repayment exceeds the remaining % owed to this lender.', public._format_paise_inr(v_available);
  end if;

  v_method := coalesce(nullif(trim(p_method), ''), 'upi');
  if v_method not in ('upi', 'cash', 'other') then
    raise exception 'Unsupported payment method.';
  end if;

  v_ref := nullif(trim(coalesce(p_reference, '')), '');
  if v_ref is not null and char_length(v_ref) > 40 then
    raise exception 'Payment reference must be 40 characters or less.';
  end if;

  insert into public.saala_repayments (
    request_id,
    borrower_id,
    lender_id,
    amount_paise,
    method,
    reference,
    status
  )
  values (
    p_request_id,
    v_uid,
    p_lender_id,
    p_amount_paise,
    v_method,
    v_ref,
    'pending'
  )
  returning id into v_repay_id;

  select coalesce(nullif(trim(pr.display_name), ''), 'KSL Friend')
  into v_lender_name
  from public.profiles pr
  where pr.id = p_lender_id;

  select coalesce(nullif(trim(pr.display_name), ''), 'KSL Friend')
  into v_borrower_name
  from public.profiles pr
  where pr.id = v_uid;

  perform public._insert_saala_system_notices(
    v_req.id,
    v_req.visibility,
    v_req.conversation_id,
    v_req.borrower_id,
    p_lender_id,
    v_uid,
    v_borrower_name || ' repaid ' || v_lender_name || ' ' || public._format_paise_inr(p_amount_paise) || ' (waiting for confirmation)',
    null,
    v_repay_id
  );

  return v_repay_id;
end;
$$;

revoke all on function public.mark_repayment_paid(uuid, uuid, bigint, text, text) from public;
grant execute on function public.mark_repayment_paid(uuid, uuid, bigint, text, text) to authenticated;

create or replace function public.confirm_repayment(p_repayment_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_repay record;
  v_req record;
  v_lender_confirmed bigint;
  v_lender_repaid bigint;
  v_new_req_repaid bigint;
  v_lender_name text;
  v_borrower_name text;
begin
  v_uid := auth.uid();
  if v_uid is null or public.get_my_role() not in ('member', 'admin') then
    raise exception 'Members only.';
  end if;

  select rp.*
  into v_repay
  from public.saala_repayments rp
  where rp.id = p_repayment_id
  for update;

  if not found then
    raise exception 'Repayment record not found.';
  end if;

  if v_repay.lender_id <> v_uid then
    raise exception 'Only the lender can confirm receipt of this repayment.';
  end if;

  if v_repay.status <> 'pending' then
    raise exception 'This repayment has already been resolved.';
  end if;

  select sr.*
  into v_req
  from public.saala_requests sr
  where sr.id = v_repay.request_id
  for update;

  if not found then
    raise exception 'Saala request not found.';
  end if;

  if v_req.status not in ('funded', 'repaying') then
    raise exception 'Cannot confirm repayment because this loan is %.', v_req.status;
  end if;

  select coalesce(sum(sc.amount_paise), 0)::bigint
  into v_lender_confirmed
  from public.saala_contributions sc
  where sc.request_id = v_req.id
    and sc.lender_id = v_uid
    and sc.status = 'confirmed';

  select coalesce(sum(rp.amount_paise), 0)::bigint
  into v_lender_repaid
  from public.saala_repayments rp
  where rp.request_id = v_req.id
    and rp.lender_id = v_uid
    and rp.status = 'confirmed';

  if v_lender_repaid + v_repay.amount_paise > v_lender_confirmed then
    raise exception 'Repayment exceeds the outstanding amount owed to you.';
  end if;

  update public.saala_repayments
  set status = 'confirmed',
      resolved_at = now()
  where id = p_repayment_id;

  v_new_req_repaid := v_req.repaid_paise + v_repay.amount_paise;
  if v_new_req_repaid > v_req.confirmed_paise then
    raise exception 'Repaid total cannot exceed the confirmed raised amount.';
  end if;

  if v_new_req_repaid = v_req.confirmed_paise then
    update public.saala_requests
    set repaid_paise = v_new_req_repaid,
        status = 'closed',
        closed_at = now()
    where id = v_req.id;

    update public.saala_repayments
    set status = 'cancelled',
        resolved_at = now()
    where request_id = v_req.id
      and status = 'pending';
  else
    update public.saala_requests
    set repaid_paise = v_new_req_repaid,
        status = 'repaying'
    where id = v_req.id;
  end if;

  select coalesce(nullif(trim(pr.display_name), ''), 'KSL Friend')
  into v_lender_name
  from public.profiles pr
  where pr.id = v_repay.lender_id;

  select coalesce(nullif(trim(pr.display_name), ''), 'KSL Friend')
  into v_borrower_name
  from public.profiles pr
  where pr.id = v_repay.borrower_id;

  perform public._insert_saala_system_notices(
    v_req.id,
    v_req.visibility,
    v_req.conversation_id,
    v_req.borrower_id,
    v_repay.lender_id,
    v_uid,
    v_lender_name || ' received ' || public._format_paise_inr(v_repay.amount_paise) || ' from ' || v_borrower_name,
    null,
    v_repay.id
  );
end;
$$;

revoke all on function public.confirm_repayment(uuid) from public;
grant execute on function public.confirm_repayment(uuid) to authenticated;

