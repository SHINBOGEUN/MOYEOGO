-- Run as a database administrator in a disposable PostgreSQL/Supabase database.
-- The Storage rows model successful uploads; no real objects or accounts are created.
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

create function pg_temp.source_payload() returns jsonb language sql immutable as $$
  select '[{
    "id":"legacy-migration-group","name":"Old group","ownerMemberId":"owner",
    "members":[{"id":"guest","name":"Guest"},{"id":"owner","name":"Owner"}],
    "trips":[{"id":"trip","name":"Trip","destination":"Seoul","detailAddress":"","dateRange":"2025. 1. 1. - 2025. 1. 2.",
      "treasurerId":"guest","startedAt":"2025-01-01T10:00:00Z","endedAt":"2025-01-02T10:00:00Z","settledAt":"2025-01-03T10:00:00Z",
      "expenses":[{"id":"expense","title":"Dinner","amount":12501,"payerId":"guest","participantIds":["owner","guest"]}],
      "photos":[{"id":"first","addedAt":"2025-01-01T12:00:00Z"},{"id":"second","addedAt":"2025-01-01T13:00:00Z","latitude":37.5,"longitude":127.0}],
      "coverPhotoId":"second"}]
  }]'::jsonb;
$$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('3da248e0-99aa-4200-856d-000000000201', 'migration-owner@example.invalid', '{}'),
  ('3da248e0-99aa-4200-856d-000000000202', 'migration-guest@example.invalid', '{"name":"Guest"}');

set local role anon;
select pg_temp.expect_error($$select public.get_local_data_migration(gen_random_uuid(), gen_random_uuid())$$, '42501');

set local role authenticated;
do $$
declare
  owner_id uuid := '3da248e0-99aa-4200-856d-000000000201';
  other_id uuid := '3da248e0-99aa-4200-856d-000000000202';
  migration_id uuid := '3da248e0-99aa-4200-856d-000000000203';
  bad_id uuid := '3da248e0-99aa-4200-856d-000000000204';
  prepared jsonb; receipt jsonb; read_group jsonb; read_trip jsonb;
  payload jsonb := pg_temp.source_payload();
  bad jsonb; first_path text; second_path text; group_db_id uuid;
begin
  perform set_config('request.jwt.claim.sub', owner_id::text, true);
  assert not has_table_privilege(current_user, 'public.local_data_migrations', 'SELECT');
  assert not has_table_privilege(current_user, 'public.local_data_migration_groups', 'INSERT');
  assert not has_table_privilege(current_user, 'public.local_data_migration_photos', 'SELECT');

  bad := jsonb_set(payload, '{0,trips,0,expenses,0,payerId}', '"missing"');
  perform pg_temp.expect_error(format('select public.prepare_local_data_migration(%L,%L,%L,true,true)',
    owner_id, bad_id, bad), 'invalid_migration_expense');
  assert public.get_local_data_migration(owner_id, bad_id) is null, 'invalid input left a request';
  perform pg_temp.expect_error(format('select public.prepare_local_data_migration(%L,%L,%L,true,false)',
    owner_id, bad_id, payload), 'invalid_migration_photo');
  bad := jsonb_set(payload, '{0,trips,0,photos,0,uri}', '"file:///secret.jpg"');
  perform pg_temp.expect_error(format('select public.prepare_local_data_migration(%L,%L,%L,true,true)',
    owner_id, bad_id, bad), 'invalid_migration_photo');

  prepared := public.prepare_local_data_migration(owner_id, migration_id, payload, true, true);
  assert prepared -> 'verified' = 'false'::jsonb and prepared -> 'storedPaths' = '[]'::jsonb;
  assert prepared = public.prepare_local_data_migration(owner_id, migration_id, payload, true, true);
  perform pg_temp.expect_error(format('select public.prepare_local_data_migration(%L,%L,%L,true,true)',
    owner_id, migration_id, jsonb_set(payload, '{0,name}', '"Changed"')), 'migration_payload_changed');
  perform pg_temp.expect_error(format('select public.prepare_local_data_migration(%L,%L,%L,true,true)',
    owner_id, bad_id, payload), 'migration_source_conflict');

  first_path := prepared #>> '{photoPaths,legacy-migration-group/trip/first}';
  second_path := prepared #>> '{photoPaths,legacy-migration-group/trip/second}';
  assert first_path is not null and second_path is not null, 'photo path mapping missing';
  group_db_id := split_part(first_path, '/', 1)::uuid;
  assert public.can_upload_local_migration_photo(first_path);
  assert not public.can_upload_local_migration_photo(group_db_id::text || '/trip/extra');
  assert public.list_my_group_snapshots() = '[]'::jsonb, 'unfinished migration leaked into group list';

  perform set_config('request.jwt.claim.sub', other_id::text, true);
  assert not public.can_upload_local_migration_photo(first_path);
  perform pg_temp.expect_error(format('insert into storage.objects(bucket_id, name) values (%L, %L)',
    'moyeogo-trip-photos', first_path), '42501');
  assert public.get_local_data_migration(other_id, migration_id) is null;
  perform pg_temp.expect_error(format('select public.finish_local_data_migration(%L,%L)', other_id, migration_id), 'migration_not_found');
  perform pg_temp.expect_error(format('select public.get_local_data_migration(%L,%L)', owner_id, migration_id), 'authentication_required');
  perform pg_temp.expect_error(format('select public.prepare_local_data_migration(%L,%L,%L,true,true)',
    other_id, migration_id, payload), 'migration_conflict');

  perform set_config('request.jwt.claim.sub', owner_id::text, true);
  perform set_config('storage.operation', 'storage.object.upload', true);
  perform pg_temp.expect_error(format('insert into storage.objects(bucket_id, name) values (%L, %L)',
    'moyeogo-trip-photos', group_db_id::text || '/trip/extra'), '42501');
  insert into storage.objects(bucket_id, name, owner_id, metadata) values
    ('moyeogo-trip-photos', first_path, owner_id::text, '{"size":120,"mimetype":"image/jpeg"}');
  assert public.get_local_data_migration(owner_id, migration_id) -> 'storedPaths' = jsonb_build_array(first_path);
  perform pg_temp.expect_error(format('select public.finish_local_data_migration(%L,%L)', owner_id, migration_id), 'migration_photos_incomplete');
  assert public.list_my_group_snapshots() = '[]'::jsonb;
  insert into storage.objects(bucket_id, name, owner_id, metadata) values
    ('moyeogo-trip-photos', second_path, owner_id::text, '{"size":240,"mimetype":"image/png"}');

  receipt := public.finish_local_data_migration(owner_id, migration_id);
  assert receipt -> 'verified' = 'true'::jsonb;
  if to_regprocedure('public.cancel_group_trip_photo_upload(uuid,text,text)') is not null then
    assert not ((public.list_my_group_snapshots() #> '{0,group,trips,0}') ? 'photos'),
      'the verified migration must keep photo metadata only in the normalized tables';
  end if;
  assert receipt = public.get_local_data_migration(owner_id, migration_id);
  assert receipt = public.finish_local_data_migration(owner_id, migration_id);
  assert receipt = public.prepare_local_data_migration(owner_id, migration_id, payload, true, true);
  assert receipt #>> '{groups,0,groupId}' = group_db_id::text;
  assert receipt #>> '{groups,0,members,0,sourceId}' = 'guest' and receipt #>> '{groups,0,members,0,memberDbId}' is not null;
  assert receipt #>> '{groups,0,trips,0,expenses,0,expenseId}' = 'expense';
  assert receipt #>> '{groups,0,trips,0,photos,second}' = second_path;
  assert not public.can_upload_local_migration_photo(first_path);
  assert jsonb_array_length(public.list_my_group_snapshots()) = 1, 'duplicate or missing group';

  read_group := public.list_my_group_snapshots() -> 0;
  read_trip := public.load_group_trip_sync_snapshot(group_db_id, 'trip');
  assert read_group -> 'memberAccounts' = jsonb_build_object('owner', owner_id);
  assert read_group #> '{group,members}' = payload #> '{0,members}';
  assert read_group #>> '{group,trips,0,treasurerId}' = 'guest';
  assert read_group #>> '{group,trips,0,startedAt}' = payload #>> '{0,trips,0,startedAt}';
  assert read_group #>> '{group,trips,0,endedAt}' = payload #>> '{0,trips,0,endedAt}';
  assert (read_trip ->> 'settledAt')::timestamptz = (payload #>> '{0,trips,0,settledAt}')::timestamptz;
  assert jsonb_strip_nulls(read_trip -> 'expenses') = read_group #> '{group,trips,0,expenses}';
  assert read_trip #>> '{expenses,0,createdByUserId}' is null, 'migration actor must not become the historical creator';
  assert read_trip #> '{expenses,0,participantIds}' = '["owner","guest"]'::jsonb;
  assert read_trip #>> '{photos,0,storageKey}' = first_path and read_trip #>> '{photos,1,storageKey}' = second_path;
  assert read_trip #>> '{photos,1,latitude}' = '37.5' and read_trip ->> 'coverPhotoId' = 'second';
  assert read_group #>> '{group,trips,0,photos,0,uri}' = '';

  perform public.edit_group_roster(group_db_id, owner_id, 'Old group', read_group #> '{group,members}', 'Renamed group',
    '[{"member_id":"guest","display_name":"Guest"},{"member_id":"owner","display_name":"Owner"}]',
    read_group #> '{group,members}');
  assert public.list_my_group_snapshots() #>> '{0,group,name}' = 'Renamed group';
  assert exists (select 1 from public.group_members gm where gm.group_id = group_db_id and gm.client_member_id = 'owner'
    and gm.user_id = owner_id and gm.role = 'owner' and gm.sort_order = 1);
  assert exists (select 1 from public.group_members gm where gm.group_id = group_db_id and gm.client_member_id = 'guest'
    and gm.role = 'member' and gm.user_id is null and gm.sort_order = 0);
  reset role;
  assert (select count(*) from public.group_sync_events e join public.group_sync_event_audit a on a.event_id = e.id
    where e.group_id = group_db_id) = 2, 'initial settlement/expense events require private audit rows';
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', other_id::text, true);
  assert not public.is_group_member(group_db_id);
  assert public.list_my_group_snapshots() = '[]'::jsonb;
  assert public.load_group_trip_sync_snapshot(group_db_id, 'trip') is null;
  assert public.get_local_data_migration(other_id, migration_id) is null;
end;
$$;

rollback;

-- Two-client test in the disposable database: use a committed fixture auth user,
-- a fresh request UUID and a source group with no trips. Begin a transaction
-- in client A as that account, call prepare then finish, and leave it open.
-- Run the two RPCs with the same arguments in client B. Its prepare waits for
-- A to commit, then B receives the same verified receipt and group UUID.
-- Confirm that the group list contains that UUID exactly once. Start another
-- transaction with a different request UUID and the same source ID, and check
-- that preparation returns migration_source_conflict.
