select
  exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('moyeogo_photo_private.cleanup_claims') and c.relkind = 'r'
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('moyeogo_photo_private.cancelled_uploads') and c.relkind = 'r'
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('moyeogo_photo_private.cleanup_candidates') and c.relkind = 'v'
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.group_trip_sync_photos_storage_key') and c.relkind = 'i'
  )
  and exists (
    select 1 from pg_catalog.pg_trigger t
    where t.tgrelid = pg_catalog.to_regclass('public.group_trip_sync_photos')
      and t.tgname = 'check_trip_photo_object' and t.tgfoid = pg_catalog.to_regprocedure('moyeogo_photo_private.check_photo_object()')
      and not t.tgisinternal and t.tgenabled in ('O', 'A')
  )
  and exists (
    select 1 from pg_catalog.pg_trigger t
    where t.tgrelid = pg_catalog.to_regclass('public.groups')
      and t.tgname = 'groups_strip_snapshot_photos' and t.tgfoid = pg_catalog.to_regprocedure('moyeogo_photo_private.strip_snapshot_photos()')
      and not t.tgisinternal and t.tgenabled in ('O', 'A')
  )
  and pg_catalog.to_regprocedure('moyeogo_photo_private.has_trip(jsonb, text)') is not null
  and pg_catalog.to_regprocedure('moyeogo_photo_private.can_remove_tombstone(text)') is not null
  and pg_catalog.to_regprocedure('moyeogo_photo_private.can_write_unregistered(text)') is not null
  and pg_catalog.to_regprocedure('moyeogo_photo_private.is_active_trip_path(text)') is not null
  and pg_catalog.to_regprocedure('public.list_group_trip_photo_cleanup_keys(uuid, text, text)') is not null
  and pg_catalog.to_regprocedure('public.cancel_group_trip_photo_upload(uuid, text, text)') is not null
  and pg_catalog.to_regprocedure('moyeogo_photo_private.check_photo_object()') is not null
  and pg_catalog.to_regprocedure('moyeogo_photo_private.strip_snapshot_photos()') is not null
  and pg_catalog.to_regprocedure('moyeogo_photo_private.strip_verified_migration_photos()') is not null
  and pg_catalog.to_regprocedure('public.claim_trip_photo_cleanup(text)') is not null
  and pg_catalog.to_regprocedure('public.finish_trip_photo_cleanup(text)') is not null
  and exists (
    select 1 from pg_catalog.pg_trigger t
    where t.tgrelid = pg_catalog.to_regclass('public.local_data_migrations')
      and t.tgname = 'local_data_migration_strip_snapshot_photos' and t.tgfoid = pg_catalog.to_regprocedure('moyeogo_photo_private.strip_verified_migration_photos()')
      and not t.tgisinternal and t.tgenabled in ('O', 'A')
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('storage.objects')
      and p.polname = 'moyeogo_trip_photo_objects_read_active' and p.polcmd = 'r'
      and pg_catalog.strpos(pg_catalog.pg_get_expr(p.polqual, p.polrelid), 'object.get_authenticated') > 0
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('storage.objects')
      and p.polname = 'moyeogo_trip_photo_retry_upload_select' and p.polcmd = 'r'
      and pg_catalog.strpos(pg_catalog.pg_get_expr(p.polqual, p.polrelid), 'can_write_unregistered(') > 0
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('storage.objects')
      and p.polname = 'moyeogo_trip_photo_upload_guard' and p.polcmd = 'a'
      and not p.polpermissive and pg_catalog.strpos(pg_catalog.pg_get_expr(p.polwithcheck, p.polrelid), 'can_write_unregistered(') > 0
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('storage.objects')
      and p.polname = 'moyeogo_trip_photo_retry_upload_update' and p.polcmd = 'w'
      and pg_catalog.strpos(pg_catalog.pg_get_expr(p.polqual, p.polrelid), 'can_write_unregistered(') > 0
      and pg_catalog.strpos(pg_catalog.pg_get_expr(p.polwithcheck, p.polrelid), 'can_write_unregistered(') > 0
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('storage.objects')
      and p.polname = 'moyeogo_trip_photo_cleanup_select' and p.polcmd = 'r'
      and pg_catalog.strpos(pg_catalog.pg_get_expr(p.polqual, p.polrelid), 'can_remove_tombstone(') > 0
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('storage.objects')
      and p.polname = 'moyeogo_trip_photo_objects_delete_active' and p.polcmd = 'd'
      and pg_catalog.strpos(pg_catalog.pg_get_expr(p.polqual, p.polrelid), 'can_remove_tombstone(') > 0
  ) as applied;
