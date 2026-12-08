-- groups_delete_owner 정책은 202610170001에서 제거되었습니다.
select
  exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.profiles') and c.relkind = 'r' and c.relrowsecurity
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.groups') and c.relkind = 'r' and c.relrowsecurity
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.group_members') and c.relkind = 'r' and c.relrowsecurity
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.trips') and c.relkind = 'r' and c.relrowsecurity
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.expenses') and c.relkind = 'r' and c.relrowsecurity
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.expense_participants') and c.relkind = 'r' and c.relrowsecurity
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.trip_photos') and c.relkind = 'r' and c.relrowsecurity
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.settlement_requests') and c.relkind = 'r' and c.relrowsecurity
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.transfers') and c.relkind = 'r' and c.relrowsecurity
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.group_invitations') and c.relkind = 'r' and c.relrowsecurity
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.user_devices') and c.relkind = 'r' and c.relrowsecurity
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.group_members_one_account_per_group') and c.relkind = 'i'
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.trip_photos_one_cover_per_trip') and c.relkind = 'i'
  )
  and exists (
    select 1 from pg_catalog.pg_trigger t
    where t.tgrelid = pg_catalog.to_regclass('auth.users')
      and t.tgname = 'auth_user_profile_created' and t.tgfoid = pg_catalog.to_regprocedure('public.create_profile_for_auth_user()')
      and not t.tgisinternal and t.tgenabled in ('O', 'A')
  )
  and exists (
    select 1 from pg_catalog.pg_trigger t
    where t.tgrelid = pg_catalog.to_regclass('public.groups')
      and t.tgname = 'groups_create_owner_member' and t.tgfoid = pg_catalog.to_regprocedure('public.create_group_owner_member()')
      and not t.tgisinternal and t.tgenabled in ('O', 'A')
  )
  and exists (
    select 1 from pg_catalog.pg_trigger t
    where t.tgrelid = pg_catalog.to_regclass('public.expenses')
      and t.tgname = 'expense_input_changed' and t.tgfoid = pg_catalog.to_regprocedure('public.expense_input_changed()')
      and not t.tgisinternal and t.tgenabled in ('O', 'A')
  )
  and exists (
    select 1 from pg_catalog.pg_trigger t
    where t.tgrelid = pg_catalog.to_regclass('public.expense_participants')
      and t.tgname = 'participant_input_changed' and t.tgfoid = pg_catalog.to_regprocedure('public.participant_input_changed()')
      and not t.tgisinternal and t.tgenabled in ('O', 'A')
  )
  and exists (
    select 1 from pg_catalog.pg_trigger t
    where t.tgrelid = pg_catalog.to_regclass('public.group_members')
      and t.tgname = 'member_input_changed' and t.tgfoid = pg_catalog.to_regprocedure('public.member_input_changed()')
      and not t.tgisinternal and t.tgenabled in ('O', 'A')
  )
  and pg_catalog.to_regprocedure('public.is_group_member(uuid)') is not null
  and pg_catalog.to_regprocedure('public.is_group_owner(uuid)') is not null
  and pg_catalog.to_regprocedure('public.is_trip_treasurer(uuid, uuid)') is not null
  and pg_catalog.to_regprocedure('public.create_profile_for_auth_user()') is not null
  and pg_catalog.to_regprocedure('public.create_group_owner_member()') is not null
  and pg_catalog.to_regprocedure('public.create_group_invitation(uuid, timestamptz)') is not null
  and pg_catalog.to_regprocedure('public.accept_group_invitation(text)') is not null
  and pg_catalog.to_regprocedure('public.invalidate_pending_settlement(uuid)') is not null
  and pg_catalog.to_regprocedure('public.expense_input_changed()') is not null
  and pg_catalog.to_regprocedure('public.participant_input_changed()') is not null
  and pg_catalog.to_regprocedure('public.member_input_changed()') is not null
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('public.profiles')
      and p.polname = 'profiles_read_self' and p.polcmd = 'r'
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('public.profiles')
      and p.polname = 'profiles_update_self' and p.polcmd = 'w'
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('public.groups')
      and p.polname = 'groups_read_member' and p.polcmd = 'r'
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('public.groups')
      and p.polname = 'groups_create_self' and p.polcmd = 'a'
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('public.groups')
      and p.polname = 'groups_update_owner' and p.polcmd = 'w'
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('public.group_members')
      and p.polname = 'members_read_group' and p.polcmd = 'r'
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('public.group_members')
      and p.polname = 'members_owner_insert_pending' and p.polcmd = 'a'
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('public.group_members')
      and p.polname = 'members_owner_update_unlinked' and p.polcmd = 'w'
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('public.group_members')
      and p.polname = 'members_owner_delete_unlinked' and p.polcmd = 'd'
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('public.trips')
      and p.polname = 'trips_read_group' and p.polcmd = 'r'
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('public.trips')
      and p.polname = 'trips_create_member' and p.polcmd = 'a'
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('public.trips')
      and p.polname = 'trips_update_member' and p.polcmd = 'w'
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('public.trips')
      and p.polname = 'trips_delete_owner' and p.polcmd = 'd'
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('public.expenses')
      and p.polname = 'expenses_read_group' and p.polcmd = 'r'
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('public.expenses')
      and p.polname = 'expenses_create_member' and p.polcmd = 'a'
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('public.expenses')
      and p.polname = 'expenses_change_author_or_manager' and p.polcmd = 'w'
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('public.expenses')
      and p.polname = 'expenses_delete_author_or_manager' and p.polcmd = 'd'
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('public.expense_participants')
      and p.polname = 'participants_read_group' and p.polcmd = 'r'
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('public.expense_participants')
      and p.polname = 'participants_create_group' and p.polcmd = 'a'
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('public.expense_participants')
      and p.polname = 'participants_delete_author_or_manager' and p.polcmd = 'd'
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('public.trip_photos')
      and p.polname = 'photos_read_group' and p.polcmd = 'r'
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('public.trip_photos')
      and p.polname = 'photos_create_member' and p.polcmd = 'a'
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('public.trip_photos')
      and p.polname = 'photos_delete_owner_or_uploader' and p.polcmd = 'd'
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('public.settlement_requests')
      and p.polname = 'settlement_read_group' and p.polcmd = 'r'
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('public.transfers')
      and p.polname = 'transfers_read_group' and p.polcmd = 'r'
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('public.user_devices')
      and p.polname = 'devices_read_self' and p.polcmd = 'r'
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('public.user_devices')
      and p.polname = 'devices_insert_self' and p.polcmd = 'a'
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('public.user_devices')
      and p.polname = 'devices_update_self' and p.polcmd = 'w'
  )
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('public.user_devices')
      and p.polname = 'devices_delete_self' and p.polcmd = 'd'
  ) as applied;
