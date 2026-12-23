-- 32번 되돌리기: 읽기 함수를 202611260001 정의로 돌리고 새 함수 3개의 실행을 회수합니다.
-- 두 표(group_trip_photo_notes, group_photo_date_editors)와 정리 트리거 2개는 남깁니다.
-- 남겨야 쓴 한마디·고친 날짜·준 권한이 보존되고, 그 사이의 사진 삭제와 탈퇴도 계속 반영됩니다.
-- 표를 지우는 것은 기록이 영구히 사라지므로 별도 승인 없이 하지 않습니다.
begin;

create or replace function public.load_group_trip_sync_snapshot(requested_group_id uuid,requested_trip_id text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'groupRevision',coalesce((select r.revision from public.group_trip_sync_revisions r where r.group_id=g.id),0),
    'coverPhotoId',(select s.cover_photo_id from public.group_trip_sync_state s where s.group_id=g.id and s.trip_client_id=requested_trip_id),
    'coverVersion',coalesce((select s.cover_version from public.group_trip_sync_state s where s.group_id=g.id and s.trip_client_id=requested_trip_id),0),
    'settledAt',(select s.settled_at from public.group_trip_sync_state s where s.group_id=g.id and s.trip_client_id=requested_trip_id),
    'settlementVersion',coalesce((select s.settlement_version from public.group_trip_sync_state s where s.group_id=g.id and s.trip_client_id=requested_trip_id),0),
    'inputVersion',coalesce((select s.input_version from public.group_trip_sync_state s where s.group_id=g.id and s.trip_client_id=requested_trip_id),0),
    'photos',coalesce((select jsonb_agg(jsonb_build_object('id',p.photo_client_id,'storageKey',p.storage_key,'mimeType',p.mime_type,
      'sizeBytes',p.size_bytes,'width',p.width,'height',p.height,'latitude',p.latitude,'longitude',p.longitude,'addedAt',p.added_at,'version',p.version)
      order by p.added_at,p.photo_client_id) from public.group_trip_sync_photos p where p.group_id=g.id and p.trip_client_id=requested_trip_id and p.deleted_at is null),'[]'::jsonb),
    'expenses',coalesce((select jsonb_agg(jsonb_build_object('id',e.expense_client_id,'title',e.title,'amount',e.amount_krw,
      'payerId',e.payer_member_client_id,'participantIds',e.participant_member_client_ids,'createdByUserId',e.created_by_user_id,'version',e.version)
      order by e.created_at,e.expense_client_id) from public.group_trip_sync_expenses e where e.group_id=g.id and e.trip_client_id=requested_trip_id and e.deleted_at is null),'[]'::jsonb)
  )
  from public.groups g join public.group_members m on m.group_id=g.id and m.user_id=(select auth.uid()) and m.status='active'
  where g.id=requested_group_id and requested_trip_id ~ '^[A-Za-z0-9_-]{1,128}$'
    and exists(select 1 from jsonb_array_elements(case when jsonb_typeof(g.client_snapshot #> '{group,trips}')='array'
      then g.client_snapshot #> '{group,trips}' else '[]'::jsonb end) t(value) where t.value->>'id'=requested_trip_id)
  limit 1;
$$;
revoke all on function public.load_group_trip_sync_snapshot(uuid, text) from public, anon;
grant execute on function public.load_group_trip_sync_snapshot(uuid, text) to authenticated;

-- 스냅샷에 photoNotesSupported가 없으므로 새 앱은 쓰기 버튼과 권한 스위치를 숨깁니다.
-- 함수를 지우지 않고 실행만 막아 다시 적용할 때 정의를 그대로 씁니다.
revoke all on function public.set_group_trip_photo_note(uuid, text, text, text, text, date, time, bigint),
  public.set_group_photo_date_editor(uuid, uuid, boolean),
  public.list_group_photo_date_editors(uuid) from public, anon, authenticated;

notify pgrst, 'reload schema';

commit;
