select
  exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.group_member_invitations') and c.relkind = 'r' and c.relrowsecurity
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.groups_owner_client_group_id_unique') and c.relkind = 'i'
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.group_members_client_id_unique') and c.relkind = 'i'
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.group_members_invited_user') and c.relkind = 'i'
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.group_members_one_invitation_per_account') and c.relkind = 'i'
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.group_member_invites_one_pending_target') and c.relkind = 'i'
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.group_member_invites_inbox') and c.relkind = 'i'
  )
  and pg_catalog.to_regprocedure('public.save_group_snapshot(text, text, jsonb, jsonb)') is not null
  and pg_catalog.to_regprocedure('public.list_my_group_snapshots()') is not null
  and pg_catalog.to_regprocedure('public.list_my_group_invitations()') is not null
  and pg_catalog.to_regprocedure('public.accept_group_member_invitation(uuid)') is not null
  and exists (
    select 1 from pg_catalog.pg_attribute a
    where a.attrelid = pg_catalog.to_regclass('public.groups')
      and a.attname = 'client_group_id' and a.attnum > 0 and not a.attisdropped
  )
  and exists (
    select 1 from pg_catalog.pg_attribute a
    where a.attrelid = pg_catalog.to_regclass('public.groups')
      and a.attname = 'client_snapshot' and a.attnum > 0 and not a.attisdropped
  )
  and exists (
    select 1 from pg_catalog.pg_attribute a
    where a.attrelid = pg_catalog.to_regclass('public.group_members')
      and a.attname = 'client_member_id' and a.attnum > 0 and not a.attisdropped
  )
  and exists (
    select 1 from pg_catalog.pg_attribute a
    where a.attrelid = pg_catalog.to_regclass('public.group_members')
      and a.attname = 'invited_user_id' and a.attnum > 0 and not a.attisdropped
  ) as applied;
