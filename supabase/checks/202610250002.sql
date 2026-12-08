select
  exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.group_sync_events_group_trip_created_id') and c.relkind = 'i'
  )
  and pg_catalog.to_regprocedure('public.list_group_expense_audit(uuid, text, integer, text)') is not null as applied;
