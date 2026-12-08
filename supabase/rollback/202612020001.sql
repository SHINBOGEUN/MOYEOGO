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
  linked_user_id uuid;
  saved_member_id uuid;
  owner_client_member_id text;
begin
  if current_user_id is null then raise exception 'authentication_required'; end if;
  if requested_group_id is null or length(requested_group_id) not between 1 and 128
     or requested_name is null or length(btrim(requested_name)) not between 1 and 120
     or jsonb_typeof(requested_members) <> 'array' or jsonb_array_length(requested_members) < 2
     or jsonb_typeof(requested_snapshot) <> 'object'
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
    where requested.item ->> 'member_id' <> snapshot.item ->> 'id'
      or btrim(requested.item ->> 'display_name') <> btrim(snapshot.item ->> 'name')
  ) then raise exception 'snapshot_member_mismatch'; end if;

  insert into public.groups(name, owner_user_id, client_group_id, client_snapshot)
  values (btrim(requested_name), current_user_id, requested_group_id, requested_snapshot)
  on conflict (owner_user_id, client_group_id) where client_group_id is not null
  do update set name = excluded.name, client_snapshot = excluded.client_snapshot, updated_at = now()
  where public.groups.owner_user_id = current_user_id
  returning id into saved_group_id;
  if saved_group_id is null then raise exception 'group_not_found_or_not_owner'; end if;

  if exists (
    select 1 from public.group_members gm
    where gm.group_id = saved_group_id and gm.user_id is not null and gm.user_id <> current_user_id
      and not exists (select 1 from jsonb_array_elements(requested_members) m
                      where btrim(m ->> 'member_id') = gm.client_member_id)
  ) then raise exception 'cannot_remove_linked_group_member'; end if;

  update public.group_members set client_member_id = owner_client_member_id,
    display_name = btrim(requested_members -> 0 ->> 'display_name'), updated_at = now()
  where group_id = saved_group_id and user_id = current_user_id and role = 'owner' and status = 'active';
  if not found then raise exception 'group_owner_member_missing'; end if;

  for member_item in select value from jsonb_array_elements(requested_members) with ordinality as rows(value, ordinal) where ordinal > 1 loop
    member_count := member_count + 1;
    friend_user_id := nullif(member_item ->> 'friend_user_id', '')::uuid;
    if friend_user_id is not null and not exists (
      select 1 from public.friend_requests fr
      where fr.status = 'accepted' and least(fr.requester_user_id, fr.addressee_user_id) = least(current_user_id, friend_user_id)
        and greatest(fr.requester_user_id, fr.addressee_user_id) = greatest(current_user_id, friend_user_id)
    ) then raise exception 'invitee_must_be_an_accepted_friend'; end if;
    if friend_user_id = current_user_id then raise exception 'cannot_invite_self'; end if;

    insert into public.group_members(group_id, client_member_id, invited_user_id, display_name, role, status, sort_order)
    values (saved_group_id, btrim(member_item ->> 'member_id'), friend_user_id,
      btrim(member_item ->> 'display_name'), 'member', case when friend_user_id is null then 'active' else 'pending' end, member_count)
    on conflict (group_id, client_member_id) where client_member_id is not null
    do update set display_name = excluded.display_name,
      invited_user_id = case when public.group_members.user_id is null then excluded.invited_user_id else public.group_members.invited_user_id end,
      status = case when public.group_members.user_id is not null then 'active'
                    when excluded.invited_user_id is null then 'active' else 'pending' end,
      sort_order = excluded.sort_order, updated_at = now()
    returning id into saved_member_id;
    select user_id into linked_user_id from public.group_members where id = saved_member_id;

    if friend_user_id is not null then
      if linked_user_id is not null and linked_user_id <> friend_user_id then
        raise exception 'member_already_linked_to_another_account';
      end if;
      update public.group_member_invitations set status = 'revoked', responded_at = now()
      where group_member_id = saved_member_id and status = 'pending' and invited_user_id <> friend_user_id;
      if linked_user_id is null then
        insert into public.group_member_invitations(group_id, group_member_id, invited_user_id, created_by_user_id)
        values (saved_group_id, saved_member_id, friend_user_id, current_user_id)
        on conflict (group_member_id) where status = 'pending' do nothing;
        if exists (select 1 from public.group_member_invitations i where i.group_member_id = saved_member_id
                   and i.status = 'pending' and i.invited_user_id <> friend_user_id) then
          raise exception 'member_invitation_pending_for_another_account';
        end if;
      end if;
    else
      update public.group_member_invitations set status = 'revoked', responded_at = now()
      where group_member_id = saved_member_id and status = 'pending';
    end if;
  end loop;

  delete from public.group_members gm where gm.group_id = saved_group_id and gm.role = 'member'
    and gm.user_id is null and gm.status <> 'removed'
    and not exists (select 1 from jsonb_array_elements(requested_members) m where btrim(m ->> 'member_id') = gm.client_member_id);
  return true;
end;
$$;

create or replace function public.create_group_invitation(target_member uuid, valid_until timestamptz)
returns text language plpgsql security definer set search_path = '' as $$
declare target_group uuid; plain_token text;
begin
  select gm.group_id into target_group from public.group_members gm
  where gm.id = target_member and gm.user_id is null and gm.status = 'pending';
  if target_group is null or not public.is_group_owner(target_group) then raise exception 'not_allowed_or_invalid_member'; end if;
  if valid_until <= now() or valid_until > now() + interval '30 days' then raise exception 'invalid_expiry'; end if;
  plain_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.group_invitations(group_id, group_member_id, created_by_user_id, token_hash, expires_at)
  values (target_group, target_member, auth.uid(), extensions.digest(plain_token, 'sha256'), valid_until);
  return plain_token;
end;
$$;

create or replace function public.accept_group_invitation(plain_token text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare invitation public.group_invitations; linked_member uuid;
begin
  if auth.uid() is null then raise exception 'authentication_required'; end if;
  select * into invitation from public.group_invitations gi
  where gi.token_hash = extensions.digest(plain_token, 'sha256') and gi.consumed_at is null
    and gi.revoked_at is null and gi.expires_at > now() for update;
  if invitation.id is null then raise exception 'invitation_invalid_or_expired'; end if;
  update public.group_members gm set user_id = auth.uid(), status = 'active', updated_at = now()
  where gm.id = invitation.group_member_id and gm.group_id = invitation.group_id and gm.user_id is null and gm.status = 'pending'
  returning gm.id into linked_member;
  if linked_member is null then raise exception 'member_already_linked'; end if;
  update public.group_invitations gi set consumed_at = now(), accepted_by_user_id = auth.uid() where gi.id = invitation.id;
  return linked_member;
end;
$$;

drop function public.edit_group_roster(uuid, uuid, text, jsonb, text, jsonb, jsonb);
drop function public.accept_group_invitation(text, uuid);
drop function public.preview_group_invitation(text, uuid);
drop function public.create_group_invitation(uuid, text, uuid);
drop function public.get_usable_group_invitation(text);

drop policy members_owner_update_unlinked on public.group_members;
create policy members_owner_update_unlinked on public.group_members for update to authenticated using (
  public.is_group_owner(group_id) and role = 'member' and user_id is null and status = 'pending'
) with check (public.is_group_owner(group_id) and role = 'member' and user_id is null and status = 'pending');

drop policy members_owner_delete_unlinked on public.group_members;
create policy members_owner_delete_unlinked on public.group_members for delete to authenticated using (
  public.is_group_owner(group_id) and role = 'member' and user_id is null
);

drop index public.group_invitations_member_idx;

notify pgrst, 'reload schema';
