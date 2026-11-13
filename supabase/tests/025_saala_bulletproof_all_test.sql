-- Verification test for Migration 025: Bulletproof create_request for 'all' visibility

select has_function('public', 'create_request', ARRAY['bigint', 'text', 'date', 'text', 'uuid[]'], 'create_request should accept 5 parameters');

