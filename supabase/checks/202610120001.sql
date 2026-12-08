select
  exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.friend_requests') and c.relkind = 'r' and c.relrowsecurity
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.profiles_nickname_unique_ci') and c.relkind = 'i'
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.profiles_friend_code_unique') and c.relkind = 'i'
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.friend_requests_one_pending_pair') and c.relkind = 'i'
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.friend_requests_one_accepted_pair') and c.relkind = 'i'
  )
  and exists (
    select 1 from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('public.friend_requests_addressee_status') and c.relkind = 'i'
  )
  and exists (
    select 1 from pg_catalog.pg_trigger t
    where t.tgrelid = pg_catalog.to_regclass('public.profiles')
      and t.tgname = 'profiles_assign_friend_code' and t.tgfoid = pg_catalog.to_regprocedure('public.assign_profile_friend_code()')
      and not t.tgisinternal and t.tgenabled in ('O', 'A')
  )
  and pg_catalog.to_regprocedure('public.assign_profile_friend_code()') is not null
  and pg_catalog.to_regprocedure('public.get_my_social_data()') is not null
  and pg_catalog.to_regprocedure('public.save_my_profile(text, boolean)') is not null
  and pg_catalog.to_regprocedure('public.lookup_friend_by_code(text)') is not null
  and pg_catalog.to_regprocedure('public.send_friend_request(text)') is not null
  and pg_catalog.to_regprocedure('public.respond_to_friend_request(uuid, boolean)') is not null
  and exists (
    select 1 from pg_catalog.pg_attribute a
    where a.attrelid = pg_catalog.to_regclass('public.profiles')
      and a.attname = 'nickname' and a.attnum > 0 and not a.attisdropped
  )
  and exists (
    select 1 from pg_catalog.pg_attribute a
    where a.attrelid = pg_catalog.to_regclass('public.profiles')
      and a.attname = 'friend_code' and a.attnum > 0 and not a.attisdropped
  )
  and exists (
    select 1 from pg_catalog.pg_attribute a
    where a.attrelid = pg_catalog.to_regclass('public.profiles')
      and a.attname = 'notifications_enabled' and a.attnum > 0 and not a.attisdropped
  ) as applied;
