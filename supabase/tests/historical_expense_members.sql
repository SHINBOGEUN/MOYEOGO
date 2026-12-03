-- Run as administrator in a disposable database after 202612030001.
begin;

create function pg_temp.expect_error(statement text, expected text)
returns void language plpgsql as $$
begin
  execute statement;
  raise exception 'expected error %', expected;
exception when others then
  if sqlerrm <> expected then raise; end if;
end;
$$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000301', 'historical-owner@example.invalid', '{}'),
  ('00000000-0000-0000-0000-000000000302', 'historical-departed@example.invalid', '{}'),
  ('00000000-0000-0000-0000-000000000303', 'historical-sender@example.invalid', '{}');

do $$
declare
  owner_user uuid := '00000000-0000-0000-0000-000000000301';
  departed_user uuid := '00000000-0000-0000-0000-000000000302';
  sender_user uuid := '00000000-0000-0000-0000-000000000303';
  test_group_id uuid;
  input_before bigint;
  edited jsonb;
  request jsonb;
  meal jsonb := '{"title":"Meal","amount":1001,"payerId":"owner","participantIds":["sender","departed"]}';
  taxi jsonb := '{"title":"Taxi","amount":501,"payerId":"departed","participantIds":["owner"]}';
begin
  assert has_function_privilege('authenticated','public.apply_group_trip_sync_change(uuid,text,text,text,jsonb,bigint,uuid)','EXECUTE');
  assert not has_function_privilege('anon','public.apply_group_trip_sync_change(uuid,text,text,text,jsonb,bigint,uuid)','EXECUTE');
  assert has_function_privilege('authenticated','public.request_group_trip_settlement(uuid,text,bigint,jsonb)','EXECUTE');
  assert not has_function_privilege('anon','public.request_group_trip_settlement(uuid,text,bigint,jsonb)','EXECUTE');
  assert not has_table_privilege('authenticated','public.group_sync_event_audit','SELECT');

  insert into public.friend_requests(requester_user_id, addressee_user_id, status)
    values (owner_user, departed_user, 'accepted'), (owner_user, sender_user, 'accepted');
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', owner_user::text, true);
  perform public.save_group_snapshot('historical-expenses', 'Group',
    '[{"member_id":"owner","display_name":"Owner"},{"member_id":"departed","display_name":"Departed","friend_user_id":"00000000-0000-0000-0000-000000000302"},{"member_id":"sender","display_name":"Sender","friend_user_id":"00000000-0000-0000-0000-000000000303"},{"member_id":"guest","display_name":"Guest"}]',
    '{"version":1,"group":{"id":"historical-expenses","name":"Group","members":[{"id":"owner","name":"Owner"},{"id":"departed","name":"Departed"},{"id":"sender","name":"Sender"},{"id":"guest","name":"Guest"}],"trips":[]}}');
  select g.id into strict test_group_id from public.groups g where g.client_group_id='historical-expenses';
  reset role;
  update public.group_members set status='active', user_id=invited_user_id
    where group_id=test_group_id and client_member_id in ('departed','sender');
  set local role authenticated;
  perform public.create_group_trip(test_group_id,
    '{"id":"trip","name":"Trip","destination":"Jeju","detailAddress":"","dateRange":"2027. 1. 1. - 2027. 1. 2.","treasurerId":"owner","expenses":[]}');
  perform public.apply_group_trip_sync_change(test_group_id,'trip','expense.create','meal',meal,null,gen_random_uuid());
  perform public.apply_group_trip_sync_change(test_group_id,'trip','expense.create','taxi',taxi,null,gen_random_uuid());

  perform set_config('request.jwt.claim.sub', departed_user::text, true);
  perform public.leave_remote_group('historical-expenses');
  perform pg_temp.expect_error(format('select public.apply_group_trip_sync_change(%L,%L,%L,%L,%L,1,gen_random_uuid())',
    test_group_id,'trip','expense.update','taxi',taxi), 'trip_not_found_or_forbidden');
  reset role;
  -- A saved roster can differ from row order. Use a noncanonical stored participant array as imported data can have.
  update public.group_members set sort_order=10 where group_id=test_group_id and client_member_id='departed';
  update public.group_trip_sync_expenses set participant_member_client_ids=meal->'participantIds'
    where group_id=test_group_id and expense_client_id='meal';
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', owner_user::text, true);
  input_before := (public.load_group_trip_sync_snapshot(test_group_id,'trip')->>'inputVersion')::bigint;

  edited := public.apply_group_trip_sync_change(test_group_id,'trip','expense.update','meal',
    meal || '{"title":"Dinner","participantIds":["departed","sender"]}',1,gen_random_uuid());
  assert edited #> '{entity,participantIds}' = meal->'participantIds';
  edited := public.apply_group_trip_sync_change(test_group_id,'trip','expense.update','taxi',
    taxi || '{"title":"Cab"}',1,gen_random_uuid());
  assert edited #>> '{entity,payerId}' = 'departed';
  assert (public.load_group_trip_sync_snapshot(test_group_id,'trip')->>'inputVersion')::bigint = input_before;
  reset role;
  assert exists (select 1 from public.group_sync_event_audit a
    where a.event_id=(edited->>'eventId')::uuid and a.action='expense.update');
  set local role authenticated;

  perform pg_temp.expect_error(format('select public.apply_group_trip_sync_change(%L,%L,%L,%L,%L,null,gen_random_uuid())',
    test_group_id,'trip','expense.create','new-meal',meal), 'invalid_expense_member');
  perform pg_temp.expect_error(format('select public.apply_group_trip_sync_change(%L,%L,%L,%L,%L,null,gen_random_uuid())',
    test_group_id,'trip','expense.create','new-taxi',taxi), 'invalid_expense_member');
  perform pg_temp.expect_error(format('select public.apply_group_trip_sync_change(%L,%L,%L,%L,%L,2,gen_random_uuid())',
    test_group_id,'trip','expense.update','meal',meal || '{"payerId":"departed"}'), 'invalid_expense_member');

  perform public.apply_group_trip_sync_change(test_group_id,'trip','expense.update','taxi',
    taxi || '{"amount":500}',2,gen_random_uuid());
  perform pg_temp.expect_error(format('select public.request_group_trip_settlement(%L,%L,%s,%L)',
    test_group_id,'trip',input_before+1,
    '[{"fromMemberId":"sender","toMemberId":"owner","amount":500},{"fromMemberId":"departed","toMemberId":"owner","amount":1}]'),
    'invalid_settlement_request');
  perform public.apply_group_trip_sync_change(test_group_id,'trip','expense.update','taxi',
    taxi || '{"amount":502}',3,gen_random_uuid());
  perform pg_temp.expect_error(format('select public.request_group_trip_settlement(%L,%L,%s,%L)',
    test_group_id,'trip',input_before+2,
    '[{"fromMemberId":"sender","toMemberId":"owner","amount":499},{"fromMemberId":"sender","toMemberId":"departed","amount":1}]'),
    'invalid_settlement_request');
  perform public.apply_group_trip_sync_change(test_group_id,'trip','expense.update','taxi',taxi,4,gen_random_uuid());

  perform public.apply_group_trip_sync_change(test_group_id,'trip','expense.create','guest-meal',
    '{"title":"Snack","amount":1,"payerId":"owner","participantIds":["guest"]}',null,gen_random_uuid());
  perform pg_temp.expect_error(format('select public.request_group_trip_settlement(%L,%L,%s,%L)',
    test_group_id,'trip',input_before+4,
    '[{"fromMemberId":"sender","toMemberId":"owner","amount":500},{"fromMemberId":"guest","toMemberId":"owner","amount":1}]'),
    'invalid_settlement_request');
  perform public.apply_group_trip_sync_change(test_group_id,'trip','expense.delete','guest-meal','{}',1,gen_random_uuid());

  perform pg_temp.expect_error(format('select public.request_group_trip_settlement(%L,%L,%s,%L)',
    test_group_id,'trip',input_before+5,'[{"fromMemberId":"sender","toMemberId":"owner","amount":501}]'),
    'settlement_transfer_plan_mismatch');
  request := public.request_group_trip_settlement(test_group_id,'trip',input_before+5,
    '[{"fromMemberId":"sender","toMemberId":"owner","amount":500}]');
  assert request #>> '{transfers,0,amount}' = '500';
  perform pg_temp.expect_error(format('select public.complete_group_trip_settlement_transfer(%L,%L,0,%s)',
    test_group_id,'trip',input_before+5), 'settlement_transfer_forbidden');
  perform set_config('request.jwt.claim.sub', sender_user::text, true);
  assert exists (select 1 from jsonb_array_elements(public.list_my_group_notifications()) n
    where n->>'settlementRequestId'=request->>'requestId' and n->>'type'='settlement_requested');
  perform public.complete_group_trip_settlement_transfer(test_group_id,'trip',0,input_before+5);
  assert public.load_group_trip_sync_snapshot(test_group_id,'trip')->>'settledAt' is not null;
  reset role;
end;
$$;

rollback;
