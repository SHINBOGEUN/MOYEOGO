select
  exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.friend_notifications') and c.relkind = 'r' and c.relrowsecurity
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.friend_notification_push_attempts') and c.relkind = 'r' and c.relrowsecurity
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.friend_notifications_recipient_newest') and c.relkind = 'i'
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.friend_notifications_recipient_unread') and c.relkind = 'i'
  )
  and exists (
    select 1 from pg_catalog.pg_trigger t
    where t.tgrelid = pg_catalog.to_regclass('public.friend_requests')
      and t.tgname = 'friend_requests_record_notification' and t.tgfoid = pg_catalog.to_regprocedure('public.record_friend_notification()')
      and not t.tgisinternal and t.tgenabled in ('O', 'A')
  )
  and pg_catalog.to_regprocedure('public.record_friend_notification()') is not null
  and pg_catalog.to_regprocedure('public.mark_my_friend_notification_read(uuid)') is not null
  and pg_catalog.to_regprocedure('public.register_my_push_token(text, text)') is not null
  and pg_catalog.to_regprocedure('public.unregister_my_push_token(text)') is not null
  and pg_catalog.to_regprocedure('public.claim_friend_notification_push(uuid)') is not null
  and exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('public.friend_notifications')
      and p.polname = 'friend_notifications_read_own' and p.polcmd = 'r'
  )
  and exists (
    select 1 from pg_catalog.pg_proc p
    where p.oid = pg_catalog.to_regprocedure('public.send_friend_request(text)')
      and pg_catalog.strpos(p.prosrc, 'friend_request_rate_limited') > 0
  )
  and (
    not exists (select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime')
    or exists (
      select 1 from pg_catalog.pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'friend_notifications'
    )
  ) as applied;
