-- 65b 202612240001 확인 (읽기 전용). 적용 전에 돌려도 됩니다.
-- 적용 전 운영: function_exists true, ambiguous_tail_present true 이면 활동 내역이 42702로 실패하는 상태입니다.
-- 적용 후: function_exists, qualified_tail, security_definer, empty_search_path, authenticated_can_run 이 true,
-- ambiguous_tail_present, anon_can_run 이 false여야 합니다.
-- body_md5(본문 전체 지문, \r 제거 후 md5): 적용 전 5d2abbf78d24a4700c5adb100d60f100, 적용 후 c76d5d0dde092e12b9cb1a33e40aed57.
-- 적용 전에 이 값이 아니면 운영 본문이 저장소와 다르므로 적용하지 말고 멈춘 뒤 pm에게 알립니다.
select
  pg_catalog.to_regprocedure('public.list_group_trip_activity(uuid, text, integer, text)') is not null as function_exists,
  coalesce((
    select pg_catalog.strpos(p.prosrc, 'select created_at, id from page order by') > 0
    from pg_catalog.pg_proc p
    where p.oid = pg_catalog.to_regprocedure('public.list_group_trip_activity(uuid, text, integer, text)')
  ), false) as ambiguous_tail_present,
  coalesce((
    select pg_catalog.strpos(p.prosrc, 'select pg.created_at, pg.id from page pg') > 0
      and pg_catalog.strpos(p.prosrc, 'select c.* from candidates c order by c.created_at desc, c.id desc') > 0
    from pg_catalog.pg_proc p
    where p.oid = pg_catalog.to_regprocedure('public.list_group_trip_activity(uuid, text, integer, text)')
  ), false) as qualified_tail,
  (select pg_catalog.md5(pg_catalog.replace(p.prosrc, pg_catalog.chr(13), ''))
    from pg_catalog.pg_proc p
    where p.oid = pg_catalog.to_regprocedure('public.list_group_trip_activity(uuid, text, integer, text)')) as body_md5,
  coalesce((
    select p.prosecdef from pg_catalog.pg_proc p
    where p.oid = pg_catalog.to_regprocedure('public.list_group_trip_activity(uuid, text, integer, text)')
  ), false) as security_definer,
  coalesce((
    select p.proconfig @> array['search_path=""']::text[] from pg_catalog.pg_proc p
    where p.oid = pg_catalog.to_regprocedure('public.list_group_trip_activity(uuid, text, integer, text)')
  ), false) as empty_search_path,
  case when pg_catalog.to_regprocedure('public.list_group_trip_activity(uuid, text, integer, text)') is not null then
    pg_catalog.has_function_privilege('authenticated', 'public.list_group_trip_activity(uuid, text, integer, text)', 'EXECUTE')
  else false end as authenticated_can_run,
  case when pg_catalog.to_regprocedure('public.list_group_trip_activity(uuid, text, integer, text)') is not null then
    pg_catalog.has_function_privilege('anon', 'public.list_group_trip_activity(uuid, text, integer, text)', 'EXECUTE')
  else false end as anon_can_run;
