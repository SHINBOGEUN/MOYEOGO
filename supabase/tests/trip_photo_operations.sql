-- Exercises SQL permissions using fixture rows. Actual files use the Storage API.
begin;

insert into auth.users(id, email, raw_user_meta_data) values
  ('4da248e0-99aa-4200-856d-000000000301', 'photo-owner@example.invalid', '{}'),
  ('4da248e0-99aa-4200-856d-000000000302', 'photo-member@example.invalid', '{}');

do $$
declare
  owner_id uuid := '4da248e0-99aa-4200-856d-000000000301';
  member_id uuid := '4da248e0-99aa-4200-856d-000000000302';
  group_id uuid := '4da248e0-99aa-4200-856d-000000000303';
  live_key text := group_id::text || '/trip/shared';
  discard_key text := group_id::text || '/trip/discarded';
  old_key text := group_id::text || '/trip/orphan';
  payload jsonb := jsonb_build_object('storageKey', live_key, 'mimeType', 'image/jpeg',
    'sizeBytes', 42, 'latitude', 37, 'longitude', 127, 'addedAt', '2026-12-02T00:00:00Z');
begin
  insert into public.groups(id, name, owner_user_id, client_group_id, client_snapshot)
  values (group_id, 'Photo group', owner_id, 'g-photo',
    '{"version":1,"group":{"id":"g-photo","name":"Photo group","members":[],"trips":[{"id":"trip","photos":[{}],"coverPhotoId":"stale"}]}}');
  assert not (select (g.client_snapshot #> '{group,trips,0}') ? 'photos' from public.groups g where g.id = group_id);
  -- Migration 1's groups_create_owner_member trigger already added the owner; add it only if that trigger is off.
  insert into public.group_members(group_id, user_id, display_name, role, status, client_member_id)
  select group_id, owner_id, 'Owner', 'owner', 'active', 'owner'
  where not exists (select 1 from public.group_members m
    where m.group_id = '4da248e0-99aa-4200-856d-000000000303' and m.user_id = '4da248e0-99aa-4200-856d-000000000301');
  update public.group_members m set display_name = 'Owner', client_member_id = 'owner'
  where m.group_id = '4da248e0-99aa-4200-856d-000000000303' and m.user_id = '4da248e0-99aa-4200-856d-000000000301';
  insert into public.group_members(group_id, user_id, display_name, role, status, client_member_id)
  values (group_id, member_id, 'Member', 'member', 'active', 'member');
  insert into storage.objects(bucket_id, name, owner_id, metadata, updated_at)
  values ('moyeogo-trip-photos', old_key, owner_id::text, '{}', now() - interval '25 hours');

  set local role authenticated;
  perform set_config('request.jwt.claim.sub', owner_id::text, true);
  perform set_config('storage.operation', 'storage.object.upload', true);
  insert into storage.objects(bucket_id, name, owner_id, metadata)
    values ('moyeogo-trip-photos', live_key, owner_id::text, '{"mimetype":"image/jpeg","size":42}')
  on conflict (bucket_id, name) do update set metadata = excluded.metadata;
  insert into storage.objects(bucket_id, name, owner_id, metadata)
    values ('moyeogo-trip-photos', live_key, owner_id::text, '{"mimetype":"image/jpeg","size":42}')
  on conflict (bucket_id, name) do update set metadata = excluded.metadata;

  perform set_config('storage.operation', 'storage.object.get_authenticated', true);
  assert not exists (select 1 from storage.objects where name = live_key), 'unregistered file must be hidden';
  perform set_config('request.jwt.claim.sub', member_id::text, true);
  begin
    perform public.apply_group_trip_sync_change(group_id, 'trip', 'photo.upsert', 'shared', payload, null, gen_random_uuid());
    raise exception 'registered another uploader''s object';
  exception when raise_exception then
    assert sqlerrm = 'photo_object_not_found', sqlerrm;
  end;
  perform set_config('request.jwt.claim.sub', owner_id::text, true);
  perform public.apply_group_trip_sync_change(group_id, 'trip', 'photo.upsert', 'shared', payload, null, gen_random_uuid());
  perform public.apply_group_trip_sync_change(group_id, 'trip', 'photo.set_cover', 'shared', payload, 0, gen_random_uuid());
  assert public.cancel_group_trip_photo_upload(group_id, 'trip', 'shared') = 1;

  perform set_config('request.jwt.claim.sub', member_id::text, true);
  assert exists (select 1 from storage.objects where name = live_key), 'active member cannot download registered photo';
  begin
    perform public.apply_group_trip_sync_change(group_id, 'trip', 'photo.delete', 'shared', '{}', 1, gen_random_uuid());
    raise exception 'member deleted another uploader''s photo';
  exception when raise_exception then
    assert sqlerrm = 'photo_delete_forbidden', sqlerrm;
  end;
  perform set_config('request.jwt.claim.sub', owner_id::text, true);
  perform public.apply_group_trip_sync_change(group_id, 'trip', 'photo.delete', 'shared', '{}', 1, gen_random_uuid());
  assert public.load_group_trip_sync_snapshot(group_id, 'trip') -> 'coverPhotoId' = 'null'::jsonb;
  assert not exists (select 1 from storage.objects where name = live_key), 'tombstone allowed download';
  perform set_config('storage.operation', 'storage.object.sign', true);
  assert not exists (select 1 from storage.objects where name = live_key), 'tombstone allowed signing';
  perform set_config('storage.operation', 'storage.object.delete_many', true);
  assert exists (select 1 from storage.objects where name = live_key), 'uploader cannot retry file deletion';
  assert public.list_group_trip_photo_cleanup_keys(group_id, 'trip', null) = jsonb_build_array(live_key);
  perform set_config('request.jwt.claim.sub', member_id::text, true);
  assert not exists (select 1 from storage.objects where name = live_key), 'member can retry another uploader''s deletion';
  assert public.list_group_trip_photo_cleanup_keys(group_id, 'trip', null) = '[]'::jsonb;
  assert not has_function_privilege('authenticated', 'public.claim_trip_photo_cleanup(text)', 'EXECUTE');

  perform set_config('request.jwt.claim.sub', owner_id::text, true);
  perform set_config('storage.operation', 'storage.object.upload', true);
  insert into storage.objects(bucket_id, name, owner_id, metadata)
    values ('moyeogo-trip-photos', discard_key, owner_id::text, '{"mimetype":"image/jpeg","size":42}');
  assert public.cancel_group_trip_photo_upload(group_id, 'trip', 'discarded') is null;
  begin
    perform public.apply_group_trip_sync_change(group_id, 'trip', 'photo.upsert', 'discarded',
      jsonb_set(payload, '{storageKey}', to_jsonb(discard_key)), null, gen_random_uuid());
    raise exception 'cancelled draft published';
  exception when raise_exception then
    assert sqlerrm = 'photo_object_not_found', sqlerrm;
  end;

  reset role;
  assert (select latitude is null and longitude is null from public.group_trip_sync_photos where storage_key = live_key);
  assert public.claim_trip_photo_cleanup(old_key);
  assert public.claim_trip_photo_cleanup(old_key), 'a cleanup reservation must survive retries';
  assert not public.finish_trip_photo_cleanup(old_key);
  -- Simulates the Storage API removing the file; only then may the claim be released.
  perform set_config('storage.allow_delete_query', 'true', true);
  delete from storage.objects where bucket_id = 'moyeogo-trip-photos' and name = old_key;
  assert public.finish_trip_photo_cleanup(old_key), 'finished cleanup must report success';
  assert not exists (select 1 from moyeogo_photo_private.cleanup_claims where storage_key = old_key),
    'finished cleanup must release its claim';
  assert public.claim_trip_photo_cleanup(discard_key);
  assert exists (select 1 from moyeogo_photo_private.cleanup_candidates where storage_key = live_key and reason = 'tombstone');
end;
$$;

rollback;
