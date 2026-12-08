select
  exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.group_notifications') and c.relkind = 'r' and c.relrowsecurity
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.group_notifications_recipient_created') and c.relkind = 'i'
  )
  and pg_catalog.to_regprocedure('public.list_my_group_snapshots()') is not null
  and pg_catalog.to_regprocedure('public.delete_remote_group(text)') is not null
  and pg_catalog.to_regprocedure('public.leave_remote_group(text)') is not null
  and pg_catalog.to_regprocedure('public.list_my_group_notifications()') is not null
  and not exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('public.groups') and p.polname = 'groups_delete_owner'
  ) as applied;
