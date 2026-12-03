begin;

-- Photo access and cleanup require operation-aware policies from the Storage API.
create schema moyeogo_photo_private;
revoke all on schema moyeogo_photo_private from public, anon, authenticated;

create table moyeogo_photo_private.cleanup_claims (
  storage_key text primary key
);
create table moyeogo_photo_private.cancelled_uploads (
  storage_key text primary key,
  group_id uuid not null references public.groups(id) on delete cascade
);
revoke all on moyeogo_photo_private.cleanup_claims, moyeogo_photo_private.cancelled_uploads from public, anon, authenticated;
create unique index group_trip_sync_photos_storage_key on public.group_trip_sync_photos(storage_key);

create function moyeogo_photo_private.has_trip(snapshot jsonb, trip_id text)
returns boolean language sql immutable set search_path = '' as $$
  select exists (
    select 1
    from jsonb_array_elements(case when jsonb_typeof(snapshot #> '{group,trips}') = 'array'
      then snapshot #> '{group,trips}' else '[]'::jsonb end) as t(value)
    where t.value ->> 'id' = trip_id
  );
$$;

create function moyeogo_photo_private.can_remove_tombstone(object_key text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.group_trip_sync_photos p
    join public.groups g on g.id = p.group_id
    join public.group_members m on m.group_id = p.group_id
    where p.storage_key = object_key and p.deleted_at is not null
      and m.user_id = (select auth.uid()) and m.status = 'active'
      and (p.added_by_user_id = m.user_id or g.owner_user_id = m.user_id)
  );
$$;

create function moyeogo_photo_private.can_write_unregistered(object_key text)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin
  if object_key !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[A-Za-z0-9_-]{1,128}/[A-Za-z0-9_-]{1,128}$' then
    return false;
  end if;
  -- Serialize the freshness check with metadata registration and the operator's cleanup claim.
  perform pg_advisory_xact_lock(hashtextextended(object_key, 613724));
  return not exists (select 1 from moyeogo_photo_private.cleanup_claims c where c.storage_key = object_key)
     and not exists (select 1 from moyeogo_photo_private.cancelled_uploads c where c.storage_key = object_key)
     and not exists (select 1 from public.group_trip_sync_photos p where p.storage_key = object_key);
end;
$$;

create function moyeogo_photo_private.is_active_trip_path(object_key text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.groups g
    join public.group_members m on m.group_id = g.id
    where g.id::text = split_part(object_key, '/', 1) and m.user_id = (select auth.uid()) and m.status = 'active'
      and moyeogo_photo_private.has_trip(g.client_snapshot, split_part(object_key, '/', 2))
  );
$$;

revoke all on all functions in schema moyeogo_photo_private from public, anon, authenticated;
grant execute on function moyeogo_photo_private.can_remove_tombstone(text),
  moyeogo_photo_private.can_write_unregistered(text), moyeogo_photo_private.is_active_trip_path(text) to authenticated;

drop policy moyeogo_trip_photo_objects_read_active on storage.objects;
drop policy moyeogo_trip_photo_objects_select_owner_orphan_active on storage.objects;
drop policy moyeogo_trip_photo_objects_update_owner_active on storage.objects;
drop policy moyeogo_trip_photo_objects_delete_active on storage.objects;

create policy moyeogo_trip_photo_objects_read_active on storage.objects for select to authenticated using (
  bucket_id = 'moyeogo-trip-photos'
  and storage.allow_only_operation('object.get_authenticated')
  and moyeogo_photo_private.is_active_trip_path(name)
  and exists (select 1 from public.group_trip_sync_photos p where p.storage_key = name and p.deleted_at is null)
);

create policy moyeogo_trip_photo_retry_upload_select on storage.objects for select to authenticated using (
  bucket_id = 'moyeogo-trip-photos' and storage.allow_only_operation('object.upload')
  and owner_id = (select auth.uid())::text
  and moyeogo_photo_private.is_active_trip_path(name)
  and moyeogo_photo_private.can_write_unregistered(name)
);

-- Keep the two existing permissive insert policies for active members and pending device migrations.
create policy moyeogo_trip_photo_upload_guard on storage.objects as restrictive for insert to authenticated with check (
  bucket_id <> 'moyeogo-trip-photos' or
    (storage.allow_only_operation('object.upload') and moyeogo_photo_private.can_write_unregistered(name))
);

create policy moyeogo_trip_photo_retry_upload_update on storage.objects for update to authenticated
  using (
    bucket_id = 'moyeogo-trip-photos' and storage.allow_only_operation('object.upload')
    and owner_id = (select auth.uid())::text and moyeogo_photo_private.is_active_trip_path(name)
    and moyeogo_photo_private.can_write_unregistered(name)
  )
  with check (
    bucket_id = 'moyeogo-trip-photos' and storage.allow_only_operation('object.upload')
    and owner_id = (select auth.uid())::text and moyeogo_photo_private.is_active_trip_path(name)
    and moyeogo_photo_private.can_write_unregistered(name)
  );

-- The Storage remove API needs SELECT in addition to DELETE. Limit both to that operation.
create policy moyeogo_trip_photo_cleanup_select on storage.objects for select to authenticated using (
  bucket_id = 'moyeogo-trip-photos' and storage.allow_only_operation('object.delete_many')
  and moyeogo_photo_private.can_remove_tombstone(name)
);
create policy moyeogo_trip_photo_objects_delete_active on storage.objects for delete to authenticated using (
  bucket_id = 'moyeogo-trip-photos' and storage.allow_only_operation('object.delete_many')
  and moyeogo_photo_private.can_remove_tombstone(name)
);

create function public.list_group_trip_photo_cleanup_keys(
  requested_group_id uuid, requested_trip_id text, requested_photo_id text
) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uploader uuid := auth.uid();
begin
  if uploader is null or not exists (
    select 1 from public.group_members m where m.user_id = uploader and m.group_id = requested_group_id and m.status = 'active'
  ) then raise exception 'trip_not_found_or_forbidden'; end if;
  return coalesce((
    select jsonb_agg(p.storage_key order by p.storage_key)
    from public.group_trip_sync_photos p
    join public.groups g on g.id = p.group_id
    where p.group_id = requested_group_id and p.trip_client_id = requested_trip_id and p.deleted_at is not null
      and (p.added_by_user_id = uploader or g.owner_user_id = uploader)
      and case when requested_photo_id is not null then p.photo_client_id = requested_photo_id
        else exists (select 1 from storage.objects o where o.bucket_id = 'moyeogo-trip-photos' and o.name = p.storage_key) end
  ), '[]'::jsonb);
end;
$$;
revoke all on function public.list_group_trip_photo_cleanup_keys(uuid,text,text) from public, anon, authenticated;
grant execute on function public.list_group_trip_photo_cleanup_keys(uuid,text,text) to authenticated;

-- Discard a local draft whose prior registration may still be in flight. If it
-- already committed, hand its current version back to the normal delete command.
create function public.cancel_group_trip_photo_upload(
  requested_group_id uuid, requested_trip_id text, requested_photo_id text
) returns bigint language plpgsql security definer set search_path = '' as $$
declare
  uploader uuid := auth.uid();
  group_snapshot jsonb;
  object_key text;
  live_version bigint;
begin
  if uploader is null or requested_trip_id is null or requested_trip_id !~ '^[A-Za-z0-9_-]{1,128}$'
    or requested_photo_id is null or requested_photo_id !~ '^[A-Za-z0-9_-]{1,128}$'
  then raise exception 'invalid_sync_command'; end if;
  select g.client_snapshot into group_snapshot from public.groups g where g.id = requested_group_id for update;
  if not moyeogo_photo_private.has_trip(group_snapshot, requested_trip_id) or not exists (
    select 1 from public.group_members m where m.group_id = requested_group_id and m.user_id = uploader and m.status = 'active'
  ) then raise exception 'trip_not_found_or_forbidden'; end if;
  object_key := requested_group_id::text || '/' || requested_trip_id || '/' || requested_photo_id;
  perform pg_advisory_xact_lock(hashtextextended(object_key, 613724));
  select p.version into live_version from public.group_trip_sync_photos p
    where p.storage_key = object_key and p.deleted_at is null;
  if found then return live_version; end if;
  if exists (
    select 1 from storage.objects o where o.bucket_id = 'moyeogo-trip-photos' and o.name = object_key
      and o.owner_id is distinct from uploader::text
  ) then raise exception 'photo_delete_forbidden'; end if;
  insert into moyeogo_photo_private.cancelled_uploads(storage_key, group_id)
    values (object_key, requested_group_id) on conflict do nothing;
  return null;
end;
$$;
revoke all on function public.cancel_group_trip_photo_upload(uuid,text,text) from public, anon, authenticated;
grant execute on function public.cancel_group_trip_photo_upload(uuid,text,text) to authenticated;

create function moyeogo_photo_private.check_photo_object()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.deleted_at is not null then
    new.latitude := null;
    new.longitude := null;
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(new.storage_key, 613724));
  if exists (select 1 from moyeogo_photo_private.cleanup_claims c where c.storage_key = new.storage_key)
    or exists (select 1 from moyeogo_photo_private.cancelled_uploads c where c.storage_key = new.storage_key)
    or not exists (select 1 from storage.objects o where o.bucket_id = 'moyeogo-trip-photos'
      and o.name = new.storage_key and o.owner_id = new.added_by_user_id::text
      and o.metadata ->> 'mimetype' = new.mime_type and o.metadata ->> 'size' = new.size_bytes::text)
  then raise exception 'photo_object_not_found'; end if;
  return new;
end;
$$;
revoke all on function moyeogo_photo_private.check_photo_object() from public, anon, authenticated;
create trigger check_trip_photo_object before insert or update on public.group_trip_sync_photos
for each row execute function moyeogo_photo_private.check_photo_object();

update public.group_trip_sync_photos set latitude = null, longitude = null
where deleted_at is not null and (latitude is not null or longitude is not null);

-- Legacy clients and device migration can write the full snapshot. Photo rows and covers
-- must never remain in that JSON after the normalized record is deleted.
create function moyeogo_photo_private.strip_snapshot_photos()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- Device migration verifies its assembled snapshot before issuing the receipt.
  if tg_op = 'INSERT' and exists (
    select 1 from public.local_data_migration_groups lg
    join public.local_data_migrations job on job.request_id = lg.request_id
    where lg.group_id = new.id and job.user_id = (select auth.uid()) and job.verified_at is null
  ) then return new; end if;
  if jsonb_typeof(new.client_snapshot #> '{group,trips}') = 'array' then
    new.client_snapshot := jsonb_set(new.client_snapshot, '{group,trips}', coalesce((
      select jsonb_agg(t.value - 'photos' - 'coverPhotoId' order by t.ordinality)
      from jsonb_array_elements(new.client_snapshot #> '{group,trips}') with ordinality as t(value, ordinality)
    ), '[]'::jsonb));
  end if;
  return new;
end;
$$;
revoke all on function moyeogo_photo_private.strip_snapshot_photos() from public, anon, authenticated;
create trigger groups_strip_snapshot_photos before insert or update of client_snapshot on public.groups
for each row execute function moyeogo_photo_private.strip_snapshot_photos();

create function moyeogo_photo_private.strip_verified_migration_photos()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.groups g set client_snapshot = g.client_snapshot
  from public.local_data_migration_groups lg where lg.request_id = new.request_id and lg.group_id = g.id;
  return new;
end;
$$;
revoke all on function moyeogo_photo_private.strip_verified_migration_photos() from public, anon, authenticated;
create trigger local_data_migration_strip_snapshot_photos after update of verified_at on public.local_data_migrations
for each row when (old.verified_at is null and new.verified_at is not null)
execute function moyeogo_photo_private.strip_verified_migration_photos();

update public.groups g set client_snapshot = g.client_snapshot
where jsonb_typeof(g.client_snapshot #> '{group,trips}') = 'array' and exists (
  select 1 from jsonb_array_elements(g.client_snapshot #> '{group,trips}') t(value)
  where t.value ? 'photos' or t.value ? 'coverPhotoId'
);

-- The source of truth for physical cleanup is the Storage object inventory. Orphans
-- in an active trip get a retry window. Reserved uploads for an unfinished device
-- migration are managed by that workflow and must survive this sweep.
create view moyeogo_photo_private.cleanup_candidates as
select o.name as storage_key, case
  when p.deleted_at is not null then 'tombstone'
  when not moyeogo_photo_private.has_trip(g.client_snapshot, split_part(o.name, '/', 2)) then 'deleted_parent'
  when cancelled.storage_key is not null then 'discarded_upload'
  else 'expired_upload'
end as reason
from storage.objects o
left join public.groups g on g.id::text = split_part(o.name, '/', 1)
left join public.group_trip_sync_photos p on p.storage_key = o.name
left join moyeogo_photo_private.cancelled_uploads cancelled on cancelled.storage_key = o.name
where o.bucket_id = 'moyeogo-trip-photos'
  and (p.storage_key is null or p.deleted_at is not null)
  and (p.deleted_at is not null or not moyeogo_photo_private.has_trip(g.client_snapshot, split_part(o.name, '/', 2))
    or cancelled.storage_key is not null or o.updated_at <= now() - interval '24 hours')
  and not exists (
    select 1 from public.local_data_migration_photos lp
    join public.local_data_migration_groups lg on lg.group_id = lp.group_id
    join public.local_data_migrations job on job.request_id = lg.request_id
    where lp.storage_key = o.name and job.verified_at is null
  );
revoke all on moyeogo_photo_private.cleanup_candidates from public, anon, authenticated;

-- The operator claims one exact path, commits, then removes it through the Storage API.
-- A claim survives a failed or interrupted run and blocks republishing until released.
create function public.claim_trip_photo_cleanup(object_key text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(object_key, 613724));
  if exists (select 1 from moyeogo_photo_private.cleanup_claims c where c.storage_key = object_key) then return true; end if;
  if not exists (select 1 from moyeogo_photo_private.cleanup_candidates c where c.storage_key = object_key) then return false; end if;
  insert into moyeogo_photo_private.cleanup_claims(storage_key) values (object_key);
  return true;
end;
$$;

create function public.finish_trip_photo_cleanup(object_key text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(object_key, 613724));
  if exists (select 1 from storage.objects o where o.bucket_id = 'moyeogo-trip-photos' and o.name = object_key) then return false; end if;
  delete from moyeogo_photo_private.cleanup_claims c where c.storage_key = object_key;
  return true;
end;
$$;
revoke all on function public.claim_trip_photo_cleanup(text), public.finish_trip_photo_cleanup(text) from public, anon, authenticated;
grant execute on function public.claim_trip_photo_cleanup(text), public.finish_trip_photo_cleanup(text) to service_role;

commit;
