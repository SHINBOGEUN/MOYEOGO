-- 적용 시 지워진 사진 좌표와 스냅샷 사진 정보는 복구할 수 없습니다.

drop policy moyeogo_trip_photo_objects_read_active on storage.objects;
drop policy moyeogo_trip_photo_retry_upload_select on storage.objects;
drop policy moyeogo_trip_photo_upload_guard on storage.objects;
drop policy moyeogo_trip_photo_retry_upload_update on storage.objects;
drop policy moyeogo_trip_photo_cleanup_select on storage.objects;
drop policy moyeogo_trip_photo_objects_delete_active on storage.objects;

create policy moyeogo_trip_photo_objects_read_active on storage.objects for select to authenticated using (
  bucket_id = 'moyeogo-trip-photos' and exists (select 1 from public.group_members gm
    where gm.group_id::text = (storage.foldername(name))[1] and gm.user_id = (select auth.uid()) and gm.status = 'active')
  and exists (select 1 from public.group_trip_sync_photos p where p.storage_key=name and p.deleted_at is null));

create policy moyeogo_trip_photo_objects_update_owner_active
on storage.objects for update to authenticated
using (
  bucket_id = 'moyeogo-trip-photos'
  and owner_id = (select auth.uid())::text
  and cardinality(storage.foldername(name)) = 2
  and (storage.foldername(name))[2] ~ '^[A-Za-z0-9_-]{1,128}$'
  and storage.filename(name) ~ '^[A-Za-z0-9_-]{1,128}$'
  and exists (
    select 1 from public.group_members gm
    where gm.group_id::text = (storage.foldername(name))[1]
      and gm.user_id = (select auth.uid())
      and gm.status = 'active'
  )
  and not exists (
    select 1 from public.group_trip_sync_photos p
    where p.storage_key = name and p.deleted_at is not null
  )
)
with check (
  bucket_id = 'moyeogo-trip-photos'
  and owner_id = (select auth.uid())::text
  and cardinality(storage.foldername(name)) = 2
  and (storage.foldername(name))[2] ~ '^[A-Za-z0-9_-]{1,128}$'
  and storage.filename(name) ~ '^[A-Za-z0-9_-]{1,128}$'
  and exists (
    select 1 from public.group_members gm
    where gm.group_id::text = (storage.foldername(name))[1]
      and gm.user_id = (select auth.uid())
      and gm.status = 'active'
  )
  and not exists (
    select 1 from public.group_trip_sync_photos p
    where p.storage_key = name and p.deleted_at is not null
  )
);
comment on policy moyeogo_trip_photo_objects_update_owner_active on storage.objects is
  'Allows only the active owning account to replace a photo object within its exact group/trip/photo path while its photo metadata is not tombstoned.';

create policy moyeogo_trip_photo_objects_select_owner_orphan_active
on storage.objects for select to authenticated using (
  bucket_id = 'moyeogo-trip-photos'
  and owner_id = (select auth.uid())::text
  and cardinality(storage.foldername(name)) = 2
  and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[A-Za-z0-9_-]{1,128}/[A-Za-z0-9_-]{1,128}$'
  and (storage.foldername(name))[2] ~ '^[A-Za-z0-9_-]{1,128}$'
  and storage.filename(name) ~ '^[A-Za-z0-9_-]{1,128}$'
  and exists (
    select 1 from public.group_members gm
    where gm.group_id::text = (storage.foldername(name))[1]
      and gm.user_id = (select auth.uid())
      and gm.status = 'active'
  )
  and not exists (
    select 1 from public.group_trip_sync_photos p
    where p.storage_key = name
  )
);
comment on policy moyeogo_trip_photo_objects_select_owner_orphan_active on storage.objects is
  'Allows only the active owning account to select its exact unregistered photo key for upsert retry.';

create policy moyeogo_trip_photo_objects_delete_active on storage.objects
  for delete to authenticated using (
    bucket_id = 'moyeogo-trip-photos'
    and cardinality(storage.foldername(name)) = 2
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[A-Za-z0-9_-]{1,128}/[A-Za-z0-9_-]{1,128}$'
    and (storage.foldername(name))[2] ~ '^[A-Za-z0-9_-]{1,128}$'
    and storage.filename(name) ~ '^[A-Za-z0-9_-]{1,128}$'
    and exists (
      select 1
      from public.group_members gm
      join public.groups g on g.id = gm.group_id
      where gm.group_id::text = (storage.foldername(name))[1]
        and gm.user_id = (select auth.uid())
        and gm.status = 'active'
        and g.client_snapshot #>> '{group,id}' = coalesce(g.client_group_id, g.id::text)
        and exists (
          select 1
          from public.group_trip_sync_photos p
          where p.group_id = gm.group_id
            and p.trip_client_id = (storage.foldername(name))[2]
            and p.photo_client_id = storage.filename(name)
            and p.storage_key = name
            and p.deleted_at is not null
            and (
              p.added_by_user_id = (select auth.uid())
              or g.owner_user_id = (select auth.uid())
            )
        )
    )
  );
comment on policy moyeogo_trip_photo_objects_delete_active on storage.objects is
  'Allows an active uploader or group owner to delete only the exact Storage object whose photo metadata is tombstoned in the matching group; permits retry after trip snapshot removal.';

drop trigger check_trip_photo_object on public.group_trip_sync_photos;
drop trigger groups_strip_snapshot_photos on public.groups;
drop trigger local_data_migration_strip_snapshot_photos on public.local_data_migrations;

drop function public.finish_trip_photo_cleanup(text);
drop function public.claim_trip_photo_cleanup(text);
drop function public.cancel_group_trip_photo_upload(uuid, text, text);
drop function public.list_group_trip_photo_cleanup_keys(uuid, text, text);

drop view moyeogo_photo_private.cleanup_candidates;

drop function moyeogo_photo_private.strip_verified_migration_photos();
drop function moyeogo_photo_private.strip_snapshot_photos();
drop function moyeogo_photo_private.check_photo_object();
drop function moyeogo_photo_private.is_active_trip_path(text);
drop function moyeogo_photo_private.can_write_unregistered(text);
drop function moyeogo_photo_private.can_remove_tombstone(text);
drop function moyeogo_photo_private.has_trip(jsonb, text);

drop index public.group_trip_sync_photos_storage_key;
drop table moyeogo_photo_private.cancelled_uploads; -- 데이터 삭제
drop table moyeogo_photo_private.cleanup_claims; -- 데이터 삭제
drop schema moyeogo_photo_private;

notify pgrst, 'reload schema';
