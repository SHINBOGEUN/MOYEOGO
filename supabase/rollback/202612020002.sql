-- created_by_user_id에 NULL이 있으면 이 문장에서 중단합니다. 기존 지출은 보존합니다.
alter table public.group_trip_sync_expenses alter column created_by_user_id set not null;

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
  member_count integer := 0;
  friend_user_id uuid;
  existing_member public.group_members%rowtype;
  saved_member_id uuid;
  omitted_member public.group_members%rowtype;
  owner_client_member_id text;
begin
  if current_user_id is null then raise exception 'authentication_required'; end if;
  if requested_group_id is null or length(requested_group_id) not between 1 and 128
     or requested_name is null or length(btrim(requested_name)) not between 1 and 120
     or jsonb_typeof(requested_members) is distinct from 'array' or jsonb_array_length(requested_members) < 2
     or jsonb_typeof(requested_snapshot) is distinct from 'object'
     or requested_snapshot ->> 'version' is distinct from '1'
     or jsonb_typeof(requested_snapshot -> 'group') is distinct from 'object'
     or requested_snapshot #>> '{group,id}' is distinct from requested_group_id
     or requested_snapshot #>> '{group,name}' is distinct from btrim(requested_name)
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
  if exists (
    select 1 from jsonb_array_elements(requested_members) m
    group by lower(btrim(m ->> 'display_name')) having count(*) > 1
  ) or exists (
    select 1 from jsonb_array_elements(requested_members) m
    group by btrim(m ->> 'member_id') having count(*) > 1
  ) then raise exception 'duplicate_group_member'; end if;
  owner_client_member_id := btrim(requested_members -> 0 ->> 'member_id');
  if requested_snapshot #>> '{group,members,0,id}' is distinct from owner_client_member_id
     or requested_snapshot #>> '{group,members,0,name}' is distinct from btrim(requested_members -> 0 ->> 'display_name') then
    raise exception 'owner_must_be_first_member';
  end if;
  if exists (
    select 1 from jsonb_array_elements(requested_members) with ordinality as requested(item, ordinal)
    join jsonb_array_elements(requested_snapshot #> '{group,members}') with ordinality as snapshot(item, ordinal)
      using (ordinal)
    where btrim(requested.item ->> 'member_id') is distinct from snapshot.item ->> 'id'
      or btrim(requested.item ->> 'display_name') is distinct from snapshot.item ->> 'name'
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
    display_name = btrim(requested_members -> 0 ->> 'display_name'), updated_at = now()
  where group_id = saved_group_id and user_id = current_user_id and role = 'owner' and status = 'active'
    and (client_member_id is null or client_member_id = owner_client_member_id);
  if not found then raise exception 'group_owner_member_missing'; end if;

  for member_item in select value from jsonb_array_elements(requested_members) with ordinality as rows(value, ordinal) where ordinal > 1 loop
    member_count := member_count + 1;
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
      set display_name = btrim(member_item ->> 'display_name'), sort_order = member_count, updated_at = now()
      where id = existing_member.id
        and (display_name, sort_order) is distinct from (btrim(member_item ->> 'display_name'), member_count);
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
      btrim(member_item ->> 'display_name'), 'member', case when friend_user_id is null then 'active' else 'pending' end, member_count)
    returning id into saved_member_id;
    if friend_user_id is not null then
      insert into public.group_member_invitations(group_id, group_member_id, invited_user_id, created_by_user_id)
      values (saved_group_id, saved_member_id, friend_user_id, current_user_id);
    end if;
  end loop;
  return true;
end;
$$;

drop policy moyeogo_trip_photo_migration_insert on storage.objects;

drop function public.finish_local_data_migration(uuid, uuid);
drop function public.prepare_local_data_migration(uuid, uuid, jsonb, boolean, boolean);
drop function public.get_local_data_migration(uuid, uuid);
drop function public.can_upload_local_migration_photo(text);

drop table public.local_data_migration_photos; -- 데이터 삭제
drop table public.local_data_migration_groups; -- 데이터 삭제
drop table public.local_data_migrations; -- 데이터 삭제

notify pgrst, 'reload schema';
