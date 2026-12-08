select
  exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.group_notifications_one_invitation_notice') and c.relkind = 'i'
  )
  and exists (
    select 1 from pg_catalog.pg_trigger t
    where t.tgrelid = pg_catalog.to_regclass('public.group_member_invitations')
      and t.tgname = 'group_member_invitation_record_notification' and t.tgfoid = pg_catalog.to_regprocedure('public.record_group_invitation_notification()')
      and not t.tgisinternal and t.tgenabled in ('O', 'A')
  )
  and pg_catalog.to_regprocedure('public.record_group_invitation_notification()') is not null
  and pg_catalog.to_regprocedure('public.accept_group_member_invitation(uuid)') is not null
  and pg_catalog.to_regprocedure('public.list_my_group_notifications()') is not null
  and exists (
    select 1 from pg_catalog.pg_attribute a
    where a.attrelid = pg_catalog.to_regclass('public.group_notifications')
      and a.attname = 'invitation_id' and a.attnum > 0 and not a.attisdropped
  )
  and exists (
    select 1 from pg_catalog.pg_constraint c
    where c.conrelid = pg_catalog.to_regclass('public.group_notifications')
      and c.conname = 'group_notifications_notification_type_check' and c.contype = 'c'
      and pg_catalog.strpos(pg_catalog.pg_get_constraintdef(c.oid), '''group_invitation''') > 0
  )
  and exists (
    select 1 from pg_catalog.pg_constraint c
    where c.conrelid = pg_catalog.to_regclass('public.group_notifications')
      and c.conname = 'group_notifications_notification_type_check' and c.contype = 'c'
      and pg_catalog.strpos(pg_catalog.pg_get_constraintdef(c.oid), '''invitation_accepted''') > 0
  ) as applied;
