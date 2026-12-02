-- Run after the migrations (through 202612020004) in a disposable database as
-- its administrator. Assertions run as app roles; seeded rows roll back.
begin;

create function pg_temp.expect_error(statement text, expected text)
returns void language plpgsql as $$
begin
  execute statement;
  raise exception 'expected error %', expected;
exception when others then
  if sqlerrm <> expected and sqlstate <> expected then raise; end if;
end;
$$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000201', 'treasurer@example.invalid', '{}'),
  ('00000000-0000-0000-0000-000000000202', 'payer@example.invalid', '{}');
insert into public.friend_requests(requester_user_id, addressee_user_id, status) values
  ('00000000-0000-0000-0000-000000000201', '00000000-0000-0000-0000-000000000202', 'accepted');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000201', true) is not null as treasurer_session;
select public.save_group_snapshot('settle-notice-test', 'Group',
  '[{"member_id":"owner","display_name":"Owner"},{"member_id":"payer","display_name":"Payer","friend_user_id":"00000000-0000-0000-0000-000000000202"},{"member_id":"guest","display_name":"Guest"}]',
  '{"version":1,"group":{"id":"settle-notice-test","name":"Group","members":[{"id":"owner","name":"Owner"},{"id":"payer","name":"Payer"},{"id":"guest","name":"Guest"}],"trips":[]}}'
);

do $$
declare
  test_group_id uuid;
  invitation_id uuid;
  owner_id uuid := '00000000-0000-0000-0000-000000000201';
  payer_id uuid := '00000000-0000-0000-0000-000000000202';
  request_a uuid;
  request_b uuid;
  request_c uuid;
  request_d uuid;
  request_e uuid;
  notice_id uuid;
  invitation_notice_id uuid;
  accepted_notice_id uuid;
  listed jsonb;
  claimed jsonb;
  payer_token text := 'ExpoPushToken[payer_active_1234567890]';
  owner_token text := 'ExponentPushToken[owner_active_1234567890]';
begin
  select g.id into strict test_group_id from public.groups g where g.client_group_id = 'settle-notice-test';
  perform public.create_group_trip(test_group_id,
    '{"id":"settle-notice-trip","name":"Spring Trip","destination":"Jeju","detailAddress":"","dateRange":"2027. 1. 1. - 2027. 1. 2.","treasurerId":"owner","expenses":[]}');

  reset role;
  select i.id into strict invitation_id
  from public.group_member_invitations i
  join public.group_members gm on gm.id = i.group_member_id
  where gm.group_id = test_group_id and gm.client_member_id = 'payer';
  select n.id into strict invitation_notice_id from public.group_notifications n
    where n.invitation_id = invitation_id and n.notification_type = 'group_invitation';
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', payer_id::text, true);
  perform public.accept_group_member_invitation(invitation_id);

  -- Seed requests directly (as administrator) so the trigger is tested in isolation
  -- from the expense calculation, which this migration does not change.
  reset role;
  update public.profiles set notifications_enabled = true where user_id in (owner_id, payer_id);
  insert into public.user_devices(user_id, push_token, platform, disabled_at) values
    (payer_id, payer_token, 'ios', null),
    (payer_id, 'ExpoPushToken[disabled_1234567890123]', 'android', now()),
    (payer_id, 'invalid-token', 'android', null),
    (owner_id, owner_token, 'android', null);
  select n.id into strict accepted_notice_id from public.group_notifications n
    where n.invitation_id = invitation_id and n.notification_type = 'invitation_accepted';

  set local role service_role;
  assert public.claim_group_notification_push(invitation_notice_id) -> 'tokens' = '[]'::jsonb,
    'accepted invitations must not be pushed';
  claimed := public.claim_group_notification_push(accepted_notice_id);
  assert claimed ->> 'type' = 'invitation_accepted' and claimed #>> '{tokens,0,token}' = owner_token,
    'acceptance should reach the owner';
  assert public.claim_group_notification_push(accepted_notice_id) is null, 'acceptance may be claimed only once';
  reset role;

  insert into public.group_trip_settlement_requests(group_id, trip_client_id, requested_by, input_version)
    values (test_group_id, 'settle-notice-trip', owner_id, 0) returning id into request_a;
  insert into public.group_trip_settlement_transfers(request_id, transfer_index, from_member_id, to_member_id, amount_krw) values
    (request_a, 0, 'payer', 'owner', 1000),
    (request_a, 1, 'payer', 'owner', 500),
    (request_a, 2, 'owner', 'payer', 100),
    (request_a, 3, 'guest', 'owner', 100);

  assert (select count(*) from public.group_notifications n
    where n.settlement_request_id = request_a and n.notification_type = 'settlement_requested') = 1,
    'payer must receive exactly one notice per request';
  assert not exists (select 1 from public.group_notifications n
    where n.settlement_request_id = request_a and n.recipient_user_id = owner_id),
    'treasurer must not be notified of their own request';
  select n.id into strict notice_id from public.group_notifications n
    where n.settlement_request_id = request_a and n.recipient_user_id = payer_id;
  assert exists (select 1 from public.group_notifications n where n.id = notice_id
    and n.member_client_id = 'owner' and n.member_name = 'Owner' and n.trip_name = 'Spring Trip'
    and n.trip_client_id = 'settle-notice-trip' and n.group_client_id = 'settle-notice-test'),
    'notice fields must name the requesting treasurer and the trip';

  set local role authenticated;
  perform set_config('request.jwt.claim.sub', payer_id::text, true);
  listed := public.list_my_group_notifications();
  assert exists (select 1 from jsonb_array_elements(listed) item
    where item ->> 'type' = 'settlement_requested' and item ->> 'settlementRequestId' = request_a::text
      and item ->> 'groupDbId' = test_group_id::text and item ->> 'tripId' = 'settle-notice-trip'),
    'pending request notice must be listed with its IDs';
  assert exists (select 1 from public.group_notifications where id = notice_id), 'recipient must see their row under RLS';
  assert not exists (select 1 from jsonb_array_elements(listed) item
    where item ->> 'id' = notice_id::text and item ?| array['amount', 'amountKrw', 'transfers']),
    'notification list must not contain amounts or transfers';
  perform pg_temp.expect_error(format('select public.claim_group_notification_push(%L)', notice_id), '42501');
  perform set_config('request.jwt.claim.sub', owner_id::text, true);
  assert not public.can_read_my_settlement_notification(notice_id), 'policy helper must not reveal another recipient row';
  assert not exists (select 1 from public.group_notifications where id = notice_id), 'direct reads must isolate recipients';
  assert not exists (select 1 from jsonb_array_elements(public.list_my_group_notifications()) item
    where item ->> 'id' = notice_id::text), 'notification list must isolate recipients';

  reset role;
  set local role service_role;
  claimed := public.claim_group_notification_push(notice_id);
  assert claimed ->> 'type' = 'settlement_requested' and claimed ->> 'settlementRequestId' = request_a::text,
    'first claim must return the notice';
  assert jsonb_array_length(claimed -> 'tokens') = 1 and claimed #>> '{tokens,0,token}' = payer_token,
    'claim must contain only the recipient active valid token';
  assert claimed #>> '{tokens,0,deviceId}' is not null and claimed #>> '{tokens,0,lastSeenAt}' is not null,
    'claim must identify the registration that may later be disabled';
  assert not (claimed ?| array['amount', 'amountKrw', 'transfers']), 'claim must not expose amounts';
  assert public.claim_group_notification_push(notice_id) is null, 'second claim must return null';

  -- Invalidated requests disappear from the list and are not pushed.
  reset role;
  update public.group_trip_settlement_requests set status = 'invalidated' where id = request_a;
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', payer_id::text, true);
  assert not exists (select 1 from jsonb_array_elements(public.list_my_group_notifications()) item
    where item ->> 'settlementRequestId' = request_a::text), 'invalidated request notice is still listed';
  assert not exists (select 1 from public.group_notifications where id = notice_id), 'invalidated row is visible via RLS';

  -- An opted-out recipient still has an actionable inbox row, but no push.
  reset role;
  insert into public.group_trip_settlement_requests(group_id, trip_client_id, requested_by, input_version)
    values (test_group_id, 'settle-notice-trip', owner_id, 0) returning id into request_b;
  insert into public.group_trip_settlement_transfers(request_id, transfer_index, from_member_id, to_member_id, amount_krw)
    values (request_b, 0, 'payer', 'owner', 1000);
  select n.id into strict notice_id from public.group_notifications n
    where n.settlement_request_id = request_b and n.recipient_user_id = payer_id;
  update public.profiles set notifications_enabled = false where user_id = payer_id;
  set local role service_role;
  claimed := public.claim_group_notification_push(notice_id);
  assert claimed -> 'tokens' = '[]'::jsonb, 'recipient opted out of push';
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', payer_id::text, true);
  assert exists (select 1 from jsonb_array_elements(public.list_my_group_notifications()) item
    where item ->> 'settlementRequestId' = request_b::text), 'push opt-out must preserve in-app notices';
  reset role;
  update public.group_trip_settlement_requests set status = 'invalidated' where id = request_b;
  update public.profiles set notifications_enabled = true where user_id = payer_id;

  -- The claim can be delayed until after the request is completed.
  insert into public.group_trip_settlement_requests(group_id, trip_client_id, requested_by, input_version)
    values (test_group_id, 'settle-notice-trip', owner_id, 0) returning id into request_c;
  insert into public.group_trip_settlement_transfers(request_id, transfer_index, from_member_id, to_member_id, amount_krw)
    values (request_c, 0, 'payer', 'owner', 1000);
  select n.id into strict notice_id from public.group_notifications n
    where n.settlement_request_id = request_c and n.recipient_user_id = payer_id;
  update public.group_trip_settlement_requests set status = 'completed', completed_at = clock_timestamp() where id = request_c;
  set local role service_role;
  assert public.claim_group_notification_push(notice_id) -> 'tokens' = '[]'::jsonb, 'completed request notice must not be pushed';
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', payer_id::text, true);
  assert not exists (select 1 from jsonb_array_elements(public.list_my_group_notifications()) item
    where item ->> 'settlementRequestId' = request_c::text), 'completed request notice is still listed';

  -- Confirming the payer's own transfer hides the notice even if others owe.
  reset role;
  insert into public.group_trip_settlement_requests(group_id, trip_client_id, requested_by, input_version)
    values (test_group_id, 'settle-notice-trip', owner_id, 0) returning id into request_d;
  insert into public.group_trip_settlement_transfers(request_id, transfer_index, from_member_id, to_member_id, amount_krw)
    values (request_d, 0, 'payer', 'owner', 1000), (request_d, 1, 'guest', 'owner', 1000);
  select n.id into strict notice_id from public.group_notifications n
    where n.settlement_request_id = request_d and n.recipient_user_id = payer_id;
  update public.group_trip_settlement_transfers set completed_at = clock_timestamp(), completed_by = payer_id
    where request_id = request_d and from_member_id = 'payer';
  set local role service_role;
  assert public.claim_group_notification_push(notice_id) -> 'tokens' = '[]'::jsonb, 'confirmed payer must not receive push';
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', payer_id::text, true);
  assert not exists (select 1 from jsonb_array_elements(public.list_my_group_notifications()) item
    where item ->> 'settlementRequestId' = request_d::text), 'fully confirmed transfers still listed';

  perform set_config('request.jwt.claim.sub', owner_id::text, true);
  assert not exists (select 1 from jsonb_array_elements(public.list_my_group_notifications()) item
    where item ->> 'type' = 'settlement_requested'), 'treasurer sees a settlement request notice';

  reset role;
  update public.group_trip_settlement_requests set status = 'invalidated' where id = request_d;
  insert into public.group_trip_settlement_requests(group_id, trip_client_id, requested_by, input_version)
    values (test_group_id, 'settle-notice-trip', owner_id, 0) returning id into request_e;
  insert into public.group_trip_settlement_transfers(request_id, transfer_index, from_member_id, to_member_id, amount_krw)
    values (request_e, 0, 'payer', 'owner', 1000);
  select n.id into strict notice_id from public.group_notifications n
    where n.settlement_request_id = request_e and n.recipient_user_id = payer_id;
  update public.group_trip_settlement_requests set status = 'invalidated' where id = request_e;
  set local role service_role;
  assert public.claim_group_notification_push(notice_id) -> 'tokens' = '[]'::jsonb, 'invalidated request notice must not be pushed';
end;
$$;

rollback;
