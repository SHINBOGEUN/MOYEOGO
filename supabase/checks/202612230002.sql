-- 33번 202612230002 확인 (읽기 전용). 적용 전에 돌려도 됩니다.
-- 적용 전 운영: groups_name_bound = true 이면 20번 버그가 운영에도 있다는 뜻입니다.
-- 적용 후: policy_exists, objects_name_only, upload_guard_kept 가 true, groups_name_bound 가 false여야 합니다.
select
  exists (
    select 1 from pg_catalog.pg_policies p
    where p.schemaname = 'storage' and p.tablename = 'objects'
      and p.policyname = 'moyeogo_trip_photo_objects_insert_active'
      and p.cmd = 'INSERT' and p.permissive = 'PERMISSIVE' and p.roles = array['authenticated']::name[]
  ) as policy_exists,
  coalesce((
    select pg_catalog.strpos(p.with_check, 'g.name') > 0
    from pg_catalog.pg_policies p
    where p.schemaname = 'storage' and p.tablename = 'objects'
      and p.policyname = 'moyeogo_trip_photo_objects_insert_active'
  ), false) as groups_name_bound,
  coalesce((
    select pg_catalog.strpos(p.with_check, 'objects.name') > 0
      and pg_catalog.strpos(p.with_check, 'g.name') = 0
    from pg_catalog.pg_policies p
    where p.schemaname = 'storage' and p.tablename = 'objects'
      and p.policyname = 'moyeogo_trip_photo_objects_insert_active'
  ), false) as objects_name_only,
  exists (
    select 1 from pg_catalog.pg_policies p
    where p.schemaname = 'storage' and p.tablename = 'objects'
      and p.policyname = 'moyeogo_trip_photo_upload_guard' and p.permissive = 'RESTRICTIVE'
  ) as upload_guard_kept;
