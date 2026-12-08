select
  exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.group_trip_delete_tombstones') and c.relkind = 'r' and c.relrowsecurity
  )
  and exists (
    select 1 from pg_catalog.pg_trigger t
    where t.tgrelid = pg_catalog.to_regclass('public.groups')
      and t.tgname = 'groups_filter_deleted_trips' and t.tgfoid = pg_catalog.to_regprocedure('public.filter_deleted_group_trips()')
      and not t.tgisinternal and t.tgenabled in ('O', 'A')
  )
  and pg_catalog.to_regprocedure('public.filter_deleted_group_trips()') is not null
  and exists (
    select 1 from pg_catalog.pg_proc p
    where p.oid = pg_catalog.to_regprocedure('public.delete_group_trip(uuid, text)')
      and pg_catalog.strpos(p.prosrc, 'insert into public.group_trip_delete_tombstones') > 0
  ) as applied;
