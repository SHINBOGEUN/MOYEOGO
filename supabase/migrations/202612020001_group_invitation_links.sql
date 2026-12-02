begin;

-- Snapshot-backed rows are managed by the RPCs. Keep the legacy policies for rows
-- outside a snapshot, which cannot be issued or claimed through these app links.
alter policy members_owner_update_unlinked on public.group_members using (
  public.is_group_owner(group_id) and role = 'member' and user_id is null
  and status = 'pending' and client_member_id is null
) with check (
  public.is_group_owner(group_id) and role = 'member' and user_id is null
  and status = 'pending' and client_member_id is null
);
alter policy members_owner_delete_unlinked on public.group_members using (
  public.is_group_owner(group_id) and role = 'member' and user_id is null
  and client_member_id is null
);

create index group_invitations_member_idx on public.group_invitations(group_member_id);

-- The parent lock serializes link and snapshot writes without blocking the
-- foreign-key checks used when a friend invitation records its notification.
create or replace function public.create_group_invitation(target_member uuid, valid_until timestamptz)
returns text language plpgsql security definer set search_path = '' as $$
declare
  actor_id uuid := auth.uid();
  target_group uuid;
  plain_token text;
begin
  if actor_id is null then raise exception 'authentication_required'; end if;
  if valid_until is null or valid_until <= clock_timestamp()
    or valid_until > clock_timestamp() + interval '30 days' then raise exception 'invalid_expiry'; end if;

  select g.id into target_group
  from public.groups g join public.group_members gm on gm.group_id = g.id
  where gm.id = target_member and g.owner_user_id = actor_id
  for no key update of g;
  if not found then raise exception 'not_allowed_or_invalid_member'; end if;

  perform 1 from public.group_members gm join public.groups g on g.id = gm.group_id
  where gm.id = target_member and gm.group_id = target_group
    and gm.role = 'member' and gm.status = 'pending'
    and gm.user_id is null and gm.invited_user_id is null
    and exists (
      select 1 from jsonb_array_elements(g.client_snapshot #> '{group,members}') m
      where m ->> 'id' = gm.client_member_id
    )
    and not exists (
      select 1 from public.group_member_invitations i where i.group_member_id = gm.id and i.status = 'pending'
    ) for update of gm;
  if not found then raise exception 'not_allowed_or_invalid_member'; end if;

  update public.group_invitations set revoked_at = clock_timestamp()
  where group_member_id = target_member and consumed_at is null and revoked_at is null;
  plain_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.group_invitations(group_id, group_member_id, created_by_user_id, token_hash, expires_at)
  values (target_group, target_member, actor_id, extensions.digest(plain_token, 'sha256'), valid_until);
  return plain_token;
end;
$$;

create or replace function public.create_group_invitation(
  requested_group_db_id uuid, requested_member_name text, expected_user_id uuid
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor_id uuid := auth.uid();
  target_group public.groups%rowtype;
  member_name text := btrim(requested_member_name);
  target_member uuid;
  expires_at timestamptz;
  plain_token text;
begin
  if actor_id is null or actor_id is distinct from expected_user_id then raise exception 'authentication_required'; end if;
  if member_name is null or length(member_name) not between 1 and 120 then raise exception 'invalid_group_member'; end if;
  select g.* into target_group from public.groups g
  where g.id = requested_group_db_id and g.owner_user_id = actor_id
    and g.client_group_id is not null and jsonb_typeof(g.client_snapshot #> '{group,members}') = 'array'
  for no key update;
  if not found then raise exception 'group_not_found_or_not_owner'; end if;

  -- Reissue only for a slot already created for a link. Never attach a link to a
  -- name-only guest, a removed row, or an account-specific friend invitation.
  select gm.id into target_member from public.group_members gm
  where gm.group_id = target_group.id and gm.status = 'pending'
    and lower(gm.display_name) = lower(member_name) and gm.client_member_id is not null
    and exists (select 1 from public.group_invitations i where i.group_member_id = gm.id)
  order by gm.id limit 1;
  if target_member is null then
    if exists (
      select 1 from jsonb_array_elements(target_group.client_snapshot #> '{group,members}') m
      where lower(btrim(m ->> 'name')) = lower(member_name)
    ) then raise exception 'duplicate_group_member'; end if;

    target_member := gen_random_uuid();
    insert into public.group_members(id, group_id, client_member_id, display_name, status, sort_order)
    values (target_member, target_group.id, target_member::text, member_name, 'pending',
      jsonb_array_length(target_group.client_snapshot #> '{group,members}'));
    update public.groups g
    set client_snapshot = jsonb_set(g.client_snapshot, '{group,members}',
      (g.client_snapshot #> '{group,members}') || jsonb_build_array(jsonb_build_object('id', target_member::text, 'name', member_name))),
      updated_at = now()
    where g.id = target_group.id;
  end if;

  expires_at := clock_timestamp() + interval '7 days';
  plain_token := public.create_group_invitation(target_member, expires_at);
  return jsonb_build_object('token', plain_token, 'expiresAt', expires_at);
end;
$$;

-- Private helper shared by preview and accept. Possession of a usable token
-- allows only these display names to be read before membership is active.
create or replace function public.get_usable_group_invitation(plain_token text)
returns public.group_invitations language plpgsql security definer set search_path = '' as $$
declare
  actor_id uuid := auth.uid();
  invitation public.group_invitations%rowtype;
begin
  if actor_id is null then raise exception 'authentication_required'; end if;
  if plain_token is null or plain_token !~ '^[0-9a-f]{64}$' then raise exception 'invitation_invalid'; end if;
  select i.* into invitation from public.group_invitations i
  where i.token_hash = extensions.digest(plain_token, 'sha256');
  if not found or invitation.revoked_at is not null then raise exception 'invitation_invalid'; end if;
  if invitation.consumed_at is not null then raise exception 'invitation_already_used'; end if;
  if invitation.expires_at <= clock_timestamp() then raise exception 'invitation_expired'; end if;

  if not exists (
    select 1 from public.group_members gm join public.groups g on g.id = gm.group_id
    where gm.id = invitation.group_member_id and gm.group_id = invitation.group_id
      and gm.role = 'member' and gm.status = 'pending' and gm.user_id is null and gm.invited_user_id is null
      and exists (
        select 1 from jsonb_array_elements(g.client_snapshot #> '{group,members}') m
        where m ->> 'id' = gm.client_member_id
      )
      and not exists (
        select 1 from public.group_member_invitations i where i.group_member_id = gm.id and i.status = 'pending'
      )
  ) then raise exception 'invitation_invalid'; end if;
  if exists (
    select 1 from public.group_members gm where gm.group_id = invitation.group_id
      and (gm.user_id = actor_id or gm.invited_user_id = actor_id)
  ) then raise exception 'invitation_account_already_in_group'; end if;
  return invitation;
end;
$$;

create or replace function public.preview_group_invitation(plain_token text, expected_user_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  invitation public.group_invitations%rowtype;
  preview jsonb;
begin
  if auth.uid() is null or auth.uid() is distinct from expected_user_id then raise exception 'authentication_required'; end if;
  invitation := public.get_usable_group_invitation(plain_token);
  select jsonb_build_object('groupName', g.name, 'memberName', gm.display_name, 'expiresAt', invitation.expires_at)
  into preview from public.groups g join public.group_members gm on gm.group_id = g.id
  where g.id = invitation.group_id and gm.id = invitation.group_member_id;
  if not found then raise exception 'invitation_invalid'; end if;
  return preview;
end;
$$;

create or replace function public.accept_group_invitation(plain_token text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor_id uuid := auth.uid();
  target_group uuid;
  invitation public.group_invitations%rowtype;
begin
  if actor_id is null then raise exception 'authentication_required'; end if;
  if plain_token is null or plain_token !~ '^[0-9a-f]{64}$' then raise exception 'invitation_invalid'; end if;
  select i.group_id into target_group from public.group_invitations i
  where i.token_hash = extensions.digest(plain_token, 'sha256');
  if not found then raise exception 'invitation_invalid'; end if;
  perform 1 from public.groups where id = target_group for no key update;
  if not found then raise exception 'invitation_invalid'; end if;
  perform 1 from public.group_invitations i where i.token_hash = extensions.digest(plain_token, 'sha256') for update;
  invitation := public.get_usable_group_invitation(plain_token);

  update public.group_members gm set user_id = actor_id, status = 'active', updated_at = now()
  where gm.id = invitation.group_member_id and gm.group_id = target_group
    and gm.role = 'member' and gm.status = 'pending' and gm.user_id is null and gm.invited_user_id is null;
  if not found then raise exception 'invitation_invalid'; end if;
  update public.group_invitations set consumed_at = clock_timestamp(), accepted_by_user_id = actor_id
  where id = invitation.id and consumed_at is null;
  if not found then raise exception 'invitation_already_used'; end if;

  update public.groups set updated_at = now() where id = target_group;
  return invitation.group_member_id;
end;
$$;

create or replace function public.accept_group_invitation(plain_token text, expected_user_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  linked_member uuid;
  accepted jsonb;
begin
  if auth.uid() is null or auth.uid() is distinct from expected_user_id then raise exception 'authentication_required'; end if;
  linked_member := public.accept_group_invitation(plain_token);
  select jsonb_build_object('groupId', g.client_group_id, 'memberId', gm.client_member_id) into accepted
  from public.groups g join public.group_members gm on gm.group_id = g.id
  where gm.id = linked_member;
  return accepted;
end;
$$;

revoke all on function public.get_usable_group_invitation(text) from public, anon, authenticated;
revoke all on function public.create_group_invitation(uuid, timestamptz),
  public.create_group_invitation(uuid, text, uuid), public.preview_group_invitation(text, uuid),
  public.accept_group_invitation(text), public.accept_group_invitation(text, uuid) from public, anon;
grant execute on function public.create_group_invitation(uuid, timestamptz),
  public.create_group_invitation(uuid, text, uuid), public.preview_group_invitation(text, uuid),
  public.accept_group_invitation(text), public.accept_group_invitation(text, uuid) to authenticated;

-- Keep the existing snapshot contract, but leave persisted account/guest status
-- and invite assignments authoritative when clients resend their roster.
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

-- Edit only the roster and name on the current server snapshot. A competing
-- roster change must be reviewed before applying the draft; trip changes are retained.
create or replace function public.edit_group_roster(
  requested_group_db_id uuid, expected_user_id uuid, expected_name text, expected_members jsonb,
  requested_name text, requested_members jsonb, requested_roster jsonb
) returns boolean language plpgsql security definer set search_path = '' as $$
declare
  actor_id uuid := auth.uid();
  target_group public.groups%rowtype;
  next_snapshot jsonb;
begin
  if actor_id is null or actor_id is distinct from expected_user_id then raise exception 'authentication_required'; end if;
  select g.* into target_group from public.groups g
  where g.id = requested_group_db_id and g.owner_user_id = actor_id
    and g.client_group_id is not null and g.client_snapshot is not null for no key update;
  if not found then raise exception 'group_not_found_or_not_owner'; end if;

  if (target_group.name, target_group.client_snapshot #> '{group,members}')
    is distinct from (expected_name, expected_members)
    and (target_group.name, target_group.client_snapshot #> '{group,members}')
      is distinct from (requested_name, requested_roster)
  then raise exception 'group_roster_changed'; end if;

  next_snapshot := jsonb_set(
    jsonb_set(target_group.client_snapshot, '{group,name}', to_jsonb(requested_name), false),
    '{group,members}', requested_roster, false
  );
  return public.save_group_snapshot(target_group.client_group_id, requested_name, requested_members, next_snapshot);
end;
$$;

revoke all on function public.edit_group_roster(uuid, uuid, text, jsonb, text, jsonb, jsonb) from public, anon;
grant execute on function public.edit_group_roster(uuid, uuid, text, jsonb, text, jsonb, jsonb) to authenticated;

notify pgrst, 'reload schema';
commit;
