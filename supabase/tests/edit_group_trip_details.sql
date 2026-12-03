-- Run as administrator in a disposable database after 202612030002.
begin;

create function pg_temp.expect_trip_edit_error(
  group_id uuid, trip_id text, original jsonb, details jsonb, expected_error text
) returns void language plpgsql as $$
begin
  perform public.edit_group_trip_details(group_id, trip_id, original, details);
  raise exception 'expected error %', expected_error;
exception when others then
  if sqlerrm <> expected_error then raise; end if;
end;
$$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000311', 'trip-edit-owner@example.invalid', '{}'),
  ('00000000-0000-0000-0000-000000000312', 'trip-edit-member@example.invalid', '{}');

do $$
declare
  owner_user uuid := '00000000-0000-0000-0000-000000000311';
  member_user uuid := '00000000-0000-0000-0000-000000000312';
  test_group_id uuid := '00000000-0000-0000-0000-000000000313';
  original jsonb := '{"name":"Trip A","destination":"Seoul","detailAddress":"","dateRange":"2020. 1. 1. - 2020. 1. 2.","treasurerId":"owner"}';
  edited jsonb := '{"name":"Edited A","destination":"Busan","detailAddress":"Station","dateRange":"2020. 2. 1. - 2020. 2. 2.","treasurerId":"member"}';
  trip_b jsonb := original || '{"id":"trip-b","name":"Trip B","expenses":[]}';
  photo_key text := test_group_id::text || '/trip-a/photo';
  photo jsonb := jsonb_build_object('storageKey', photo_key, 'mimeType', 'image/jpeg',
    'sizeBytes', 42, 'addedAt', '2020-01-01T00:00:00Z');
  transfers jsonb := '[{"fromMemberId":"member","toMemberId":"owner","amount":50}]';
  stale_group jsonb;
  latest_group jsonb;
  saved_group jsonb;
  sync_before jsonb;
  request_before jsonb;
  input_version bigint;
begin
  assert has_function_privilege('authenticated', 'public.edit_group_trip_details(uuid,text,jsonb,jsonb)', 'EXECUTE');
  assert not has_function_privilege('anon', 'public.edit_group_trip_details(uuid,text,jsonb,jsonb)', 'EXECUTE');

  insert into public.groups(id, name, owner_user_id, client_group_id, client_snapshot)
    values (test_group_id, 'Trip editing', owner_user, 'trip-edit-group', jsonb_build_object('version', 1, 'group',
      jsonb_build_object('id', 'trip-edit-group', 'name', 'Trip editing',
        'members', '[{"id":"owner","name":"Owner"},{"id":"member","name":"Member"}]'::jsonb,
        'trips', jsonb_build_array((original - 'detailAddress') || '{"id":"trip-a","expenses":[]}'))));
  update public.group_members set client_member_id = 'owner'
    where group_id = test_group_id and user_id = owner_user;
  insert into public.group_members(group_id, user_id, display_name, role, status, client_member_id, sort_order)
    values (test_group_id, member_user, 'Member', 'member', 'active', 'member', 1);
  insert into storage.objects(bucket_id, name, owner_id, metadata)
    values ('moyeogo-trip-photos', photo_key, owner_user::text, '{"mimetype":"image/jpeg","size":42}');

  set local role authenticated;
  perform set_config('request.jwt.claim.sub', owner_user::text, true);
  perform public.start_group_trip(test_group_id::text, 'trip-a');
  perform set_config('moyeogo.server_trip_start', 'off', true);
  stale_group := public.list_my_group_snapshots() -> 0;
  assert jsonb_array_length(stale_group #> '{group,trips}') = 1;
  assert stale_group #>> '{group,trips,0,startedAt}' is not null;

  -- A second account creates B and adds an expense after the owner opened A's form.
  perform set_config('request.jwt.claim.sub', member_user::text, true);
  perform public.create_group_trip(test_group_id, trip_b);
  perform public.apply_group_trip_sync_change(test_group_id, 'trip-a', 'expense.create', 'expense',
    '{"title":"Meal","amount":100,"payerId":"owner","participantIds":["owner","member"]}', null, gen_random_uuid());
  perform pg_temp.expect_trip_edit_error(test_group_id, 'trip-a', original, edited, 'group_trip_not_found_or_forbidden');

  perform set_config('request.jwt.claim.sub', owner_user::text, true);
  perform public.apply_group_trip_sync_change(test_group_id, 'trip-a', 'photo.upsert', 'photo', photo, null, gen_random_uuid());
  perform public.apply_group_trip_sync_change(test_group_id, 'trip-a', 'photo.set_cover', 'photo', photo, 0, gen_random_uuid());
  sync_before := public.load_group_trip_sync_snapshot(test_group_id, 'trip-a');
  input_version := (sync_before ->> 'inputVersion')::bigint;
  request_before := public.request_group_trip_settlement(test_group_id, 'trip-a', input_version, transfers);
  latest_group := public.list_my_group_snapshots() -> 0;
  assert latest_group #> '{group,trips,1}' = trip_b;

  perform public.edit_group_trip_details(test_group_id, 'trip-a', original, edited);
  saved_group := public.list_my_group_snapshots() -> 0;
  assert saved_group = jsonb_set(latest_group, '{group,trips,0}',
    (latest_group #> '{group,trips,0}') || edited), 'save changed fields outside trip A details';
  assert public.load_group_trip_sync_snapshot(test_group_id, 'trip-a') = sync_before, 'shared trip data changed';
  assert public.load_group_trip_settlement_request(test_group_id, 'trip-a') = request_before, 'pending settlement changed';

  perform pg_temp.expect_trip_edit_error(test_group_id, 'trip-a', original, original, 'group_trip_details_conflict');
  perform pg_temp.expect_trip_edit_error(test_group_id, 'trip-a', edited,
    edited || '{"expenses":[]}', 'invalid_group_trip');
  perform pg_temp.expect_trip_edit_error(test_group_id, 'trip-a', edited,
    edited || '{"dateRange":"2020. 2. 30. - 2020. 3. 1."}', 'invalid_group_trip_date_range');
  perform pg_temp.expect_trip_edit_error(test_group_id, 'trip-a', edited,
    edited || '{"treasurerId":"unknown"}', 'invalid_group_trip_treasurer');
  assert (public.list_my_group_snapshots() -> 0) = saved_group, 'a rejected edit modified the snapshot';

  perform set_config('request.jwt.claim.sub', member_user::text, true);
  assert (public.list_my_group_snapshots() -> 0) = saved_group, 'active member sees a different group';
  perform public.complete_group_trip_settlement_transfer(test_group_id, 'trip-a', 0, input_version);
  sync_before := public.load_group_trip_sync_snapshot(test_group_id, 'trip-a');
  assert sync_before ->> 'settledAt' is not null;

  perform set_config('request.jwt.claim.sub', owner_user::text, true);
  perform public.edit_group_trip_details(test_group_id, 'trip-a', edited, edited || '{"name":"Final A"}');
  assert public.load_group_trip_sync_snapshot(test_group_id, 'trip-a') = sync_before, 'completed settlement changed';
  perform public.delete_group_trip(test_group_id, 'trip-b');
  perform pg_temp.expect_trip_edit_error(test_group_id, 'trip-b', original || '{"name":"Trip B"}',
    edited, 'group_trip_not_found_or_forbidden');
  assert jsonb_array_length(public.list_my_group_snapshots() #> '{0,group,trips}') = 1, 'deleted trip returned';
  reset role;
end;
$$;

rollback;
