-- 202612020003에서 미등록 사진 업로드 재시도 정책으로 교체했습니다.
select exists (
  select 1 from pg_catalog.pg_policy p
  where p.polrelid = pg_catalog.to_regclass('storage.objects') and p.polcmd = 'r'
    and (
      p.polname = 'moyeogo_trip_photo_objects_select_owner_orphan_active'
      or (
        p.polname = 'moyeogo_trip_photo_retry_upload_select'
        and pg_catalog.strpos(pg_catalog.pg_get_expr(p.polqual, p.polrelid), 'can_write_unregistered(') > 0
      )
    )
) as applied;
