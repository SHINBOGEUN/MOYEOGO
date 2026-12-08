select
  exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.group_notifications_recipient_unread') and c.relkind = 'i'
  )
  and pg_catalog.to_regprocedure('public.mark_my_group_notification_read(uuid)') is not null
  and exists (
    select 1 from pg_catalog.pg_attribute a
    where a.attrelid = pg_catalog.to_regclass('public.group_notifications')
      and a.attname = 'read_at' and a.attnum > 0 and not a.attisdropped
  )
  and exists (
    select 1 from pg_catalog.pg_proc p
    where p.oid = pg_catalog.to_regprocedure('public.list_my_group_notifications()')
      and pg_catalog.strpos(p.prosrc, '''readAt''') > 0
  ) as applied;
