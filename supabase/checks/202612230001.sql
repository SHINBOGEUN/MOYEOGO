-- 32번 202612230001 사후 확인 (읽기 전용). 모든 값이 true여야 합니다.
select
  exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.group_trip_photo_notes') and c.relkind = 'r' and c.relrowsecurity
  ) as notes_table_rls,
  exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.group_photo_date_editors') and c.relkind = 'r' and c.relrowsecurity
  ) as editors_table_rls,
  not pg_catalog.has_table_privilege('authenticated', 'public.group_trip_photo_notes', 'SELECT,INSERT,UPDATE,DELETE')
  and not pg_catalog.has_table_privilege('anon', 'public.group_trip_photo_notes', 'SELECT,INSERT,UPDATE,DELETE')
  and not pg_catalog.has_table_privilege('authenticated', 'public.group_photo_date_editors', 'SELECT,INSERT,UPDATE,DELETE')
  and not pg_catalog.has_table_privilege('anon', 'public.group_photo_date_editors', 'SELECT,INSERT,UPDATE,DELETE')
    as tables_closed_to_app_roles,
  exists (
    select 1 from pg_catalog.pg_trigger t
    where t.tgrelid = pg_catalog.to_regclass('public.group_trip_sync_photos')
      and t.tgname = 'group_trip_photo_note_photo_deleted'
      and t.tgfoid = pg_catalog.to_regprocedure('public.delete_group_trip_photo_note_on_photo_delete()')
      and not t.tgisinternal and t.tgenabled in ('O', 'A')
  )
  and exists (
    select 1 from pg_catalog.pg_trigger t
    where t.tgrelid = pg_catalog.to_regclass('public.group_members')
      and t.tgname = 'group_photo_date_editor_member_change'
      and t.tgfoid = pg_catalog.to_regprocedure('public.delete_group_photo_date_editor_on_member_change()')
      and not t.tgisinternal and t.tgenabled in ('O', 'A')
  ) as cleanup_triggers_enabled,
  (
    select pg_catalog.bool_and(p.prosecdef and p.proconfig @> array['search_path=""'])
    from pg_catalog.pg_proc p
    where p.oid in (
      pg_catalog.to_regprocedure('public.set_group_trip_photo_note(uuid, text, text, text, text, date, time without time zone, bigint)'),
      pg_catalog.to_regprocedure('public.set_group_photo_date_editor(uuid, uuid, boolean)'),
      pg_catalog.to_regprocedure('public.list_group_photo_date_editors(uuid)'),
      pg_catalog.to_regprocedure('public.load_group_trip_sync_snapshot(uuid, text)'),
      pg_catalog.to_regprocedure('public.group_trip_photo_note_json(uuid, text, text, uuid)')
    )
  ) and (
    select pg_catalog.count(*) = 5 from pg_catalog.pg_proc p
    where p.oid in (
      pg_catalog.to_regprocedure('public.set_group_trip_photo_note(uuid, text, text, text, text, date, time without time zone, bigint)'),
      pg_catalog.to_regprocedure('public.set_group_photo_date_editor(uuid, uuid, boolean)'),
      pg_catalog.to_regprocedure('public.list_group_photo_date_editors(uuid)'),
      pg_catalog.to_regprocedure('public.load_group_trip_sync_snapshot(uuid, text)'),
      pg_catalog.to_regprocedure('public.group_trip_photo_note_json(uuid, text, text, uuid)')
    )
  ) as functions_definer_empty_search_path,
  pg_catalog.has_function_privilege('authenticated', 'public.set_group_trip_photo_note(uuid, text, text, text, text, date, time without time zone, bigint)', 'EXECUTE')
  and pg_catalog.has_function_privilege('authenticated', 'public.set_group_photo_date_editor(uuid, uuid, boolean)', 'EXECUTE')
  and pg_catalog.has_function_privilege('authenticated', 'public.list_group_photo_date_editors(uuid)', 'EXECUTE')
  and pg_catalog.has_function_privilege('authenticated', 'public.load_group_trip_sync_snapshot(uuid, text)', 'EXECUTE')
  and not pg_catalog.has_function_privilege('anon', 'public.set_group_trip_photo_note(uuid, text, text, text, text, date, time without time zone, bigint)', 'EXECUTE')
  and not pg_catalog.has_function_privilege('anon', 'public.set_group_photo_date_editor(uuid, uuid, boolean)', 'EXECUTE')
  and not pg_catalog.has_function_privilege('anon', 'public.list_group_photo_date_editors(uuid)', 'EXECUTE')
  and not pg_catalog.has_function_privilege('anon', 'public.load_group_trip_sync_snapshot(uuid, text)', 'EXECUTE')
  and not pg_catalog.has_function_privilege('authenticated', 'public.group_trip_photo_note_json(uuid, text, text, uuid)', 'EXECUTE')
  and not pg_catalog.has_function_privilege('authenticated', 'public.delete_group_trip_photo_note_on_photo_delete()', 'EXECUTE')
  and not pg_catalog.has_function_privilege('authenticated', 'public.delete_group_photo_date_editor_on_member_change()', 'EXECUTE')
    as execute_grants,
  pg_catalog.strpos(pg_catalog.pg_get_functiondef(
    pg_catalog.to_regprocedure('public.load_group_trip_sync_snapshot(uuid, text)')), 'photoNotesSupported') > 0
  and pg_catalog.strpos(pg_catalog.pg_get_functiondef(
    pg_catalog.to_regprocedure('public.load_group_trip_sync_snapshot(uuid, text)')), 'inputVersion') > 0 as snapshot_replaced;
