-- Migration 025: Bulletproof create_request for 'all' visibility & fallback group recovery
-- Ensures create_request never fails with 'Main KSL group chat not found'
-- and reliably routes 'all' Saala requests to main group chat and active members.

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

    -- Self-healing fallback if main group conversation was missing
    if v_group_conv_id is null then
      insert into public.conversations (id, type, name, direct_key)
      values ('00000000-0000-0000-0000-000000000001', 'group', 'KSL Kutumba Samithi', null)
      on conflict (id) do update set type = 'group', circle_id = null
      returning id into v_group_conv_id;
    end if;

    v_primary_conv_id := v_group_conv_id;
  end if;

  -- Always create ONE saala_requests row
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

    -- 1) Post linked card into every group chat borrower belongs to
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

