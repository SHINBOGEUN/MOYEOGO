select
  exists (
    select 1 from pg_catalog.pg_proc p
    where p.oid = pg_catalog.to_regprocedure('public.create_group_trip(uuid, jsonb)')
      and pg_catalog.strpos(p.prosrc, 'k.trip_client_id = v_trip_client_id') > 0
  ) as applied;
