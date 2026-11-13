-- Verification check for Migration 026: Chat sorting, group info, and nicknames
select 
  table_name,
  'table exists' as status
from information_schema.tables 
where table_schema = 'public' and table_name = 'member_nicknames'
union all
select 
  routine_name,
  'function exists' as status
from information_schema.routines 
where routine_schema = 'public' and routine_name in (
  'set_member_nickname',
  'get_my_nicknames',
  'update_group_info',
  'get_my_conversations'
);


