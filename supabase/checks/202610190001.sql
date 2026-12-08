-- 202610220001에서 자동 시작을 시작 확인으로 전환했으며 알림 컬럼과 인덱스는 유지됩니다.
select
  exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.group_notifications_one_trip_started_per_recipient') and c.relkind = 'i'
  )
  and exists (
    select 1 from pg_catalog.pg_trigger t
    where t.tgrelid = pg_catalog.to_regclass('public.groups')
      and t.tgname = 'groups_preserve_trip_started_at' and t.tgfoid = pg_catalog.to_regprocedure('public.preserve_group_trip_started_at()')
      and not t.tgisinternal and t.tgenabled in ('O', 'A')
  )
  and pg_catalog.to_regprocedure('public.preserve_group_trip_started_at()') is not null
  and pg_catalog.to_regprocedure('public.start_due_group_trips()') is not null
  and pg_catalog.to_regprocedure('public.list_my_group_notifications()') is not null
  and exists (
    select 1 from pg_catalog.pg_attribute a
    where a.attrelid = pg_catalog.to_regclass('public.group_notifications')
      and a.attname = 'trip_client_id' and a.attnum > 0 and not a.attisdropped
  )
  and exists (
    select 1 from pg_catalog.pg_attribute a
    where a.attrelid = pg_catalog.to_regclass('public.group_notifications')
      and a.attname = 'trip_name' and a.attnum > 0 and not a.attisdropped
  )
  and exists (
    select 1 from pg_catalog.pg_attribute a
    where a.attrelid = pg_catalog.to_regclass('public.group_notifications')
      and a.attname = 'started_at' and a.attnum > 0 and not a.attisdropped
  )
  and exists (
    select 1 from pg_catalog.pg_constraint c
    where c.conrelid = pg_catalog.to_regclass('public.group_notifications')
      and c.conname = 'group_notifications_notification_type_check' and c.contype = 'c'
      and pg_catalog.strpos(pg_catalog.pg_get_constraintdef(c.oid), '''trip_started''') > 0
  ) as applied;
