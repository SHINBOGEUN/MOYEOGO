-- storage.buckets가 없는 DB에서도 false를 반환하도록 버킷 조회를 분리합니다.
select
  exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.group_trip_sync_revisions') and c.relkind = 'r' and c.relrowsecurity
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.group_trip_sync_state') and c.relkind = 'r' and c.relrowsecurity
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.group_trip_sync_photos') and c.relkind = 'r' and c.relrowsecurity
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.group_trip_sync_expenses') and c.relkind = 'r' and c.relrowsecurity
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.group_sync_events') and c.relkind = 'r' and c.relrowsecurity
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.group_sync_idempotency') and c.relkind = 'r' and c.relrowsecurity
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.group_sync_events_group_revision') and c.relkind = 'i'
  )
  and exists (
    select 1 from pg_catalog.pg_trigger t
    where t.tgrelid = pg_catalog.to_regclass('public.groups')
      and t.tgname = 'groups_guard_sync_trip_removal' and t.tgfoid = pg_catalog.to_regprocedure('public.guard_group_sync_trip_removal()')
      and not t.tgisinternal and t.tgenabled in ('O', 'A')
  )
  and pg_catalog.to_regprocedure('public.apply_group_trip_sync_change(uuid, text, text, text, jsonb, bigint, uuid)') is not null
  and pg_catalog.to_regprocedure('public.load_group_trip_sync_snapshot(uuid, text)') is not null
  and pg_catalog.to_regprocedure('public.guard_group_sync_trip_removal()') is not null
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('public.group_trip_sync_revisions')
      and p.polname = 'group_trip_sync_revisions_read_active' and p.polcmd = 'r'
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('public.group_trip_sync_state')
      and p.polname = 'group_trip_sync_state_read_active' and p.polcmd = 'r'
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('public.group_trip_sync_photos')
      and p.polname = 'group_trip_sync_photos_read_active' and p.polcmd = 'r'
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('public.group_trip_sync_expenses')
      and p.polname = 'group_trip_sync_expenses_read_active' and p.polcmd = 'r'
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('public.group_sync_events')
      and p.polname = 'group_sync_events_read_active' and p.polcmd = 'r'
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('storage.objects')
      and p.polname = 'moyeogo_trip_photo_objects_read_active' and p.polcmd = 'r'
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('storage.objects')
      and p.polname = 'moyeogo_trip_photo_objects_insert_active' and p.polcmd = 'a'
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('storage.objects')
      and p.polname = 'moyeogo_trip_photo_objects_delete_active' and p.polcmd = 'd'
  )
  and (
    not exists (select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime')
    or exists (
      select 1 from pg_catalog.pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'group_sync_events'
    )
  )
  and case when pg_catalog.to_regclass('storage.buckets') is not null then
    pg_catalog.xpath_exists('/table/row', pg_catalog.query_to_xml(
      $bucket$select 1 as present from storage.buckets
        where id = 'moyeogo-trip-photos' and name = 'moyeogo-trip-photos'
          and public is false and file_size_limit = 20971520
          and allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']$bucket$,
      false, false, ''
    ))
  else false end as applied;
