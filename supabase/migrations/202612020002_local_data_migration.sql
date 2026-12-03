begin;

-- Pre-account expenses have no account-level creator. The migration actor is
-- recorded independently in the existing audit and sync events.
alter table public.group_trip_sync_expenses alter column created_by_user_id drop not null;

create table public.local_data_migrations (
  request_id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  payload_hash bytea not null,
  verified_at timestamptz,
  receipt jsonb,
  unique (request_id, user_id)
);

create table public.local_data_migration_groups (
  request_id uuid not null,
  user_id uuid not null,
  source_id text not null,
  group_id uuid not null unique default gen_random_uuid(),
  source_group jsonb,
  primary key (request_id, source_id),
  unique (user_id, source_id),
  foreign key (request_id, user_id) references public.local_data_migrations(request_id, user_id) on delete cascade
);

create table public.local_data_migration_photos (
  group_id uuid not null references public.local_data_migration_groups(group_id) on delete cascade,
  source_key text not null,
  storage_key text primary key
);

alter table public.local_data_migrations enable row level security;
alter table public.local_data_migration_groups enable row level security;
alter table public.local_data_migration_photos enable row level security;
revoke all on public.local_data_migrations, public.local_data_migration_groups,
  public.local_data_migration_photos from public, anon, authenticated;

create function public.can_upload_local_migration_photo(object_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.local_data_migration_photos p
    join public.local_data_migration_groups g using (group_id)
    join public.local_data_migrations j using (request_id)
    where p.storage_key = object_name and j.user_id = auth.uid() and j.verified_at is null
  );
$$;

create policy moyeogo_trip_photo_migration_insert on storage.objects
  for insert to authenticated with check (
    bucket_id = 'moyeogo-trip-photos' and public.can_upload_local_migration_photo(name)
  );

create function public.get_local_data_migration(expected_user_id uuid, requested_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare job public.local_data_migrations%rowtype;
begin
  if auth.uid() is null or auth.uid() is distinct from expected_user_id then
    raise exception 'authentication_required';
  end if;
  select * into job from public.local_data_migrations j
    where j.request_id = requested_id and j.user_id = expected_user_id;
  if not found then return null; end if;
  if job.verified_at is not null then return job.receipt; end if;
  return jsonb_build_object(
    'requestId', job.request_id, 'userId', job.user_id, 'verified', false,
    'photoPaths', coalesce(jsonb_object_agg(p.source_key, p.storage_key)
      filter (where p.storage_key is not null), '{}'::jsonb),
    'storedPaths', coalesce(jsonb_agg(p.storage_key order by p.storage_key)
      filter (where o.name is not null), '[]'::jsonb)
  )
  from public.local_data_migration_groups g
  left join public.local_data_migration_photos p using (group_id)
  left join storage.objects o on o.bucket_id = 'moyeogo-trip-photos' and o.name = p.storage_key
    and o.metadata ->> 'mimetype' in ('image/jpeg','image/png','image/webp','image/heic','image/heif')
    and case when o.metadata ->> 'size' ~ '^[0-9]{1,8}$'
      then (o.metadata ->> 'size')::integer between 1 and 20971520 else false end
  where g.request_id = job.request_id;
end;
$$;

create function public.prepare_local_data_migration(
  expected_user_id uuid, requested_id uuid, requested_groups jsonb, include_photos boolean, include_location boolean
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  job public.local_data_migrations%rowtype;
  payload_hash_value bytea;
  source_group jsonb; trip jsonb; expense jsonb; photo jsonb; member jsonb;
  member_ids jsonb; participant_ids jsonb;
  source_id_value text; group_id_value uuid;
  id_pattern constant text := '^[A-Za-z0-9_-]{1,128}$';
  date_pattern constant text := '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,3})?(Z|[+-][0-9]{2}:[0-9]{2})$';
begin
  if auth.uid() is null or auth.uid() is distinct from expected_user_id then
    raise exception 'authentication_required';
  end if;
  if requested_id is null or include_photos is null or include_location is null
    or (include_location and not include_photos)
    or jsonb_typeof(requested_groups) is distinct from 'array'
    or jsonb_array_length(requested_groups) = 0 or octet_length(requested_groups::text) > 1000000 then
    raise exception 'invalid_migration_payload';
  end if;

  payload_hash_value := extensions.digest(jsonb_build_array(requested_groups, include_photos, include_location)::text, 'sha256');
  -- Unique insertion serializes concurrent preparation of the same request, even before a row exists.
  insert into public.local_data_migrations(request_id, user_id, payload_hash)
    values (requested_id, expected_user_id, payload_hash_value) on conflict (request_id) do nothing;
  if not found then
    select * into job from public.local_data_migrations j
      where j.request_id = requested_id for update;
    if job.user_id is distinct from expected_user_id then raise exception 'migration_conflict'; end if;
    if job.payload_hash is distinct from payload_hash_value then raise exception 'migration_payload_changed'; end if;
    return public.get_local_data_migration(expected_user_id, requested_id);
  end if;

  -- Deterministic source order also avoids deadlocks between overlapping batches.
  for source_group in select value from jsonb_array_elements(requested_groups) order by value ->> 'id' loop
    source_id_value := source_group ->> 'id';
    if jsonb_typeof(source_group) is distinct from 'object'
      or (source_group - array['id','name','members','ownerMemberId','trips']) <> '{}'::jsonb
      or jsonb_typeof(source_group -> 'id') is distinct from 'string'
      or coalesce(source_id_value !~ id_pattern, true)
      or jsonb_typeof(source_group -> 'name') is distinct from 'string'
      or length(btrim(source_group ->> 'name')) not between 1 and 120
      or jsonb_typeof(source_group -> 'members') is distinct from 'array'
      or jsonb_typeof(source_group -> 'trips') is distinct from 'array' then
      raise exception 'invalid_migration_group';
    end if;

    member_ids := '{}'::jsonb;
    for member in select value from jsonb_array_elements(source_group -> 'members') loop
      if jsonb_typeof(member) is distinct from 'object' or (member - array['id','name']) <> '{}'::jsonb
        or jsonb_typeof(member -> 'id') is distinct from 'string' or (member ->> 'id') !~ id_pattern
        or member_ids ? (member ->> 'id') or jsonb_typeof(member -> 'name') is distinct from 'string'
        or length(btrim(member ->> 'name')) not between 1 and 120 then raise exception 'invalid_migration_member'; end if;
      member_ids := member_ids || jsonb_build_object(member ->> 'id', true);
    end loop;
    if jsonb_typeof(source_group -> 'ownerMemberId') is distinct from 'string'
      or not (member_ids ? (source_group ->> 'ownerMemberId')) then raise exception 'invalid_migration_owner'; end if;

    insert into public.local_data_migration_groups(request_id, user_id, source_id, source_group)
      values (requested_id, expected_user_id, source_id_value, source_group) on conflict (user_id, source_id) do nothing
      returning group_id into group_id_value;
    if not found then raise exception 'migration_source_conflict'; end if;
    if exists (select 1 from jsonb_array_elements(source_group -> 'trips') t group by t ->> 'id' having count(*) > 1) then
      raise exception 'duplicate_migration_trip';
    end if;
    for trip in select value from jsonb_array_elements(source_group -> 'trips') loop
      if jsonb_typeof(trip) is distinct from 'object'
        or (trip - array['id','name','destination','detailAddress','dateRange','treasurerId','startedAt','endedAt',
          'settledAt','expenses','photos','coverPhotoId']) <> '{}'::jsonb
        or jsonb_typeof(trip -> 'id') is distinct from 'string' or (trip ->> 'id') !~ id_pattern
        or jsonb_typeof(trip -> 'name') is distinct from 'string'
        or jsonb_typeof(trip -> 'destination') is distinct from 'string'
        or jsonb_typeof(trip -> 'detailAddress') is distinct from 'string'
        or jsonb_typeof(trip -> 'dateRange') is distinct from 'string'
        or jsonb_typeof(trip -> 'treasurerId') is distinct from 'string' or not (member_ids ? (trip ->> 'treasurerId'))
        or jsonb_typeof(trip -> 'expenses') is distinct from 'array'
        or jsonb_typeof(trip -> 'photos') is distinct from 'array' then raise exception 'invalid_migration_trip'; end if;
      if exists (
        select 1 from jsonb_each(trip) t where t.key in ('startedAt','endedAt','settledAt')
          and (jsonb_typeof(t.value) <> 'string' or (t.value #>> '{}') !~ date_pattern)
      ) then raise exception 'invalid_migration_trip_date'; end if;
      perform (trip ->> 'startedAt')::timestamptz, (trip ->> 'endedAt')::timestamptz, (trip ->> 'settledAt')::timestamptz;
      if exists (select 1 from jsonb_array_elements(trip -> 'expenses') e group by e ->> 'id' having count(*) > 1) then
        raise exception 'duplicate_migration_expense';
      end if;
      for expense in select value from jsonb_array_elements(trip -> 'expenses') loop
        participant_ids := expense -> 'participantIds';
        if jsonb_typeof(expense) is distinct from 'object'
          or (expense - array['id','title','amount','payerId','participantIds']) <> '{}'::jsonb
          or jsonb_typeof(expense -> 'id') is distinct from 'string' or (expense ->> 'id') !~ id_pattern
          or jsonb_typeof(expense -> 'title') is distinct from 'string' or length(btrim(expense ->> 'title')) not between 1 and 160
          or jsonb_typeof(expense -> 'amount') is distinct from 'number'
          or (expense ->> 'amount') !~ '^[1-9][0-9]{0,15}$' or (expense ->> 'amount')::numeric > 9007199254740991
          or jsonb_typeof(expense -> 'payerId') is distinct from 'string' or not (member_ids ? (expense ->> 'payerId'))
          or jsonb_typeof(participant_ids) is distinct from 'array' or jsonb_array_length(participant_ids) = 0
          or exists (select 1 from jsonb_array_elements(participant_ids) p
            where jsonb_typeof(p) <> 'string' or not (member_ids ? (p #>> '{}')))
          or exists (select 1 from jsonb_array_elements(participant_ids) p group by p having count(*) > 1) then
          raise exception 'invalid_migration_expense';
        end if;
      end loop;
      if (not include_photos and jsonb_array_length(trip -> 'photos') > 0)
        or (trip ? 'coverPhotoId' and (jsonb_typeof(trip -> 'coverPhotoId') <> 'string'
          or not exists (select 1 from jsonb_array_elements(trip -> 'photos') p where p ->> 'id' = trip ->> 'coverPhotoId'))) then
        raise exception 'invalid_migration_cover';
      end if;
      for photo in select value from jsonb_array_elements(trip -> 'photos') loop
        if jsonb_typeof(photo) is distinct from 'object'
          or (photo - array['id','addedAt','latitude','longitude']) <> '{}'::jsonb
          or jsonb_typeof(photo -> 'id') is distinct from 'string' or (photo ->> 'id') !~ id_pattern
          or jsonb_typeof(photo -> 'addedAt') is distinct from 'string' or (photo ->> 'addedAt') !~ date_pattern
          or ((photo ? 'latitude' or photo ? 'longitude') and (not include_location
            or jsonb_typeof(photo -> 'latitude') is distinct from 'number'
            or jsonb_typeof(photo -> 'longitude') is distinct from 'number'
            or abs((photo ->> 'latitude')::numeric) > 90 or abs((photo ->> 'longitude')::numeric) > 180)) then
          raise exception 'invalid_migration_photo';
        end if;
        perform (photo ->> 'addedAt')::timestamptz;
        insert into public.local_data_migration_photos(group_id, source_key, storage_key)
          values (group_id_value, source_id_value || '/' || (trip ->> 'id') || '/' || (photo ->> 'id'),
            group_id_value::text || '/' || (trip ->> 'id') || '/' || (photo ->> 'id'));
      end loop;
    end loop;
  end loop;
  return public.get_local_data_migration(expected_user_id, requested_id);
end;
$$;

create function public.finish_local_data_migration(expected_user_id uuid, requested_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  job public.local_data_migrations%rowtype;
  source public.local_data_migration_groups%rowtype;
  status_doc jsonb; source_group jsonb; saved_group jsonb; source_trip jsonb; trip jsonb;
  photo jsonb; expense jsonb; member jsonb; trips jsonb; photos jsonb; expenses jsonb;
  trip_maps jsonb; member_maps jsonb; group_maps jsonb := '[]'::jsonb; sync_snapshot jsonb;
  old_start_setting text; old_settlement_setting text;
  owner_id text; member_id uuid; trip_id text; object_key text; object_metadata jsonb;
  member_order integer; event_revision bigint; settled_at_value timestamptz; input_version_value bigint;
  is_owner boolean;
begin
  if auth.uid() is null or auth.uid() is distinct from expected_user_id then
    raise exception 'authentication_required';
  end if;
  select * into job from public.local_data_migrations j
    where j.request_id = requested_id and j.user_id = expected_user_id for update;
  if not found then raise exception 'migration_not_found'; end if;
  if job.verified_at is not null then return job.receipt; end if;
  status_doc := public.get_local_data_migration(expected_user_id, requested_id);
  if exists (select 1 from jsonb_each_text(status_doc -> 'photoPaths') p
      where not ((status_doc -> 'storedPaths') ? p.value)) then
    raise exception 'migration_photos_incomplete';
  end if;

  old_start_setting := current_setting('moyeogo.server_trip_start', true);
  old_settlement_setting := current_setting('app.moyeogo_settlement_input_version', true);
  for source in select * from public.local_data_migration_groups g
      where g.request_id = requested_id order by g.source_id loop
    source_group := source.source_group;
    owner_id := source_group ->> 'ownerMemberId';
    trips := '[]'::jsonb;
    for source_trip in select value from jsonb_array_elements(source_group -> 'trips') loop
      trip_id := source_trip ->> 'id';
      photos := '[]'::jsonb;
      for photo in select value from jsonb_array_elements(source_trip -> 'photos') loop
        object_key := source.group_id::text || '/' || trip_id || '/' || (photo ->> 'id');
        select o.metadata into strict object_metadata from storage.objects o
          where o.bucket_id = 'moyeogo-trip-photos' and o.name = object_key;
        photos := photos || jsonb_build_array(photo || jsonb_build_object('uri', '', 'storageKey', object_key,
          'mimeType', object_metadata ->> 'mimetype', 'sizeBytes', (object_metadata ->> 'size')::integer, 'version', 1));
      end loop;
      select coalesce(jsonb_agg(value || jsonb_build_object('version', 1)
        order by ordinal), '[]'::jsonb) into expenses
        from jsonb_array_elements(source_trip -> 'expenses') with ordinality as rows(value, ordinal);
      trips := trips || jsonb_build_array(source_trip || jsonb_build_object('photos', photos, 'expenses', expenses));
    end loop;
    saved_group := source_group || jsonb_build_object('id', source.group_id, 'trips', trips);
    perform set_config('moyeogo.server_trip_start', 'on', true);
    insert into public.groups(id, name, owner_user_id, client_group_id, client_snapshot)
      values (source.group_id, source_group ->> 'name', expected_user_id, source.group_id::text,
        jsonb_build_object('version', 1, 'group', saved_group));
    perform set_config('moyeogo.server_trip_start', coalesce(old_start_setting, ''), true);
    member_maps := '[]'::jsonb;
    member_order := 0;
    for member in select value from jsonb_array_elements(source_group -> 'members') loop
      is_owner := member ->> 'id' = owner_id;
      if is_owner then
        -- The groups insert trigger already created this account's only owner row.
        update public.group_members gm set client_member_id = member ->> 'id',
          display_name = member ->> 'name', sort_order = member_order
          where gm.group_id = source.group_id and gm.role = 'owner' and gm.status = 'active'
            and gm.user_id = expected_user_id returning gm.id into strict member_id;
      else
        insert into public.group_members(group_id, client_member_id, display_name, role, status, sort_order)
          values (source.group_id, member ->> 'id', member ->> 'name', 'member', 'active', member_order)
          returning id into member_id;
      end if;
      member_maps := member_maps || jsonb_build_array(jsonb_build_object(
        'sourceId', member ->> 'id', 'memberId', member ->> 'id', 'memberDbId', member_id));
      member_order := member_order + 1;
    end loop;
    if not exists (select 1 from public.groups g where g.id = source.group_id and g.owner_user_id = expected_user_id
        and g.client_snapshot -> 'group' = saved_group)
      or (select count(*) from public.group_members gm where gm.group_id = source.group_id
        and gm.role = 'owner' and gm.status = 'active' and gm.user_id = expected_user_id and gm.client_member_id = owner_id) <> 1
      or exists (select 1 from public.group_members gm where gm.group_id = source.group_id and gm.role <> 'owner'
        and (gm.user_id is not null or gm.invited_user_id is not null))
      or (select jsonb_agg(jsonb_build_object('id', gm.client_member_id, 'name', gm.display_name) order by gm.sort_order)
        from public.group_members gm where gm.group_id = source.group_id) is distinct from source_group -> 'members' then
      raise exception 'migration_group_verification_failed';
    end if;

    event_revision := 0;
    trip_maps := '[]'::jsonb;
    for trip in select value from jsonb_array_elements(trips) loop
      trip_id := trip ->> 'id';
      insert into public.group_trip_sync_state(group_id, trip_client_id, cover_photo_id, cover_version)
        values (source.group_id, trip_id, trip ->> 'coverPhotoId', case when trip ? 'coverPhotoId' then 1 else 0 end);
      for expense in select value from jsonb_array_elements(trip -> 'expenses') loop
        event_revision := event_revision + 1;
        insert into public.group_trip_sync_expenses(group_id, trip_client_id, expense_client_id, title, amount_krw,
          payer_member_client_id, participant_member_client_ids, created_by_user_id, created_at)
          values (source.group_id, trip_id, expense ->> 'id', expense ->> 'title', (expense ->> 'amount')::bigint,
            expense ->> 'payerId', expense -> 'participantIds', null,
            statement_timestamp() + event_revision * interval '1 microsecond');
        insert into public.group_sync_events(group_id, trip_client_id, entity_type, entity_client_id, action,
          entity_version, group_revision, actor_user_id)
          values (source.group_id, trip_id, 'expense', expense ->> 'id', 'expense.create', 1, event_revision, expected_user_id);
      end loop;
      for photo in select value from jsonb_array_elements(trip -> 'photos') loop
        insert into public.group_trip_sync_photos(group_id, trip_client_id, photo_client_id, storage_key,
          mime_type, size_bytes, latitude, longitude, added_at, added_by_user_id)
          values (source.group_id, trip_id, photo ->> 'id', photo ->> 'storageKey', photo ->> 'mimeType',
            (photo ->> 'sizeBytes')::bigint, (photo ->> 'latitude')::double precision,
            (photo ->> 'longitude')::double precision, (photo ->> 'addedAt')::timestamptz, expected_user_id);
      end loop;
      settled_at_value := (trip ->> 'settledAt')::timestamptz;
      if settled_at_value is not null then
        select s.input_version into strict input_version_value from public.group_trip_sync_state s
          where s.group_id = source.group_id and s.trip_client_id = trip_id;
        perform set_config('app.moyeogo_settlement_input_version', input_version_value::text, true);
        update public.group_trip_sync_state s set settled_at = settled_at_value, settlement_version = 1
          where s.group_id = source.group_id and s.trip_client_id = trip_id;
        perform set_config('app.moyeogo_settlement_input_version', coalesce(old_settlement_setting, ''), true);
        event_revision := event_revision + 1;
        insert into public.group_sync_events(group_id, trip_client_id, entity_type, entity_client_id, action,
          entity_version, group_revision, actor_user_id)
          values (source.group_id, trip_id, 'settlement', trip_id, 'settlement.complete', 1, event_revision, expected_user_id);
      end if;
      sync_snapshot := public.load_group_trip_sync_snapshot(source.group_id, trip_id);
      if sync_snapshot is null or sync_snapshot ->> 'coverPhotoId' is distinct from trip ->> 'coverPhotoId'
        or (sync_snapshot ->> 'settledAt')::timestamptz is distinct from settled_at_value
        or jsonb_strip_nulls(sync_snapshot -> 'expenses') is distinct from trip -> 'expenses'
        or jsonb_array_length(sync_snapshot -> 'photos') <> jsonb_array_length(trip -> 'photos')
        or exists (select 1 from jsonb_array_elements(trip -> 'photos') p
          where not exists (select 1 from jsonb_array_elements(sync_snapshot -> 'photos') actual
            where actual @> (p - array['uri','addedAt','latitude','longitude'])
            and (actual ->> 'addedAt')::timestamptz = (p ->> 'addedAt')::timestamptz
            and (actual ->> 'latitude')::double precision is not distinct from (p ->> 'latitude')::double precision
            and (actual ->> 'longitude')::double precision is not distinct from (p ->> 'longitude')::double precision)) then
        raise exception 'migration_trip_verification_failed';
      end if;
      trip_maps := trip_maps || jsonb_build_array(jsonb_build_object(
        'sourceId', trip_id, 'tripId', trip_id, 'startedAt', trip ->> 'startedAt', 'endedAt', trip ->> 'endedAt',
        'settledAt', trip ->> 'settledAt',
        'expenses', coalesce((select jsonb_agg(jsonb_build_object('sourceId', e ->> 'id', 'expenseId', e ->> 'id'))
          from jsonb_array_elements(trip -> 'expenses') e), '[]'::jsonb),
        'photos', coalesce((select jsonb_object_agg(p ->> 'id', p ->> 'storageKey')
          from jsonb_array_elements(trip -> 'photos') p), '{}'::jsonb)));
    end loop;
    insert into public.group_trip_sync_revisions(group_id, revision) values (source.group_id, event_revision);
    group_maps := group_maps || jsonb_build_array(jsonb_build_object('sourceId', source.source_id,
      'groupId', source.group_id, 'ownerMemberId', owner_id, 'members', member_maps, 'trips', trip_maps));
  end loop;
  update public.local_data_migration_groups g set source_group = null where g.request_id = requested_id;
  status_doc := status_doc || jsonb_build_object('verified', true, 'groups', group_maps);
  update public.local_data_migrations j set verified_at = clock_timestamp(), receipt = status_doc
    where j.request_id = requested_id;
  return status_doc;
end;
$$;

revoke all on function public.can_upload_local_migration_photo(text), public.get_local_data_migration(uuid, uuid),
  public.prepare_local_data_migration(uuid, uuid, jsonb, boolean, boolean),
  public.finish_local_data_migration(uuid, uuid) from public, anon;
grant execute on function public.can_upload_local_migration_photo(text), public.get_local_data_migration(uuid, uuid),
  public.prepare_local_data_migration(uuid, uuid, jsonb, boolean, boolean),
  public.finish_local_data_migration(uuid, uuid) to authenticated;

-- Imported rosters retain their saved order. Resolve the authenticated owner from
-- membership on subsequent edits, while new groups still select the first row.
create or replace function public.save_group_snapshot(
  requested_group_id text,
  requested_name text,
  requested_members jsonb,
  requested_snapshot jsonb
) returns boolean language plpgsql security definer set search_path = '' as $$
declare
  current_user_id uuid := auth.uid();
  saved_group_id uuid;
  member_item jsonb;
  member_count integer;
  owner_order integer;
  saved_owner_marker text;
  friend_user_id uuid;
  existing_member public.group_members%rowtype;
  saved_member_id uuid;
  omitted_member public.group_members%rowtype;
  owner_client_member_id text;
begin
  if current_user_id is null then raise exception 'authentication_required'; end if;
  if requested_group_id is null or length(requested_group_id) not between 1 and 128
     or requested_name is null or length(btrim(requested_name)) not between 1 and 120
     or jsonb_typeof(requested_members) is distinct from 'array' or jsonb_array_length(requested_members) < 1
     or jsonb_typeof(requested_snapshot) is distinct from 'object'
     or requested_snapshot ->> 'version' is distinct from '1'
     or jsonb_typeof(requested_snapshot -> 'group') is distinct from 'object'
     or requested_snapshot #>> '{group,id}' is distinct from requested_group_id
     or btrim(requested_snapshot #>> '{group,name}') is distinct from btrim(requested_name)
     or jsonb_typeof(requested_snapshot #> '{group,members}') is distinct from 'array'
     or jsonb_array_length(requested_snapshot #> '{group,members}') <> jsonb_array_length(requested_members)
     or jsonb_typeof(requested_snapshot #> '{group,trips}') is distinct from 'array'
     or octet_length(requested_snapshot::text) > 1000000 then
    raise exception 'invalid_group_snapshot';
  end if;
  if (select count(*) from jsonb_array_elements(requested_members) m
      where jsonb_typeof(m) <> 'object' or nullif(btrim(m ->> 'member_id'), '') is null
        or nullif(btrim(m ->> 'display_name'), '') is null
        or length(btrim(m ->> 'member_id')) > 128 or length(btrim(m ->> 'display_name')) > 120)
      > 0 then raise exception 'invalid_group_member'; end if;
  select gm.client_member_id, g.client_snapshot #>> '{group,ownerMemberId}' into owner_client_member_id, saved_owner_marker
  from public.groups g
  join public.group_members gm on gm.group_id = g.id and gm.user_id = current_user_id and gm.role = 'owner' and gm.status = 'active'
  where g.owner_user_id = current_user_id and g.client_group_id = requested_group_id
  for no key update of g;
  if not found and jsonb_array_length(requested_members) < 2 then raise exception 'invalid_group_snapshot'; end if;
  owner_client_member_id := coalesce(owner_client_member_id, btrim(requested_members -> 0 ->> 'member_id'));
  select (ordinal - 1)::integer into owner_order
  from jsonb_array_elements(requested_members) with ordinality as rows(value, ordinal)
  where btrim(value ->> 'member_id') = owner_client_member_id;
  if not found then raise exception 'group_owner_member_missing'; end if;
  if saved_owner_marker is null and owner_order <> 0 then raise exception 'owner_must_be_first_member'; end if;
  if requested_snapshot #>> '{group,ownerMemberId}' is distinct from saved_owner_marker then
    raise exception 'group_owner_member_mismatch';
  end if;
  if exists (
    select 1 from jsonb_array_elements(requested_members) m
    where exists (select 1 from jsonb_array_elements(requested_members) other
      where btrim(other ->> 'member_id') <> btrim(m ->> 'member_id')
      and lower(btrim(other ->> 'display_name')) = lower(btrim(m ->> 'display_name')))
      and (saved_owner_marker is null or not exists (
        select 1 from public.group_members gm
        join public.groups g on g.id = gm.group_id
        where g.owner_user_id = current_user_id and g.client_group_id = requested_group_id
          and gm.client_member_id = btrim(m ->> 'member_id')
          and btrim(gm.display_name) = btrim(m ->> 'display_name')))
  ) or exists (
    select 1 from jsonb_array_elements(requested_members) m
    group by btrim(m ->> 'member_id') having count(*) > 1
  ) then raise exception 'duplicate_group_member'; end if;
  if exists (
    select 1 from jsonb_array_elements(requested_members) with ordinality as requested(item, ordinal)
    join jsonb_array_elements(requested_snapshot #> '{group,members}') with ordinality as snapshot(item, ordinal)
      using (ordinal)
    where btrim(requested.item ->> 'member_id') is distinct from snapshot.item ->> 'id'
      or btrim(requested.item ->> 'display_name') is distinct from btrim(snapshot.item ->> 'name')
  ) then raise exception 'snapshot_member_mismatch'; end if;

  insert into public.groups(name, owner_user_id, client_group_id, client_snapshot)
  values (btrim(requested_name), current_user_id, requested_group_id, requested_snapshot)
  on conflict (owner_user_id, client_group_id) where client_group_id is not null
  do update set name = excluded.name, client_snapshot = excluded.client_snapshot, updated_at = now()
  where public.groups.owner_user_id = current_user_id
  returning id into saved_group_id;
  if saved_group_id is null then raise exception 'group_not_found_or_not_owner'; end if;


  for omitted_member in
    select gm.* from public.group_members gm
    where gm.group_id = saved_group_id and gm.client_member_id is not null and gm.role = 'member'
      and not exists (select 1 from jsonb_array_elements(requested_members) m where btrim(m ->> 'member_id') = gm.client_member_id)
  loop
    if omitted_member.user_id is not null or omitted_member.status = 'pending' then
      raise exception 'cannot_remove_linked_group_member';
    end if;
    if omitted_member.status = 'removed' then continue; end if;
    if exists (
      select 1 from jsonb_array_elements(requested_snapshot #> '{group,trips}') t
      where t ->> 'treasurerId' = omitted_member.client_member_id
        or exists (
          select 1 from jsonb_array_elements(t -> 'expenses') e
          where e ->> 'payerId' = omitted_member.client_member_id or (e -> 'participantIds') ? omitted_member.client_member_id
        )
    ) or exists (
      select 1 from public.group_trip_sync_expenses e where e.group_id = saved_group_id and e.deleted_at is null
        and (e.payer_member_client_id = omitted_member.client_member_id
          or e.participant_member_client_ids ? omitted_member.client_member_id)
    ) then raise exception 'cannot_remove_referenced_group_member'; end if;
    delete from public.group_members where id = omitted_member.id and status = 'active' and user_id is null;
  end loop;

  update public.group_members set client_member_id = owner_client_member_id,
    display_name = requested_snapshot #>> array['group','members',owner_order::text,'name'],
    sort_order = owner_order, updated_at = now()
  where group_id = saved_group_id and user_id = current_user_id and role = 'owner' and status = 'active'
    and (client_member_id is null or client_member_id = owner_client_member_id);
  if not found then raise exception 'group_owner_member_missing'; end if;

  for member_item, member_count in
    select value, (ordinal - 1)::integer from jsonb_array_elements(requested_members) with ordinality as rows(value, ordinal)
    where btrim(value ->> 'member_id') <> owner_client_member_id
  loop
    friend_user_id := nullif(member_item ->> 'friend_user_id', '')::uuid;
    select gm.* into existing_member from public.group_members gm
    where gm.group_id = saved_group_id and gm.client_member_id = btrim(member_item ->> 'member_id')
    for update;
    if found then
      if existing_member.role <> 'member' or (friend_user_id is not null
        and friend_user_id is distinct from coalesce(existing_member.user_id, existing_member.invited_user_id)) then
        raise exception 'member_already_linked_to_another_account';
      end if;
      update public.group_members
      set display_name = requested_snapshot #>> array['group','members',member_count::text,'name'], sort_order = member_count, updated_at = now()
      where id = existing_member.id
        and (display_name, sort_order) is distinct from (requested_snapshot #>> array['group','members',member_count::text,'name'], member_count);
      continue;
    end if;

    if friend_user_id = current_user_id then raise exception 'cannot_invite_self'; end if;
    if friend_user_id is not null then
      if exists (
        select 1 from public.group_members gm where gm.group_id = saved_group_id
          and (gm.user_id = friend_user_id or gm.invited_user_id = friend_user_id)
      ) then raise exception 'invitation_account_already_in_group'; end if;
      if not exists (
        select 1 from public.friend_requests fr
        where fr.status = 'accepted' and least(fr.requester_user_id, fr.addressee_user_id) = least(current_user_id, friend_user_id)
          and greatest(fr.requester_user_id, fr.addressee_user_id) = greatest(current_user_id, friend_user_id)
      ) then raise exception 'invitee_must_be_an_accepted_friend'; end if;
    end if;

    insert into public.group_members(group_id, client_member_id, invited_user_id, display_name, role, status, sort_order)
    values (saved_group_id, btrim(member_item ->> 'member_id'), friend_user_id,
      requested_snapshot #>> array['group','members',member_count::text,'name'], 'member', case when friend_user_id is null then 'active' else 'pending' end, member_count)
    returning id into saved_member_id;
    if friend_user_id is not null then
      insert into public.group_member_invitations(group_id, group_member_id, invited_user_id, created_by_user_id)
      values (saved_group_id, saved_member_id, friend_user_id, current_user_id);
    end if;
  end loop;
  return true;
end;
$$;

notify pgrst, 'reload schema';
commit;
