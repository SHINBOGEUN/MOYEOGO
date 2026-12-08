select
  exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.group_notifications_one_trip_start_prompt_per_recipient') and c.relkind = 'i'
  )
  and exists (
    select 1 from pg_catalog.pg_trigger t
    where t.tgrelid = pg_catalog.to_regclass('public.groups')
      and t.tgname = 'groups_preserve_trip_started_at' and t.tgfoid = pg_catalog.to_regprocedure('public.preserve_group_trip_started_at()')
      and not t.tgisinternal and t.tgenabled in ('O', 'A')
  )
  and pg_catalog.to_regprocedure('public.preserve_group_trip_started_at()') is not null
  and pg_catalog.to_regprocedure('public.create_due_trip_start_prompts()') is not null
  and pg_catalog.to_regprocedure('public.start_group_trip(text, text)') is not null
  and pg_catalog.to_regprocedure('public.list_my_group_notifications()') is not null
  and exists (
    select 1 from pg_catalog.pg_proc p
    where p.oid = pg_catalog.to_regprocedure('public.start_due_group_trips()')
      and pg_catalog.strpos(p.prosrc, 'select public.create_due_trip_start_prompts()') > 0
  )
  and exists (
    select 1 from pg_catalog.pg_constraint c
    where c.conrelid = pg_catalog.to_regclass('public.group_notifications')
      and c.conname = 'group_notifications_notification_type_check' and c.contype = 'c'
      and pg_catalog.strpos(pg_catalog.pg_get_constraintdef(c.oid), '''trip_start_prompt''') > 0
  ) as applied;
