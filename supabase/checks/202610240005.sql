-- 202612020003에서는 can_remove_tombstone이 같은 삭제 조건을 검사합니다.
select
  exists (
    select 1 from pg_catalog.pg_policy p
    where p.polrelid = pg_catalog.to_regclass('storage.objects')
      and p.polname = 'moyeogo_trip_photo_objects_delete_active' and p.polcmd = 'd'
      and (pg_catalog.strpos(pg_catalog.pg_get_expr(p.polqual, p.polrelid), 'deleted_at IS NOT NULL') > 0
        or pg_catalog.strpos(pg_catalog.pg_get_expr(p.polqual, p.polrelid), 'can_remove_tombstone(') > 0)
  ) as applied;
