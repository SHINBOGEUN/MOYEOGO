select
  exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.local_data_migrations') and c.relkind = 'r' and c.relrowsecurity
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.local_data_migration_groups') and c.relkind = 'r' and c.relrowsecurity
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.local_data_migration_photos') and c.relkind = 'r' and c.relrowsecurity
  )
  and pg_catalog.to_regprocedure('public.can_upload_local_migration_photo(text)') is not null
  and pg_catalog.to_regprocedure('public.get_local_data_migration(uuid, uuid)') is not null
  and pg_catalog.to_regprocedure('public.prepare_local_data_migration(uuid, uuid, jsonb, boolean, boolean)') is not null
  and pg_catalog.to_regprocedure('public.finish_local_data_migration(uuid, uuid)') is not null
  and exists (
    select 1 from pg_catalog.pg_proc p
    where p.oid = pg_catalog.to_regprocedure('public.save_group_snapshot(text, text, jsonb, jsonb)')
      and pg_catalog.strpos(p.prosrc, 'saved_owner_marker') > 0
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('storage.objects')
      and p.polname = 'moyeogo_trip_photo_migration_insert' and p.polcmd = 'a'
  )
  and exists (
    select 1 from pg_catalog.pg_attribute a
    where a.attrelid = pg_catalog.to_regclass('public.group_trip_sync_expenses')
      and a.attname = 'created_by_user_id' and a.attnum > 0 and not a.attisdropped
      and not a.attnotnull
  ) as applied;
