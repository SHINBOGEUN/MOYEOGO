select
  exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.group_trip_settlement_requests') and c.relkind = 'r' and c.relrowsecurity
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.group_trip_settlement_transfers') and c.relkind = 'r' and c.relrowsecurity
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.group_trip_settlement_one_pending') and c.relkind = 'i'
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.group_trip_settlement_history') and c.relkind = 'i'
  )
  and exists (
    select 1 from pg_catalog.pg_trigger t
    where t.tgrelid = pg_catalog.to_regclass('public.group_trip_sync_expenses')
      and t.tgname = 'group_trip_settlement_expense_change' and t.tgfoid = pg_catalog.to_regprocedure('public.track_group_trip_expense_settlement_input()')
      and not t.tgisinternal and t.tgenabled in ('O', 'A')
  )
  and exists (
    select 1 from pg_catalog.pg_trigger t
    where t.tgrelid = pg_catalog.to_regclass('public.group_members')
      and t.tgname = 'group_trip_settlement_member_change' and t.tgfoid = pg_catalog.to_regprocedure('public.invalidate_group_settlements_on_member_change()')
      and not t.tgisinternal and t.tgenabled in ('O', 'A')
  )
  and exists (
    select 1 from pg_catalog.pg_trigger t
    where t.tgrelid = pg_catalog.to_regclass('public.group_trip_sync_state')
      and t.tgname = 'group_trip_settlement_reopen' and t.tgfoid = pg_catalog.to_regprocedure('public.clear_group_trip_settlement_request_on_reopen()')
      and not t.tgisinternal and t.tgenabled in ('O', 'A')
  )
  and exists (
    select 1 from pg_catalog.pg_trigger t
    where t.tgrelid = pg_catalog.to_regclass('public.group_trip_sync_state')
      and t.tgname = 'group_trip_settlement_completion_guard' and t.tgfoid = pg_catalog.to_regprocedure('public.guard_group_trip_settlement_completion()')
      and not t.tgisinternal and t.tgenabled in ('O', 'A')
  )
  and pg_catalog.to_regprocedure('public.bump_group_trip_settlement_input(uuid, text)') is not null
  and pg_catalog.to_regprocedure('public.invalidate_group_trip_settlement_request()') is not null
  and pg_catalog.to_regprocedure('public.track_group_trip_expense_settlement_input()') is not null
  and pg_catalog.to_regprocedure('public.invalidate_group_settlements_on_member_change()') is not null
  and pg_catalog.to_regprocedure('public.clear_group_trip_settlement_request_on_reopen()') is not null
  and pg_catalog.to_regprocedure('public.guard_group_trip_settlement_completion()') is not null
  and pg_catalog.to_regprocedure('public.load_group_trip_settlement_request(uuid, text)') is not null
  and pg_catalog.to_regprocedure('public.complete_group_trip_settlement_transfer(uuid, text, integer, bigint)') is not null
  and pg_catalog.to_regprocedure('public.complete_group_trip_settlement(uuid, text, bigint, bigint, uuid)') is not null
  and exists (
    select 1 from pg_catalog.pg_proc p
    where p.oid = pg_catalog.to_regprocedure('public.load_group_trip_sync_snapshot(uuid, text)')
      and pg_catalog.strpos(p.prosrc, '''inputVersion''') > 0
  )
  and exists (
    select 1 from pg_catalog.pg_proc p
    where p.oid = pg_catalog.to_regprocedure('public.request_group_trip_settlement(uuid, text, bigint, jsonb)')
      and pg_catalog.strpos(p.prosrc, 'settlement_input_version_conflict') > 0
  )
  and exists (
    select 1 from pg_catalog.pg_attribute a
    where a.attrelid = pg_catalog.to_regclass('public.group_trip_sync_state')
      and a.attname = 'input_version' and a.attnum > 0 and not a.attisdropped
      and a.atttypid = pg_catalog.to_regtype('pg_catalog.int8') and a.attnotnull
  ) as applied;
