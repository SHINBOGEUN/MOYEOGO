select
  exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.group_sync_event_audit') and c.relkind = 'r' and c.relrowsecurity
  )
  and exists (
    select 1 from pg_catalog.pg_trigger t
    where t.tgrelid = pg_catalog.to_regclass('public.group_trip_sync_expenses')
      and t.tgname = 'group_trip_expense_audit_capture' and t.tgfoid = pg_catalog.to_regprocedure('public.capture_group_trip_audit_change()')
      and not t.tgisinternal and t.tgenabled in ('O', 'A')
  )
  and exists (
    select 1 from pg_catalog.pg_trigger t
    where t.tgrelid = pg_catalog.to_regclass('public.group_trip_sync_state')
      and t.tgname = 'group_trip_settlement_audit_capture' and t.tgfoid = pg_catalog.to_regprocedure('public.capture_group_trip_audit_change()')
      and not t.tgisinternal and t.tgenabled in ('O', 'A')
  )
  and exists (
    select 1 from pg_catalog.pg_trigger t
    where t.tgrelid = pg_catalog.to_regclass('public.group_sync_events')
      and t.tgname = 'group_sync_event_private_audit' and t.tgfoid = pg_catalog.to_regprocedure('public.append_group_sync_event_audit()')
      and not t.tgisinternal and t.tgenabled in ('O', 'A')
  )
  and pg_catalog.to_regprocedure('public.capture_group_trip_audit_change()') is not null
  and pg_catalog.to_regprocedure('public.append_group_sync_event_audit()') is not null as applied;
