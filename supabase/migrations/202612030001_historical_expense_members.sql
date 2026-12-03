-- Match expense edits and settlement validation to the saved expense members.
-- Replace the 17 and 25 RPC bodies in place to retain grants and existing triggers.
begin;

create or replace function public.apply_group_trip_sync_change(
  requested_group_id uuid, requested_trip_id text, requested_action text,
  requested_entity_id text, requested_payload jsonb, expected_version bigint, idempotency_key uuid
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid(); g public.groups%rowtype; m public.group_members%rowtype;
  prior public.group_sync_idempotency%rowtype; req_hash bytea; rev bigint; ver bigint;
  event_uuid uuid; entity jsonb; result jsonb; deleted boolean := false;
  title_value text; amount_value bigint; payer_value text; participants jsonb;
  prior_expense public.group_trip_sync_expenses%rowtype;
  photo_key text; mime_value text; size_value bigint; added_value timestamptz;
  width_value integer; height_value integer; lat_value double precision; lon_value double precision;
  settlement_value timestamptz; treasurer_id text; n integer;
begin
  if uid is null then raise exception 'authentication_required'; end if;
  if requested_group_id is null or requested_trip_id is null
     or requested_trip_id !~ '^[A-Za-z0-9_-]{1,128}$'
     or requested_entity_id is null or requested_entity_id !~ '^[A-Za-z0-9_-]{1,128}$'
     or idempotency_key is null or requested_action is null
     or requested_action not in ('photo.upsert','photo.set_cover','photo.delete',
       'expense.create','expense.update','expense.delete','settlement.complete','settlement.reopen')
     or jsonb_typeof(coalesce(requested_payload,'{}'::jsonb)) is distinct from 'object'
     or octet_length(coalesce(requested_payload,'{}'::jsonb)::text) > 16384 then
    raise exception 'invalid_sync_command';
  end if;
  req_hash := extensions.digest(convert_to(jsonb_build_array(requested_group_id,requested_trip_id,
    requested_action,requested_entity_id,coalesce(requested_payload,'{}'::jsonb),expected_version)::text,'UTF8'),'sha256');

  -- Serialize commands and revisions; validate the app trip against the current server snapshot.
  select x.* into g from public.groups x where x.id = requested_group_id for update;
  if g.id is null then raise exception 'trip_not_found_or_forbidden'; end if;
  select x.* into m from public.group_members x where x.group_id = g.id and x.user_id = uid
    and x.status = 'active' for update;
  if m.id is null then raise exception 'trip_not_found_or_forbidden'; end if;
  if not exists (select 1 from jsonb_array_elements(case
    when jsonb_typeof(g.client_snapshot #> '{group,trips}') = 'array'
      then g.client_snapshot #> '{group,trips}' else '[]'::jsonb end) t(value)
    where t.value ->> 'id' = requested_trip_id) then raise exception 'trip_not_found_or_forbidden'; end if;
  -- Even idempotent retries require current active membership.
  select i.* into prior from public.group_sync_idempotency i
    where i.actor_user_id = uid and i.idempotency_key = apply_group_trip_sync_change.idempotency_key;
  if prior.actor_user_id is not null then
    if prior.request_hash <> req_hash then raise exception 'idempotency_key_reused'; end if;
    return prior.result;
  end if;

  if requested_action in ('expense.update','expense.delete') then
    select t.value ->> 'treasurerId' into treasurer_id from jsonb_array_elements(
      case when jsonb_typeof(g.client_snapshot #> '{group,trips}') = 'array'
        then g.client_snapshot #> '{group,trips}' else '[]'::jsonb end) t(value)
      where t.value ->> 'id' = requested_trip_id limit 1;
    if g.owner_user_id <> uid and m.client_member_id is distinct from treasurer_id and not exists (
      select 1 from public.group_trip_sync_expenses e where e.group_id = g.id
        and e.trip_client_id = requested_trip_id and e.expense_client_id = requested_entity_id
        and e.created_by_user_id = uid) then raise exception 'expense_change_forbidden'; end if;
  end if;
  if requested_action like 'settlement.%' and requested_entity_id <> requested_trip_id then
    raise exception 'invalid_settlement_entity_id';
  end if;

  insert into public.group_trip_sync_revisions(group_id) values (g.id) on conflict do nothing;
  insert into public.group_trip_sync_state(group_id,trip_client_id) values (g.id,requested_trip_id)
    on conflict do nothing;

  if requested_action in ('photo.upsert','photo.set_cover') then
    if requested_payload ->> 'storageKey' is distinct from g.id::text || '/' || requested_trip_id || '/' || requested_entity_id
       or jsonb_typeof(requested_payload -> 'mimeType') is distinct from 'string'
       or jsonb_typeof(requested_payload -> 'sizeBytes') is distinct from 'number'
       or jsonb_typeof(requested_payload -> 'addedAt') is distinct from 'string' then raise exception 'invalid_photo_metadata'; end if;
    photo_key := requested_payload ->> 'storageKey'; mime_value := requested_payload ->> 'mimeType';
    size_value := (requested_payload ->> 'sizeBytes')::bigint;
    if (requested_payload ->> 'sizeBytes')::numeric <> trunc((requested_payload ->> 'sizeBytes')::numeric)
       or size_value not between 1 and 20971520 then raise exception 'invalid_photo_metadata'; end if;
    added_value := (requested_payload ->> 'addedAt')::timestamptz;
    width_value := nullif(requested_payload ->> 'width','')::integer;
    height_value := nullif(requested_payload ->> 'height','')::integer;
    lat_value := nullif(requested_payload ->> 'latitude','')::double precision;
    lon_value := nullif(requested_payload ->> 'longitude','')::double precision;
    if not exists (select 1 from storage.objects o where o.bucket_id='moyeogo-trip-photos'
      and o.name=photo_key) then raise exception 'photo_object_not_found'; end if;
    if requested_action='photo.set_cover' then
      select s.cover_version into ver from public.group_trip_sync_state s
        where s.group_id=g.id and s.trip_client_id=requested_trip_id for update;
      if expected_version is null or expected_version <> ver then raise exception 'sync_version_conflict'; end if;
      select jsonb_build_object('id',p.photo_client_id,'storageKey',p.storage_key,'mimeType',p.mime_type,
        'sizeBytes',p.size_bytes,'width',p.width,'height',p.height,'latitude',p.latitude,'longitude',p.longitude,
        'addedAt',p.added_at,'version',p.version) into entity from public.group_trip_sync_photos p
        where p.group_id=g.id and p.trip_client_id=requested_trip_id and p.photo_client_id=requested_entity_id
          and p.storage_key=photo_key and p.mime_type=mime_value and p.size_bytes=size_value
          and p.width is not distinct from width_value and p.height is not distinct from height_value
          and p.latitude is not distinct from lat_value and p.longitude is not distinct from lon_value
          and p.added_at=added_value and p.deleted_at is null;
      if entity is null then raise exception 'cover_photo_not_registered'; end if;
      update public.group_trip_sync_state s set cover_photo_id=requested_entity_id,
        cover_version=cover_version+1,updated_at=now()
        where s.group_id=g.id and s.trip_client_id=requested_trip_id;
      ver := ver + 1;
    else
      select p.version into ver from public.group_trip_sync_photos p where p.group_id = g.id
        and p.trip_client_id = requested_trip_id and p.photo_client_id = requested_entity_id for update;
      if ver is null then
        if expected_version is not null then raise exception 'sync_version_conflict'; end if;
        ver := 1;
        insert into public.group_trip_sync_photos(group_id,trip_client_id,photo_client_id,storage_key,
          mime_type,size_bytes,width,height,latitude,longitude,added_at,added_by_user_id)
        values (g.id,requested_trip_id,requested_entity_id,photo_key,mime_value,size_value,width_value,
          height_value,lat_value,lon_value,added_value,uid);
      else
        if exists (select 1 from public.group_trip_sync_photos p where p.group_id=g.id
          and p.trip_client_id=requested_trip_id and p.photo_client_id=requested_entity_id and p.deleted_at is not null)
          then raise exception 'sync_version_conflict'; end if;
        if expected_version is null or expected_version <> ver then raise exception 'sync_version_conflict'; end if;
        if not exists (select 1 from public.group_trip_sync_photos p where p.group_id=g.id
          and p.trip_client_id=requested_trip_id and p.photo_client_id=requested_entity_id
          and (p.added_by_user_id=uid or g.owner_user_id=uid) and p.deleted_at is null)
          then raise exception 'photo_change_forbidden'; end if;
        ver := ver + 1;
        update public.group_trip_sync_photos p set storage_key=photo_key,mime_type=mime_value,
          size_bytes=size_value,width=width_value,height=height_value,latitude=lat_value,longitude=lon_value,
          version=ver,updated_at=now() where p.group_id=g.id and p.trip_client_id=requested_trip_id
            and p.photo_client_id=requested_entity_id;
      end if;
      select jsonb_build_object('id',p.photo_client_id,'storageKey',p.storage_key,'mimeType',p.mime_type,
        'sizeBytes',p.size_bytes,'width',p.width,'height',p.height,'latitude',p.latitude,'longitude',p.longitude,
        'addedAt',p.added_at,'version',p.version) into entity from public.group_trip_sync_photos p
        where p.group_id=g.id and p.trip_client_id=requested_trip_id and p.photo_client_id=requested_entity_id
          and p.deleted_at is null;
    end if;
  elsif requested_action = 'photo.delete' then
    select p.version into ver from public.group_trip_sync_photos p where p.group_id=g.id
      and p.trip_client_id=requested_trip_id and p.photo_client_id=requested_entity_id
      and p.deleted_at is null for update;
    if ver is null or expected_version is null or expected_version <> ver then raise exception 'sync_version_conflict'; end if;
    if not exists (select 1 from public.group_trip_sync_photos p where p.group_id=g.id
      and p.trip_client_id=requested_trip_id and p.photo_client_id=requested_entity_id
      and p.deleted_at is null
      and (p.added_by_user_id=uid or g.owner_user_id=uid)) then raise exception 'photo_delete_forbidden'; end if;
    update public.group_trip_sync_photos p set deleted_at=now(),version=version+1,updated_at=now()
      where p.group_id=g.id and p.trip_client_id=requested_trip_id
        and p.photo_client_id=requested_entity_id and p.deleted_at is null;
    -- Deleting a cover is one atomic command: clear the cover and advance its own
    -- version so the next cover change on this device uses the current revision.
    update public.group_trip_sync_state s set cover_photo_id=null,
      cover_version=cover_version+1,updated_at=now()
      where s.group_id=g.id and s.trip_client_id=requested_trip_id and s.cover_photo_id=requested_entity_id;
    ver := ver + 1; deleted := true; entity := null;
  elsif requested_action like 'expense.%' then
    if exists (select 1 from public.group_trip_sync_state s where s.group_id=g.id
      and s.trip_client_id=requested_trip_id and s.settled_at is not null) then raise exception 'trip_settled'; end if;
    if requested_action in ('expense.create','expense.update') then
      if jsonb_typeof(requested_payload -> 'title') is distinct from 'string'
        or jsonb_typeof(requested_payload -> 'amount') is distinct from 'number'
        or (requested_payload ->> 'amount')::numeric <> trunc((requested_payload ->> 'amount')::numeric)
        or (requested_payload ->> 'amount')::numeric > 9007199254740991
        or jsonb_typeof(requested_payload -> 'payerId') is distinct from 'string'
        or jsonb_typeof(requested_payload -> 'participantIds') is distinct from 'array'
        or jsonb_array_length(requested_payload -> 'participantIds') not between 1 and 100
        or exists (select 1 from jsonb_array_elements(requested_payload -> 'participantIds') x
          where jsonb_typeof(x) <> 'string' or x #>> '{}' = '') then raise exception 'invalid_expense_payload'; end if;
      title_value := requested_payload ->> 'title'; amount_value := (requested_payload ->> 'amount')::bigint;
      payer_value := requested_payload ->> 'payerId';
      select coalesce(jsonb_agg(distinct x.value order by x.value),'[]'::jsonb) into participants
        from jsonb_array_elements_text(requested_payload -> 'participantIds') x(value);
      select e.* into prior_expense from public.group_trip_sync_expenses e where e.group_id=g.id
        and e.trip_client_id=requested_trip_id and e.expense_client_id=requested_entity_id for update;
      ver := prior_expense.version;
      -- An inactive member can remain in the same role on an existing live expense.
      if jsonb_array_length(participants) <> jsonb_array_length(requested_payload -> 'participantIds')
         or not exists (select 1 from public.group_members gm where gm.group_id=g.id
           and gm.client_member_id=payer_value and (gm.status='active'
             or (requested_action='expense.update' and prior_expense.deleted_at is null
               and prior_expense.payer_member_client_id=payer_value)))
         or exists (select 1 from jsonb_array_elements_text(participants) p(value)
           where not exists (select 1 from public.group_members gm where gm.group_id=g.id
             and gm.client_member_id=p.value and (gm.status='active'
               or (requested_action='expense.update' and prior_expense.deleted_at is null
                 and prior_expense.participant_member_client_ids ? p.value)))) then raise exception 'invalid_expense_member'; end if;
      if requested_action = 'expense.create' then
        if ver is not null or expected_version is not null then raise exception 'sync_version_conflict'; end if;
        ver := 1;
        insert into public.group_trip_sync_expenses(group_id,trip_client_id,expense_client_id,title,
          amount_krw,payer_member_client_id,participant_member_client_ids,created_by_user_id)
        values (g.id,requested_trip_id,requested_entity_id,btrim(title_value),amount_value,payer_value,participants,uid);
      else
        if ver is null or expected_version is null or expected_version <> ver then raise exception 'sync_version_conflict'; end if;
        -- Preserve the stored array for an unchanged participant set, including imported records.
        if jsonb_array_length(prior_expense.participant_member_client_ids) = jsonb_array_length(participants)
          and prior_expense.participant_member_client_ids @> participants then
          participants := prior_expense.participant_member_client_ids;
        end if;
        ver := ver + 1;
        update public.group_trip_sync_expenses e set title=btrim(title_value),amount_krw=amount_value,
          payer_member_client_id=payer_value,participant_member_client_ids=participants,version=ver,updated_at=now()
          where e.group_id=g.id and e.trip_client_id=requested_trip_id and e.expense_client_id=requested_entity_id
            and e.deleted_at is null;
        if not found then raise exception 'sync_version_conflict'; end if;
      end if;
      select jsonb_build_object('id',e.expense_client_id,'title',e.title,'amount',e.amount_krw,
        'payerId',e.payer_member_client_id,'participantIds',e.participant_member_client_ids,
        'createdByUserId',e.created_by_user_id,'version',e.version) into entity
        from public.group_trip_sync_expenses e where e.group_id=g.id and e.trip_client_id=requested_trip_id
          and e.expense_client_id=requested_entity_id;
    else
      select e.version into ver from public.group_trip_sync_expenses e where e.group_id=g.id
        and e.trip_client_id=requested_trip_id and e.expense_client_id=requested_entity_id and e.deleted_at is null for update;
      if ver is null or expected_version is null or expected_version <> ver then raise exception 'sync_version_conflict'; end if;
      update public.group_trip_sync_expenses e set deleted_at=now(),version=version+1,updated_at=now()
        where e.group_id=g.id and e.trip_client_id=requested_trip_id and e.expense_client_id=requested_entity_id;
      ver := ver + 1; deleted := true; entity := null;
    end if;
  else
    select s.settlement_version,s.settled_at into ver,settlement_value from public.group_trip_sync_state s
      where s.group_id=g.id and s.trip_client_id=requested_trip_id for update;
    if expected_version is null or expected_version <> ver then raise exception 'sync_version_conflict'; end if;
    if requested_action='settlement.complete' then
      if settlement_value is not null then raise exception 'settlement_already_complete'; end if;
      settlement_value := clock_timestamp();
    else
      if settlement_value is null then raise exception 'settlement_not_complete'; end if;
      settlement_value := null;
    end if;
    ver := ver + 1;
    update public.group_trip_sync_state s set settled_at=settlement_value,settlement_version=ver,updated_at=now()
      where s.group_id=g.id and s.trip_client_id=requested_trip_id;
    entity := jsonb_build_object('tripId',requested_trip_id,'settledAt',settlement_value,'version',ver);
  end if;

  update public.group_trip_sync_revisions r set revision=r.revision+1,updated_at=now()
    where r.group_id=g.id returning r.revision into rev;
  insert into public.group_sync_events(group_id,trip_client_id,entity_type,entity_client_id,action,
    entity_version,group_revision,actor_user_id)
  values (g.id,requested_trip_id,case when requested_action like 'photo.%' then 'photo'
    when requested_action like 'expense.%' then 'expense' else 'settlement' end,
    requested_entity_id,requested_action,ver,rev,uid) returning id into event_uuid;
  if requested_action like 'photo.%' then entity := coalesce(entity,'null'::jsonb) || jsonb_build_object(
    'coverPhotoId',(select s.cover_photo_id from public.group_trip_sync_state s
      where s.group_id=g.id and s.trip_client_id=requested_trip_id)); end if;
  result := jsonb_build_object('eventId',event_uuid,'groupId',g.id,'tripId',requested_trip_id,
    'groupRevision',rev,'entity',entity,'entityVersion',ver,'deleted',deleted,
    'coverVersion',(select s.cover_version from public.group_trip_sync_state s
      where requested_action like 'photo.%' and s.group_id=g.id and s.trip_client_id=requested_trip_id));
  insert into public.group_sync_idempotency(actor_user_id,idempotency_key,request_hash,result)
    values (uid,idempotency_key,req_hash,result);
  return result;
end;
$$;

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
  -- Use the same saved roster and order as the app's group snapshot.
  if exists(with saved_members as (
    select m.value->>'id' as client_member_id, m.ordinality
    from jsonb_array_elements(g.client_snapshot #> '{group,members}') with ordinality as m(value, ordinality)
  ), expenses as (
    select e.expense_client_id, e.payer_member_client_id, e.participant_member_client_ids, e.amount_krw
    from public.group_trip_sync_expenses e
    where e.group_id=g.id and e.trip_client_id=requested_trip_id and e.deleted_at is null
  ), shares as (
    select p.member_id, m.ordinality,
      e.amount_krw / jsonb_array_length(e.participant_member_client_ids)
      + case when row_number() over(partition by e.expense_client_id order by m.ordinality)
        <= mod(e.amount_krw, jsonb_array_length(e.participant_member_client_ids)) then 1 else 0 end as share
    from expenses e cross join lateral jsonb_array_elements_text(e.participant_member_client_ids) p(member_id)
    left join saved_members m on m.client_member_id=p.member_id
  ), expected as (
    select m.client_member_id,
      coalesce((select sum(e.amount_krw) from expenses e where e.payer_member_client_id=m.client_member_id),0)
      - coalesce((select sum(s.share) from shares s where s.member_id=m.client_member_id),0) as balance
    from saved_members m
  ), sent as (
    select m.client_member_id,
      sum(case when t->>'toMemberId'=m.client_member_id then (t->>'amount')::bigint else 0 end)
      - sum(case when t->>'fromMemberId'=m.client_member_id then (t->>'amount')::bigint else 0 end) as balance
    from saved_members m cross join jsonb_array_elements(requested_transfers) t group by m.client_member_id
  )
    select 1 from expected e join sent s using(client_member_id) where e.balance<>s.balance
    union all
    select 1 from shares where ordinality is null
    union all
    select 1 from expenses e where not exists (
      select 1 from saved_members m where m.client_member_id=e.payer_member_client_id
    )
  ) then raise exception 'settlement_transfer_plan_mismatch'; end if;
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

commit;
