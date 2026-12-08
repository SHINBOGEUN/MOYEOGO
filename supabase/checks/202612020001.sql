select
  exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.group_invitations_member_idx') and c.relkind = 'i'
  )
  and pg_catalog.to_regprocedure('public.create_group_invitation(uuid, text, uuid)') is not null
  and pg_catalog.to_regprocedure('public.get_usable_group_invitation(text)') is not null
  and pg_catalog.to_regprocedure('public.preview_group_invitation(text, uuid)') is not null
  and pg_catalog.to_regprocedure('public.accept_group_invitation(text, uuid)') is not null
  and pg_catalog.to_regprocedure('public.edit_group_roster(uuid, uuid, text, jsonb, text, jsonb, jsonb)') is not null
  and exists (
    select 1 from pg_catalog.pg_proc p
    where p.oid = pg_catalog.to_regprocedure('public.create_group_invitation(uuid, timestamptz)')
      and pg_catalog.strpos(p.prosrc, 'set revoked_at = clock_timestamp()') > 0
  )
  and exists (
    select 1 from pg_catalog.pg_proc p
    where p.oid = pg_catalog.to_regprocedure('public.accept_group_invitation(text)')
      and pg_catalog.strpos(p.prosrc, 'public.get_usable_group_invitation(plain_token)') > 0
  )
  and exists (
    select 1 from pg_catalog.pg_proc p
    where p.oid = pg_catalog.to_regprocedure('public.save_group_snapshot(text, text, jsonb, jsonb)')
      and pg_catalog.strpos(p.prosrc, 'cannot_remove_referenced_group_member') > 0
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('public.group_members')
      and p.polname = 'members_owner_update_unlinked' and p.polcmd = 'w'
      and pg_catalog.strpos(pg_catalog.pg_get_expr(p.polqual, p.polrelid), 'client_member_id IS NULL') > 0
      and pg_catalog.strpos(pg_catalog.pg_get_expr(p.polwithcheck, p.polrelid), 'client_member_id IS NULL') > 0
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('public.group_members')
      and p.polname = 'members_owner_delete_unlinked' and p.polcmd = 'd'
      and pg_catalog.strpos(pg_catalog.pg_get_expr(p.polqual, p.polrelid), 'client_member_id IS NULL') > 0
  ) as applied;
