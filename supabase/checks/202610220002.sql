select
  exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.group_trip_creation_keys') and c.relkind = 'r' and c.relrowsecurity
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.group_notifications_one_trip_created_per_recipient') and c.relkind = 'i'
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.group_trip_creation_keys_trip_id_unique') and c.relkind = 'i'
  )
  and pg_catalog.to_regprocedure('public.create_group_trip(uuid, jsonb)') is not null
  and exists (
    select 1 from pg_catalog.pg_proc p
    where p.oid = pg_catalog.to_regprocedure('public.list_my_group_snapshots()')
      and pg_catalog.strpos(p.prosrc, '''groupDbId''') > 0
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('public.group_notifications')
      and p.polname = 'group_notifications_read_own' and p.polcmd = 'r'
  )
  and exists (
    select 1 from pg_catalog.pg_constraint c
    where c.conrelid = pg_catalog.to_regclass('public.group_notifications')
      and c.conname = 'group_notifications_notification_type_check' and c.contype = 'c'
      and pg_catalog.strpos(pg_catalog.pg_get_constraintdef(c.oid), '''trip_created''') > 0
  )
  and (
    not exists (select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime')
    or exists (
      select 1 from pg_catalog.pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'group_notifications'
    )
  ) as applied;
