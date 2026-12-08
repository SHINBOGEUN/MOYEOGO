select
  exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('public.group_trip_sync_photos')
      and p.polname = 'group_trip_sync_photos_read_active' and p.polcmd = 'r'
      and pg_catalog.strpos(pg_catalog.pg_get_expr(p.polqual, p.polrelid), 'deleted_at IS NULL') > 0
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('public.group_trip_sync_expenses')
      and p.polname = 'group_trip_sync_expenses_read_active' and p.polcmd = 'r'
      and pg_catalog.strpos(pg_catalog.pg_get_expr(p.polqual, p.polrelid), 'deleted_at IS NULL') > 0
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('storage.objects')
      and p.polname = 'moyeogo_trip_photo_objects_insert_active' and p.polcmd = 'a'
      and pg_catalog.strpos(pg_catalog.pg_get_expr(p.polwithcheck, p.polrelid), '{group,trips}') > 0
      and pg_catalog.strpos(pg_catalog.pg_get_expr(p.polwithcheck, p.polrelid), 'deleted_at IS NOT NULL') > 0
  ) as applied;
