select
  exists (
    select 1 from pg_catalog.pg_proc p
    where p.oid = pg_catalog.to_regprocedure('public.delete_group_trip(uuid, text)')
      and pg_catalog.strpos(p.prosrc, 'GROUP_TRIP_ALREADY_SETTLED') > 0
      and pg_catalog.strpos(p.prosrc, 'GROUP_TRIP_HAS_EXPENSES') > 0
  ) as applied;
