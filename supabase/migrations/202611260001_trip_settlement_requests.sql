-- Shared settlement requests retain invalidated history and bind confirmations to inputs.
alter table public.group_trip_sync_state
  add column input_version bigint not null default 0 check (input_version >= 0);

create table public.group_trip_settlement_requests (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  trip_client_id text not null,
  requested_by uuid not null references auth.users(id),
  requested_at timestamptz not null default clock_timestamp(),
  input_version bigint not null check (input_version >= 0),
  status text not null default 'pending' check (status in ('pending','invalidated','completed')),
  completed_at timestamptz
);
create unique index group_trip_settlement_one_pending on public.group_trip_settlement_requests(group_id,trip_client_id) where status='pending';
create index group_trip_settlement_history on public.group_trip_settlement_requests(group_id,trip_client_id,requested_at desc);

create table public.group_trip_settlement_transfers (
  request_id uuid not null references public.group_trip_settlement_requests(id) on delete cascade,
  transfer_index integer not null check (transfer_index between 0 and 99),
  from_member_id text not null, to_member_id text not null,
  amount_krw bigint not null check (amount_krw between 1 and 9007199254740991),
  completed_at timestamptz, completed_by uuid references auth.users(id),
  primary key (request_id,transfer_index), check (from_member_id <> to_member_id),
  check ((completed_at is null) = (completed_by is null))
);

create or replace function public.bump_group_trip_settlement_input(target_group_id uuid,target_trip_id text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists(select 1 from public.groups where id=target_group_id) then return; end if;
  insert into public.group_trip_sync_state(group_id,trip_client_id,input_version) values(target_group_id,target_trip_id,1)
    on conflict(group_id,trip_client_id) do update set input_version=public.group_trip_sync_state.input_version+1,updated_at=now();
  update public.group_trip_settlement_requests set status='invalidated'
    where group_id=target_group_id and trip_client_id=target_trip_id and status='pending';
end; $$;

create or replace function public.invalidate_group_trip_settlement_request()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op='DELETE' then perform public.bump_group_trip_settlement_input(old.group_id,old.trip_client_id); return old; end if;
  perform public.bump_group_trip_settlement_input(new.group_id,new.trip_client_id);
  return new;
end; $$;

create or replace function public.track_group_trip_expense_settlement_input()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- Hard deletes during group cascade must not recreate dependent state rows.
  if tg_op='DELETE' and pg_trigger_depth()>1 then return old; end if;
  if tg_op='UPDATE' and old.amount_krw is not distinct from new.amount_krw
    and old.payer_member_client_id is not distinct from new.payer_member_client_id
    and old.participant_member_client_ids is not distinct from new.participant_member_client_ids
    and old.deleted_at is not distinct from new.deleted_at then return new; end if;
  if tg_op='DELETE' then perform public.bump_group_trip_settlement_input(old.group_id,old.trip_client_id); return old; end if;
  perform public.bump_group_trip_settlement_input(new.group_id,new.trip_client_id);
  return new;
end; $$;
-- Expense titles do not affect the computed settlement input.
create trigger group_trip_settlement_expense_change
after insert or update of amount_krw,payer_member_client_id,participant_member_client_ids,deleted_at or delete
on public.group_trip_sync_expenses for each row execute function public.track_group_trip_expense_settlement_input();

create or replace function public.invalidate_group_settlements_on_member_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare target_group_id uuid;
begin
  if tg_op='UPDATE' and old.client_member_id is not distinct from new.client_member_id
    and old.user_id is not distinct from new.user_id
    and old.status is not distinct from new.status
    and old.sort_order is not distinct from new.sort_order then return new; end if;
  if tg_op='DELETE' then target_group_id:=old.group_id; else target_group_id:=new.group_id; end if;
  perform 1 from public.groups where id=target_group_id for update;
  perform public.bump_group_trip_settlement_input(s.group_id,s.trip_client_id)
    from public.group_trip_sync_state s where s.group_id=target_group_id;
  update public.group_trip_settlement_requests r set status='invalidated'
    where r.group_id=target_group_id and r.status='pending';
  if tg_op='DELETE' then return old; end if;
  return new;
end; $$;
create trigger group_trip_settlement_member_change
after insert or delete or update of client_member_id,user_id,status,sort_order on public.group_members
for each row execute function public.invalidate_group_settlements_on_member_change();

create or replace function public.clear_group_trip_settlement_request_on_reopen()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.settled_at is not null and new.settled_at is null then
    update public.group_trip_settlement_requests set status='invalidated'
      where group_id=new.group_id and trip_client_id=new.trip_client_id and status='pending';
  end if;
  return new;
end; $$;
create trigger group_trip_settlement_reopen after update of settled_at on public.group_trip_sync_state
for each row execute function public.clear_group_trip_settlement_request_on_reopen();

create or replace function public.guard_group_trip_settlement_completion()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.settled_at is null and new.settled_at is not null and exists(
    select 1 from public.group_trip_settlement_requests r
    where r.group_id=new.group_id and r.trip_client_id=new.trip_client_id and r.status='pending'
      and (r.input_version<>new.input_version or exists(
        select 1 from public.group_trip_settlement_transfers t where t.request_id=r.id and t.completed_at is null))) then
    raise exception 'settlement_request_not_fully_confirmed';
  end if;
  if old.settled_at is null and new.settled_at is not null
    and current_setting('app.moyeogo_settlement_input_version',true) is distinct from new.input_version::text then
    raise exception 'settlement_input_version_required';
  end if;
  return new;
end; $$;
create trigger group_trip_settlement_completion_guard before update of settled_at on public.group_trip_sync_state
for each row execute function public.guard_group_trip_settlement_completion();

create or replace function public.load_group_trip_settlement_request(requested_group_id uuid,requested_trip_id text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid:=auth.uid(); result jsonb;
begin
  if uid is null or not exists(select 1 from public.group_members m where m.group_id=requested_group_id and m.user_id=uid and m.status='active')
    or not exists(select 1 from public.groups g,jsonb_array_elements(coalesce(g.client_snapshot #> '{group,trips}','[]'::jsonb)) t where g.id=requested_group_id and t->>'id'=requested_trip_id) then raise exception 'trip_not_found_or_forbidden'; end if;
  select jsonb_build_object('requestId',r.id,'requestedAt',r.requested_at,'inputVersion',r.input_version,'status',r.status,
    'transfers',coalesce(jsonb_agg(jsonb_build_object('fromMemberId',x.from_member_id,'toMemberId',x.to_member_id,'amount',x.amount_krw,'completedAt',x.completed_at) order by x.transfer_index) filter(where x.request_id is not null),'[]'::jsonb)) into result
    from public.group_trip_settlement_requests r left join public.group_trip_settlement_transfers x on x.request_id=r.id
    where r.group_id=requested_group_id and r.trip_client_id=requested_trip_id and r.status='pending' group by r.id;
  return result;
end; $$;

create or replace function public.request_group_trip_settlement(requested_group_id uuid,requested_trip_id text,requested_input_version bigint,requested_transfers jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid:=auth.uid(); g public.groups%rowtype; trip jsonb; item jsonb; i integer:=0; amount_value bigint; input_value bigint; request_uuid uuid;
begin
  if uid is null or jsonb_typeof(requested_transfers) is distinct from 'array' or jsonb_array_length(requested_transfers)>100 then raise exception 'invalid_settlement_request'; end if;
  select * into g from public.groups where id=requested_group_id for update;
  if g.id is null or not exists(select 1 from public.group_members m where m.group_id=g.id and m.user_id=uid and m.status='active') then raise exception 'trip_not_found_or_forbidden'; end if;
  select t.value into trip from jsonb_array_elements(coalesce(g.client_snapshot #> '{group,trips}','[]'::jsonb)) t(value) where t.value->>'id'=requested_trip_id;
  if trip is null then raise exception 'trip_not_found_or_forbidden'; end if;
  if trip->>'settledAt' is not null or exists(select 1 from public.group_trip_sync_state s where s.group_id=g.id and s.trip_client_id=requested_trip_id and s.settled_at is not null) then raise exception 'settlement_already_complete'; end if;
  if not exists(select 1 from public.group_members m where m.group_id=g.id and m.user_id=uid and m.client_member_id=trip->>'treasurerId' and m.status='active') then raise exception 'settlement_request_forbidden'; end if;
  insert into public.group_trip_sync_state(group_id,trip_client_id) values(g.id,requested_trip_id) on conflict do nothing;
  select s.input_version into input_value from public.group_trip_sync_state s where s.group_id=g.id and s.trip_client_id=requested_trip_id for update;
  if requested_input_version is null or requested_input_version<>input_value then raise exception 'settlement_input_version_conflict'; end if;
  if jsonb_array_length(requested_transfers)=0 then raise exception 'invalid_settlement_request'; end if;
  if exists(with shares as (
    select e.payer_member_client_id payer,gm.client_member_id member_id,floor(e.amount_krw::numeric/jsonb_array_length(e.participant_member_client_ids))::bigint+
      case when row_number() over(partition by e.expense_client_id order by gm.sort_order)<=mod(e.amount_krw,jsonb_array_length(e.participant_member_client_ids)) then 1 else 0 end share
    from public.group_trip_sync_expenses e cross join lateral jsonb_array_elements_text(e.participant_member_client_ids) p(member_id)
    join public.group_members gm on gm.group_id=e.group_id and gm.client_member_id=p.member_id and gm.status='active'
    where e.group_id=g.id and e.trip_client_id=requested_trip_id and e.deleted_at is null
  ), expected as (
    select gm.client_member_id,coalesce((select sum(e.amount_krw) from public.group_trip_sync_expenses e where e.group_id=g.id and e.trip_client_id=requested_trip_id and e.deleted_at is null and e.payer_member_client_id=gm.client_member_id),0)-coalesce((select sum(s.share) from shares s where s.member_id=gm.client_member_id),0) balance
    from public.group_members gm where gm.group_id=g.id and gm.status='active'
  ), sent as (
    select m.client_member_id,coalesce(sum(case when t->>'toMemberId'=m.client_member_id then (t->>'amount')::bigint else 0 end),0)-coalesce(sum(case when t->>'fromMemberId'=m.client_member_id then (t->>'amount')::bigint else 0 end),0) balance
    from public.group_members m cross join jsonb_array_elements(requested_transfers) t where m.group_id=g.id and m.status='active' group by m.client_member_id
  ) select 1 from expected e full join sent s using(client_member_id) where coalesce(e.balance,0)<>coalesce(s.balance,0)) then raise exception 'settlement_transfer_plan_mismatch'; end if;
  insert into public.group_trip_settlement_requests(group_id,trip_client_id,requested_by,input_version) values(g.id,requested_trip_id,uid,input_value) returning id into request_uuid;
  for item in select value from jsonb_array_elements(requested_transfers) loop
    if jsonb_typeof(item->'fromMemberId') is distinct from 'string' or jsonb_typeof(item->'toMemberId') is distinct from 'string' or jsonb_typeof(item->'amount') is distinct from 'number' then raise exception 'invalid_settlement_request'; end if;
    amount_value:=(item->>'amount')::bigint;
    if amount_value<1 or (item->>'amount')::numeric<>amount_value or item->>'fromMemberId'=item->>'toMemberId'
      or not exists(select 1 from public.group_members m where m.group_id=g.id and m.client_member_id=item->>'fromMemberId' and m.status='active' and m.user_id is not null)
      or not exists(select 1 from public.group_members m where m.group_id=g.id and m.client_member_id=item->>'toMemberId' and m.status='active') then raise exception 'invalid_settlement_request'; end if;
    insert into public.group_trip_settlement_transfers(request_id,transfer_index,from_member_id,to_member_id,amount_krw) values(request_uuid,i,item->>'fromMemberId',item->>'toMemberId',amount_value); i:=i+1;
  end loop;
  return public.load_group_trip_settlement_request(g.id,requested_trip_id);
end; $$;

create or replace function public.complete_group_trip_settlement_transfer(requested_group_id uuid,requested_trip_id text,requested_transfer_index integer,requested_input_version bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid:=auth.uid(); req public.group_trip_settlement_requests%rowtype; transfer public.group_trip_settlement_transfers%rowtype; state public.group_trip_sync_state%rowtype;
begin
  if uid is null then raise exception 'authentication_required'; end if;
  perform 1 from public.groups where id=requested_group_id for update;
  select * into state from public.group_trip_sync_state where group_id=requested_group_id and trip_client_id=requested_trip_id for update;
  if state.group_id is null or requested_input_version is null or requested_input_version<>state.input_version then raise exception 'settlement_input_version_conflict'; end if;
  select * into req from public.group_trip_settlement_requests where group_id=requested_group_id and trip_client_id=requested_trip_id and status='pending' for update;
  if req.id is null or req.input_version<>state.input_version then raise exception 'settlement_request_invalidated'; end if;
  select * into transfer from public.group_trip_settlement_transfers where request_id=req.id and transfer_index=requested_transfer_index for update;
  if transfer.request_id is null or not exists(select 1 from public.group_members m where m.group_id=requested_group_id and m.client_member_id=transfer.from_member_id and m.user_id=uid and m.status='active') then raise exception 'settlement_transfer_forbidden'; end if;
  if transfer.completed_at is null then update public.group_trip_settlement_transfers set completed_at=clock_timestamp(),completed_by=uid where request_id=req.id and transfer_index=requested_transfer_index; end if;
  if not exists(select 1 from public.group_trip_settlement_transfers where request_id=req.id and completed_at is null) then
    perform pg_catalog.set_config('app.moyeogo_settlement_input_version',req.input_version::text,true);
    perform public.apply_group_trip_sync_change(requested_group_id,requested_trip_id,'settlement.complete',requested_trip_id,'{}'::jsonb,state.settlement_version,gen_random_uuid());
    update public.group_trip_settlement_requests set status='completed',completed_at=clock_timestamp() where id=req.id and status='pending';
  end if;
  return public.load_group_trip_settlement_request(requested_group_id,requested_trip_id);
end; $$;

create or replace function public.complete_group_trip_settlement(requested_group_id uuid,requested_trip_id text,requested_input_version bigint,requested_settlement_version bigint,requested_idempotency_key uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare state public.group_trip_sync_state%rowtype; result jsonb;
begin
  if auth.uid() is null then raise exception 'authentication_required'; end if;
  perform 1 from public.groups where id=requested_group_id for update;
  select * into state from public.group_trip_sync_state where group_id=requested_group_id and trip_client_id=requested_trip_id for update;
  if state.group_id is null or requested_input_version is null or requested_input_version<>state.input_version then raise exception 'settlement_input_version_conflict'; end if;
  if exists(select 1 from public.group_trip_settlement_requests r where r.group_id=requested_group_id and r.trip_client_id=requested_trip_id and r.status='pending' and r.input_version<>state.input_version) then raise exception 'settlement_request_invalidated'; end if;
  if requested_idempotency_key is null then raise exception 'invalid_sync_command'; end if;
  perform pg_catalog.set_config('app.moyeogo_settlement_input_version',requested_input_version::text,true);
  result:=public.apply_group_trip_sync_change(requested_group_id,requested_trip_id,'settlement.complete',requested_trip_id,'{}'::jsonb,requested_settlement_version,requested_idempotency_key);
  update public.group_trip_settlement_requests set status='completed',completed_at=clock_timestamp() where group_id=requested_group_id and trip_client_id=requested_trip_id and status='pending' and input_version=state.input_version;
  return result;
end; $$;

-- Add the version to the same MVCC snapshot that supplies the displayed expenses.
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

alter table public.group_trip_settlement_requests enable row level security;
alter table public.group_trip_settlement_transfers enable row level security;
revoke all on public.group_trip_settlement_requests,public.group_trip_settlement_transfers from public,anon,authenticated;
revoke all on function public.bump_group_trip_settlement_input(uuid,text),public.invalidate_group_trip_settlement_request(),public.track_group_trip_expense_settlement_input(),public.invalidate_group_settlements_on_member_change(),public.clear_group_trip_settlement_request_on_reopen(),public.guard_group_trip_settlement_completion() from public,anon,authenticated;
revoke all on function public.load_group_trip_sync_snapshot(uuid,text),public.load_group_trip_settlement_request(uuid,text),public.request_group_trip_settlement(uuid,text,bigint,jsonb),public.complete_group_trip_settlement_transfer(uuid,text,integer,bigint),public.complete_group_trip_settlement(uuid,text,bigint,bigint,uuid) from public,anon;
grant execute on function public.load_group_trip_settlement_request(uuid,text),public.request_group_trip_settlement(uuid,text,bigint,jsonb),public.complete_group_trip_settlement_transfer(uuid,text,integer,bigint),public.complete_group_trip_settlement(uuid,text,bigint,bigint,uuid) to authenticated;
notify pgrst, 'reload schema';
