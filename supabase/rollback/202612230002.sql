-- 33번 되돌리기: 사진 올리기 허용 규칙을 20번(202610240004) 정의로 그대로 돌린다.
-- 주의: 20번 정의는 맨 `name`이 groups.name으로 묶이는 버그가 있다. 되돌리면 모임장·멤버의
-- 새 사진 올리기가 다시 거부되고, 모임 이름을 경로 꼴로 지어 남의 모임 폴더에 올리는 구멍도 다시 열린다.
-- 33번이 다른 문제를 일으켰을 때만 쓴다. 표·기록은 건드리지 않는다.
begin;

drop policy moyeogo_trip_photo_objects_insert_active on storage.objects;
create policy moyeogo_trip_photo_objects_insert_active on storage.objects
  for insert to authenticated with check (
    bucket_id = 'moyeogo-trip-photos'
    and cardinality(storage.foldername(name)) = 2
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[A-Za-z0-9_-]{1,128}/[A-Za-z0-9_-]{1,128}$'
    and (storage.foldername(name))[2] ~ '^[A-Za-z0-9_-]{1,128}$'
    and storage.filename(name) ~ '^[A-Za-z0-9_-]{1,128}$'
    and exists (
      select 1
      from public.group_members gm
      join public.groups g on g.id = gm.group_id
      where gm.group_id::text = (storage.foldername(name))[1]
        and gm.user_id = (select auth.uid())
        and gm.status = 'active'
        and jsonb_typeof(g.client_snapshot #> '{group,trips}') = 'array'
        and exists (
          select 1
          from jsonb_array_elements(
            case
              when jsonb_typeof(g.client_snapshot #> '{group,trips}') = 'array'
                then g.client_snapshot #> '{group,trips}'
              else '[]'::jsonb
            end
          ) trip(value)
          where trip.value ->> 'id' = (storage.foldername(name))[2]
        )
        and not exists (
          select 1 from public.group_trip_sync_photos p
          where p.group_id = gm.group_id
            and p.trip_client_id = (storage.foldername(name))[2]
            and p.photo_client_id = storage.filename(name)
            and p.storage_key = name
            and p.deleted_at is not null
        )
    )
  );


commit;
