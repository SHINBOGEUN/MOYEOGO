create or replace function public.load_group_trip_sync_snapshot(
  requested_group_id uuid, requested_trip_id text
) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'groupRevision',coalesce((select r.revision from public.group_trip_sync_revisions r
      where r.group_id=g.id),0),
    'coverPhotoId',(select s.cover_photo_id from public.group_trip_sync_state s
      where s.group_id=g.id and s.trip_client_id=requested_trip_id),
    'coverVersion',coalesce((select s.cover_version from public.group_trip_sync_state s
      where s.group_id=g.id and s.trip_client_id=requested_trip_id),0),
    'settledAt',(select s.settled_at from public.group_trip_sync_state s
      where s.group_id=g.id and s.trip_client_id=requested_trip_id),
    'settlementVersion',coalesce((select s.settlement_version from public.group_trip_sync_state s
      where s.group_id=g.id and s.trip_client_id=requested_trip_id),0),
    'photos',coalesce((select jsonb_agg(jsonb_build_object(
      'id',p.photo_client_id,'storageKey',p.storage_key,'mimeType',p.mime_type,
      'sizeBytes',p.size_bytes,'width',p.width,'height',p.height,'latitude',p.latitude,
      'longitude',p.longitude,'addedAt',p.added_at,'version',p.version)
      order by p.added_at,p.photo_client_id)
      from public.group_trip_sync_photos p where p.group_id=g.id
        and p.trip_client_id=requested_trip_id and p.deleted_at is null),'[]'::jsonb),
    'expenses',coalesce((select jsonb_agg(jsonb_build_object(
      'id',e.expense_client_id,'title',e.title,'amount',e.amount_krw,
      'payerId',e.payer_member_client_id,'participantIds',e.participant_member_client_ids,
      'createdByUserId',e.created_by_user_id,'version',e.version)
      order by e.created_at,e.expense_client_id)
      from public.group_trip_sync_expenses e where e.group_id=g.id
        and e.trip_client_id=requested_trip_id and e.deleted_at is null),'[]'::jsonb)
  )
  from public.groups g
  join public.group_members m on m.group_id=g.id and m.user_id=(select auth.uid()) and m.status='active'
  where g.id=requested_group_id
    and requested_trip_id ~ '^[A-Za-z0-9_-]{1,128}$'
    and exists (select 1 from jsonb_array_elements(case
      when jsonb_typeof(g.client_snapshot #> '{group,trips}')='array'
        then g.client_snapshot #> '{group,trips}' else '[]'::jsonb end) t(value)
      where t.value ->> 'id'=requested_trip_id)
  limit 1;
$$;

drop trigger group_trip_settlement_expense_change on public.group_trip_sync_expenses;
drop trigger group_trip_settlement_member_change on public.group_members;
drop trigger group_trip_settlement_reopen on public.group_trip_sync_state;
drop trigger group_trip_settlement_completion_guard on public.group_trip_sync_state;

drop function public.complete_group_trip_settlement(uuid, text, bigint, bigint, uuid);
drop function public.complete_group_trip_settlement_transfer(uuid, text, integer, bigint);
drop function public.request_group_trip_settlement(uuid, text, bigint, jsonb);
drop function public.load_group_trip_settlement_request(uuid, text);
drop function public.guard_group_trip_settlement_completion();
drop function public.clear_group_trip_settlement_request_on_reopen();
drop function public.invalidate_group_settlements_on_member_change();
drop function public.track_group_trip_expense_settlement_input();
drop function public.invalidate_group_trip_settlement_request();
drop function public.bump_group_trip_settlement_input(uuid, text);

drop table public.group_trip_settlement_transfers; -- 데이터 삭제
drop table public.group_trip_settlement_requests; -- 데이터 삭제
alter table public.group_trip_sync_state drop column input_version; -- 데이터 삭제

notify pgrst, 'reload schema';
