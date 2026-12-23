-- 32번 다시 켜기: rollback/202612230001.sql로 되돌린 뒤에만 씁니다.
-- 32번 마이그레이션은 create table 때문에 다시 실행할 수 없으므로, 되돌리기가 바꾼 두 가지만 32번 정의로 돌립니다.
--   1) 읽기 함수 load_group_trip_sync_snapshot (photoNotesSupported·canEditPhotoDates·note 포함)
--   2) 새 함수 3개 실행 권한 (authenticated)
-- 표 2개와 정리 트리거 2개는 되돌리기에서 남겨 두었으므로 그대로 씁니다. 여러 번 돌려도 결과가 같습니다.
-- 사후 확인: supabase/checks/202612230001.sql 의 모든 값이 true.
begin;

do $$
begin
  if pg_catalog.to_regclass('public.group_trip_photo_notes') is null
     or pg_catalog.to_regclass('public.group_photo_date_editors') is null
     or pg_catalog.to_regprocedure('public.set_group_trip_photo_note(uuid, text, text, text, text, date, time without time zone, bigint)') is null
     or pg_catalog.to_regprocedure('public.group_trip_photo_note_json(uuid, text, text, uuid)') is null then
    raise exception '202612230001 is not applied; run the migration itself instead';
  end if;
end;
$$;

-- Same values as 202611260001, plus the photo note fields. Old apps ignore the new keys.
create or replace function public.load_group_trip_sync_snapshot(requested_group_id uuid,requested_trip_id text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'groupRevision',coalesce((select r.revision from public.group_trip_sync_revisions r where r.group_id=g.id),0),
    'coverPhotoId',(select s.cover_photo_id from public.group_trip_sync_state s where s.group_id=g.id and s.trip_client_id=requested_trip_id),
    'coverVersion',coalesce((select s.cover_version from public.group_trip_sync_state s where s.group_id=g.id and s.trip_client_id=requested_trip_id),0),
    'settledAt',(select s.settled_at from public.group_trip_sync_state s where s.group_id=g.id and s.trip_client_id=requested_trip_id),
    'settlementVersion',coalesce((select s.settlement_version from public.group_trip_sync_state s where s.group_id=g.id and s.trip_client_id=requested_trip_id),0),
    'inputVersion',coalesce((select s.input_version from public.group_trip_sync_state s where s.group_id=g.id and s.trip_client_id=requested_trip_id),0),
    'photoNotesSupported',true,
    'canEditPhotoDates',g.owner_user_id=m.user_id or exists(select 1 from public.group_photo_date_editors e
      where e.group_id=g.id and e.user_id=m.user_id),
    'photos',coalesce((select jsonb_agg(jsonb_build_object('id',p.photo_client_id,'storageKey',p.storage_key,'mimeType',p.mime_type,
      'sizeBytes',p.size_bytes,'width',p.width,'height',p.height,'latitude',p.latitude,'longitude',p.longitude,'addedAt',p.added_at,'version',p.version,
      'note',case when exists(select 1 from public.group_trip_photo_notes n where n.group_id=p.group_id
          and n.trip_client_id=p.trip_client_id and n.photo_client_id=p.photo_client_id)
        then public.group_trip_photo_note_json(p.group_id,p.trip_client_id,p.photo_client_id,m.user_id) end)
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

revoke all on function public.set_group_trip_photo_note(uuid, text, text, text, text, date, time, bigint),
  public.set_group_photo_date_editor(uuid, uuid, boolean),
  public.list_group_photo_date_editors(uuid),
  public.load_group_trip_sync_snapshot(uuid, text) from public, anon;
grant execute on function public.set_group_trip_photo_note(uuid, text, text, text, text, date, time, bigint),
  public.set_group_photo_date_editor(uuid, uuid, boolean),
  public.list_group_photo_date_editors(uuid),
  public.load_group_trip_sync_snapshot(uuid, text) to authenticated;

notify pgrst, 'reload schema';

commit;
