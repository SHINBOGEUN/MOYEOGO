drop trigger group_trip_settlement_request_notification on public.group_trip_settlement_transfers;

create or replace function public.list_my_group_notifications()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare current_user_id uuid := auth.uid(); result jsonb;
begin
  if current_user_id is null then raise exception 'authentication_required'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', n.id,
    'type', n.notification_type,
    'groupId', n.group_client_id,
    'groupDbId', n.group_id::text,
    'groupName', n.group_name,
    'memberId', n.member_client_id,
    'memberName', n.member_name,
    'invitationId', n.invitation_id,
    'tripId', n.trip_client_id,
    'tripName', n.trip_name,
    'startedAt', n.started_at,
    'createdAt', n.created_at,
    'readAt', n.read_at
  ) order by n.created_at desc), '[]'::jsonb) into result
  from public.group_notifications n
  where n.recipient_user_id = current_user_id
    and (n.notification_type <> 'trip_start_prompt' or exists (
      select 1
      from public.groups g
      join public.group_members gm
        on gm.group_id = g.id and gm.user_id = current_user_id and gm.status = 'active'
      cross join lateral jsonb_array_elements(
        case
          when jsonb_typeof(g.client_snapshot #> '{group,trips}') = 'array'
            then g.client_snapshot #> '{group,trips}'
          else '[]'::jsonb
        end
      ) trip(value)
      where g.id = n.group_id and trip.value ->> 'id' = n.trip_client_id
        and nullif(trip.value ->> 'startedAt', '') is null
        and nullif(trip.value ->> 'endedAt', '') is null
        and nullif(trip.value ->> 'settledAt', '') is null
    ))
    and (n.notification_type <> 'group_invitation' or exists (
      select 1 from public.group_member_invitations i
      join public.group_members gm on gm.id = i.group_member_id and gm.group_id = i.group_id
      where i.id = n.invitation_id and i.invited_user_id = current_user_id and i.status = 'pending'
        and gm.invited_user_id = current_user_id and gm.status = 'pending'
    ));
  return result;
end;
$$;
comment on function public.list_my_group_notifications() is
  'Returns only notifications addressed to auth.uid(); prompts include app groupId, groupDbId for start_group_trip, tripId, and tripName.';

create or replace function public.claim_friend_notification_push(notification_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare claimed public.friend_notifications%rowtype;
declare active_tokens jsonb;
begin
  insert into public.friend_notification_push_attempts (notification_id)
    select n.id from public.friend_notifications n where n.id = claim_friend_notification_push.notification_id
    on conflict do nothing;
  if not found then return null; end if;

  select n.* into claimed from public.friend_notifications n
    where n.id = claim_friend_notification_push.notification_id;
  select coalesce(jsonb_agg(jsonb_build_object('token', d.push_token, 'platform', d.platform)), '[]'::jsonb)
    into active_tokens
    from public.user_devices d
    join public.profiles p on p.user_id = d.user_id
    where d.user_id = claimed.recipient_user_id and d.disabled_at is null
      and p.notifications_enabled;
  return jsonb_build_object('id', claimed.id, 'kind', claimed.kind,
    'actor_nickname', claimed.actor_nickname, 'source_request_id', claimed.source_request_id,
    'tokens', active_tokens);
end;
$$;

drop policy group_notifications_read_own on public.group_notifications;
create policy group_notifications_read_own on public.group_notifications
  for select to authenticated
  using (recipient_user_id = (select auth.uid()));

drop function public.claim_group_notification_push(uuid);
drop function public.can_read_my_settlement_notification(uuid);
drop function public.group_notification_is_current(public.group_notifications);
drop function public.record_group_settlement_request_notification();

drop table public.group_notification_push_attempts; -- 데이터 삭제
drop index public.group_notifications_one_settlement_request_per_recipient;

delete from public.group_notifications where notification_type = 'settlement_requested'; -- 데이터 삭제

alter table public.group_notifications
  drop constraint if exists group_notifications_notification_type_check;
alter table public.group_notifications
  add constraint group_notifications_notification_type_check
  check (notification_type in (
    'member_left', 'group_invitation', 'invitation_accepted', 'trip_started', 'trip_start_prompt', 'trip_created'
  ));

alter table public.group_notifications drop column settlement_request_id; -- 데이터 삭제

notify pgrst, 'reload schema';
