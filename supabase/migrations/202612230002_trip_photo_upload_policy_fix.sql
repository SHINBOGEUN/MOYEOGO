-- 33번: 사진 올리기 허용 규칙(20번 202610240004)을 다시 만든다.
-- 20번 규칙의 하위 질의 안에서 맨 `name`이 storage.objects.name이 아니라 groups.name(모임 이름)으로
-- 묶여 있었다. 그래서 (1) 모임장·멤버의 정상 경로 올리기가 거부되고 (2) 자기 모임 이름을
-- "<남의 모임 ID>/<여행>/<사진>" 꼴로 지으면 남의 모임 폴더에 올릴 수 있었다.
-- 모든 경로 참조를 objects.name으로 적는다. 뜻(경로 모양·활성 멤버·스냅샷에 있는 여행·지운 사진 거부)은 그대로.
-- 20번 파일은 고치지 않는다(이미 적용된 기록). 함께 걸리는 제한 규칙 moyeogo_trip_photo_upload_guard(29번)는 그대로다.
begin;

drop policy moyeogo_trip_photo_objects_insert_active on storage.objects;
create policy moyeogo_trip_photo_objects_insert_active on storage.objects
  for insert to authenticated with check (
    objects.bucket_id = 'moyeogo-trip-photos'
    and cardinality(storage.foldername(objects.name)) = 2
    and objects.name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[A-Za-z0-9_-]{1,128}/[A-Za-z0-9_-]{1,128}$'
    and (storage.foldername(objects.name))[2] ~ '^[A-Za-z0-9_-]{1,128}$'
    and storage.filename(objects.name) ~ '^[A-Za-z0-9_-]{1,128}$'
    and exists (
      select 1
      from public.group_members gm
      join public.groups g on g.id = gm.group_id
      where gm.group_id::text = (storage.foldername(objects.name))[1]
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
          where trip.value ->> 'id' = (storage.foldername(objects.name))[2]
        )
        and not exists (
          select 1 from public.group_trip_sync_photos p
          where p.group_id = gm.group_id
            and p.trip_client_id = (storage.foldername(objects.name))[2]
            and p.photo_client_id = storage.filename(objects.name)
            and p.storage_key = objects.name
            and p.deleted_at is not null
        )
    )
  );

comment on policy moyeogo_trip_photo_objects_insert_active on storage.objects is
  'Allows active group members to insert private photo objects only at an exact group/trip/photo path for a trip present in the group client snapshot, unless that exact photo ID is tombstoned. Every path reference is objects.name (202612230002).';

commit;
