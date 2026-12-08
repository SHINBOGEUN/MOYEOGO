select
  exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.group_notification_push_attempts') and c.relkind = 'r' and c.relrowsecurity
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.group_notifications_one_settlement_request_per_recipient') and c.relkind = 'i'
  )
  and exists (
    select 1 from pg_catalog.pg_trigger t
    where t.tgrelid = pg_catalog.to_regclass('public.group_trip_settlement_transfers')
      and t.tgname = 'group_trip_settlement_request_notification' and t.tgfoid = pg_catalog.to_regprocedure('public.record_group_settlement_request_notification()')
      and not t.tgisinternal and t.tgenabled in ('O', 'A')
  )
  and pg_catalog.to_regprocedure('public.record_group_settlement_request_notification()') is not null
  and pg_catalog.to_regprocedure('public.can_read_my_settlement_notification(uuid)') is not null
  and pg_catalog.to_regprocedure('public.claim_group_notification_push(uuid)') is not null
  and case when pg_catalog.to_regtype('public.group_notifications') is not null
    then pg_catalog.to_regprocedure('public.group_notification_is_current(public.group_notifications)') is not null
    else false end
  and exists (
    select 1 from pg_catalog.pg_attribute a
    where a.attrelid = pg_catalog.to_regclass('public.group_notifications')
      and a.attname = 'settlement_request_id' and a.attnum > 0 and not a.attisdropped
  )
  and exists (
    select 1 from pg_catalog.pg_constraint c
    where c.conrelid = pg_catalog.to_regclass('public.group_notifications')
      and c.conname = 'group_notifications_notification_type_check' and c.contype = 'c'
      and pg_catalog.strpos(pg_catalog.pg_get_constraintdef(c.oid), '''settlement_requested''') > 0
  )
  and exists (
    select 1 from pg_catalog.pg_proc p
    where p.oid = pg_catalog.to_regprocedure('public.list_my_group_notifications()')
      and pg_catalog.strpos(p.prosrc, '''settlementRequestId''') > 0
      and pg_catalog.strpos(p.prosrc, 'public.group_notification_is_current(n)') > 0
  )
  and exists (
    select 1 from pg_catalog.pg_proc p
    where p.oid = pg_catalog.to_regprocedure('public.claim_friend_notification_push(uuid)')
      and pg_catalog.strpos(p.prosrc, '''deviceId''') > 0
      and pg_catalog.strpos(p.prosrc, '''lastSeenAt''') > 0
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('public.group_notifications')
      and p.polname = 'group_notifications_read_own' and p.polcmd = 'r'
      and pg_catalog.strpos(pg_catalog.pg_get_expr(p.polqual, p.polrelid), 'can_read_my_settlement_notification(') > 0
  ) as applied;
