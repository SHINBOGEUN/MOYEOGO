-- Settlement request notices and device pushes for group notifications.
-- Apply after 202612020003. request_group_trip_settlement() is intentionally not
-- redefined: a transfer INSERT trigger records the notice in the same transaction,
-- so the settlement calculation and validation stay exactly as approved.

begin;

alter table public.group_notifications
  add column if not exists settlement_request_id uuid
    references public.group_trip_settlement_requests(id) on delete cascade;

alter table public.group_notifications
  drop constraint if exists group_notifications_notification_type_check;
alter table public.group_notifications
  add constraint group_notifications_notification_type_check
  check (notification_type in (
    'member_left', 'group_invitation', 'invitation_accepted', 'trip_started', 'trip_start_prompt', 'trip_created',
    'settlement_requested'
  ));

create unique index if not exists group_notifications_one_settlement_request_per_recipient
  on public.group_notifications(recipient_user_id, settlement_request_id)
  where notification_type = 'settlement_requested';

-- One notice per paying account member for each settlement request. Every value
-- has a fallback: a failure here would roll back the settlement request itself.
create or replace function public.record_group_settlement_request_notification()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  req public.group_trip_settlement_requests%rowtype;
  target_group public.groups%rowtype;
  requester public.group_members%rowtype;
  recipient_id uuid;
  v_trip_name text;
begin
  select r.* into req from public.group_trip_settlement_requests r where r.id = new.request_id;
  if req.id is null or req.status <> 'pending' or new.completed_at is not null then return new; end if;

  select gm.user_id into recipient_id
  from public.group_members gm
  where gm.group_id = req.group_id and gm.client_member_id = new.from_member_id
    and gm.status = 'active' and gm.user_id is not null
  limit 1;
  if recipient_id is null or recipient_id = req.requested_by then return new; end if;

  select g.* into target_group from public.groups g where g.id = req.group_id;
  if target_group.id is null then return new; end if;

  select gm.* into requester
  from public.group_members gm
  where gm.group_id = req.group_id and gm.user_id = req.requested_by and gm.status = 'active'
  limit 1;

  select nullif(btrim(trip.value ->> 'name'), '') into v_trip_name
  from jsonb_array_elements(
    case
      when jsonb_typeof(target_group.client_snapshot #> '{group,trips}') = 'array'
        then target_group.client_snapshot #> '{group,trips}'
      else '[]'::jsonb
    end
  ) trip(value)
  where trip.value ->> 'id' = req.trip_client_id
  limit 1;

  insert into public.group_notifications(
    recipient_user_id, group_id, group_client_id, group_name,
    member_client_id, member_name, notification_type, trip_client_id, trip_name, settlement_request_id
  ) values (
    recipient_id, req.group_id,
    coalesce(target_group.client_group_id, target_group.id::text),
    coalesce(nullif(btrim(target_group.client_snapshot #>> '{group,name}'), ''), target_group.name, '모임'),
    coalesce(requester.client_member_id, ''),
    coalesce(nullif(btrim(requester.display_name), ''), '총무'),
    'settlement_requested', req.trip_client_id, coalesce(v_trip_name, '여행'), req.id
  )
  on conflict (recipient_user_id, settlement_request_id) where notification_type = 'settlement_requested'
  do nothing;
  return new;
end;
$$;
revoke all on function public.record_group_settlement_request_notification() from public, anon, authenticated;

drop trigger if exists group_trip_settlement_request_notification on public.group_trip_settlement_transfers;
create trigger group_trip_settlement_request_notification
after insert on public.group_trip_settlement_transfers
for each row execute function public.record_group_settlement_request_notification();

-- Shared visibility rule for the in-app list and the push claim. A notice that
-- is no longer actionable (handled invitation, started trip, settled or
-- invalidated request) is neither listed nor pushed.
create or replace function public.group_notification_is_current(target public.group_notifications)
returns boolean language sql stable security definer set search_path = '' as $$
  select
    (target.notification_type = 'group_invitation' or exists (
      select 1 from public.group_members gm
      where gm.group_id = target.group_id and gm.user_id = target.recipient_user_id and gm.status = 'active'
    ))
    and (target.notification_type not in ('trip_start_prompt', 'trip_started', 'trip_created', 'settlement_requested') or exists (
      select 1
      from public.groups g
      cross join lateral jsonb_array_elements(
        case
          when jsonb_typeof(g.client_snapshot #> '{group,trips}') = 'array'
            then g.client_snapshot #> '{group,trips}'
          else '[]'::jsonb
        end
      ) trip(value)
      where g.id = target.group_id and trip.value ->> 'id' = target.trip_client_id
        and (target.notification_type <> 'trip_start_prompt' or (
          nullif(trip.value ->> 'startedAt', '') is null
          and nullif(trip.value ->> 'endedAt', '') is null
          and nullif(trip.value ->> 'settledAt', '') is null
        ))
    ))
    and (target.notification_type <> 'group_invitation' or exists (
      select 1 from public.group_member_invitations i
      join public.group_members gm on gm.id = i.group_member_id and gm.group_id = i.group_id
      where i.id = target.invitation_id and i.group_id = target.group_id
        and i.invited_user_id = target.recipient_user_id and i.status = 'pending'
        and gm.invited_user_id = target.recipient_user_id and gm.status = 'pending'
    ))
    and (target.notification_type <> 'settlement_requested' or exists (
      select 1 from public.group_trip_settlement_requests r
      join public.group_members gm
        on gm.group_id = r.group_id and gm.user_id = target.recipient_user_id and gm.status = 'active'
      join public.group_trip_settlement_transfers t
        on t.request_id = r.id and t.from_member_id = gm.client_member_id and t.completed_at is null
      where r.id = target.settlement_request_id and r.group_id = target.group_id
        and r.trip_client_id = target.trip_client_id and r.status = 'pending'
        and r.requested_by <> target.recipient_user_id
    ));
$$;
revoke all on function public.group_notification_is_current(public.group_notifications) from public, anon, authenticated;

-- Realtime requires SELECT on this table. Keep stale settlement notices out of
-- direct reads too, and scope the policy helper to the caller's own row.
create or replace function public.can_read_my_settlement_notification(notification_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.group_notifications n
    where n.id = notification_id and n.recipient_user_id = (select auth.uid())
      and n.notification_type = 'settlement_requested'
      and public.group_notification_is_current(n)
  );
$$;
revoke all on function public.can_read_my_settlement_notification(uuid) from public, anon;
grant execute on function public.can_read_my_settlement_notification(uuid) to authenticated;

drop policy if exists group_notifications_read_own on public.group_notifications;
create policy group_notifications_read_own on public.group_notifications
  for select to authenticated using (
    recipient_user_id = (select auth.uid())
    and (notification_type <> 'settlement_requested' or public.can_read_my_settlement_notification(id))
  );

-- Based on the last definition in 202610220001 with shared visibility checks.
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
    'settlementRequestId', n.settlement_request_id,
    'createdAt', n.created_at,
    'readAt', n.read_at
  ) order by n.created_at desc), '[]'::jsonb) into result
  from public.group_notifications n
  where n.recipient_user_id = current_user_id
    and public.group_notification_is_current(n);
  return result;
end;
$$;
revoke all on function public.list_my_group_notifications() from public, anon;
grant execute on function public.list_my_group_notifications() to authenticated;

-- Webhook retries may call the Edge Function more than once. Claim before any
-- network call so each group notification gets at most one push attempt.
create table if not exists public.group_notification_push_attempts (
  notification_id uuid primary key references public.group_notifications(id) on delete cascade,
  attempted_at timestamptz not null default now()
);
alter table public.group_notification_push_attempts enable row level security;
revoke all on public.group_notification_push_attempts from public, anon, authenticated;

create or replace function public.claim_group_notification_push(notification_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare claimed public.group_notifications%rowtype;
declare active_tokens jsonb := '[]'::jsonb;
begin
  insert into public.group_notification_push_attempts (notification_id)
    select n.id from public.group_notifications n where n.id = claim_group_notification_push.notification_id
    on conflict do nothing;
  if not found then return null; end if;

  select n.* into claimed from public.group_notifications n
    where n.id = claim_group_notification_push.notification_id;
  if public.group_notification_is_current(claimed) then
    select coalesce(jsonb_agg(jsonb_build_object(
      'token', d.push_token, 'platform', d.platform, 'deviceId', d.id, 'lastSeenAt', d.last_seen_at
    )), '[]'::jsonb)
      into active_tokens
      from public.user_devices d
      join public.profiles p on p.user_id = d.user_id
      where d.user_id = claimed.recipient_user_id and d.disabled_at is null and p.notifications_enabled
        and d.push_token ~ '^(Expo|Exponent)PushToken\[[A-Za-z0-9_-]{16,200}\]$';
  end if;
  -- Amounts are not included: the app loads them after authentication.
  return jsonb_build_object('id', claimed.id, 'type', claimed.notification_type,
    'groupId', claimed.group_client_id, 'groupDbId', claimed.group_id::text,
    'groupName', claimed.group_name, 'memberName', claimed.member_name,
    'tripId', claimed.trip_client_id, 'tripName', claimed.trip_name,
    'settlementRequestId', claimed.settlement_request_id,
    'tokens', active_tokens);
end;
$$;
revoke all on function public.claim_group_notification_push(uuid) from public, anon, authenticated;
grant execute on function public.claim_group_notification_push(uuid) to service_role;

-- Keep the friend claim response backward-compatible while identifying the
-- exact device registration that Expo may later report as unregistered.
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
  select coalesce(jsonb_agg(jsonb_build_object(
    'token', d.push_token, 'platform', d.platform, 'deviceId', d.id, 'lastSeenAt', d.last_seen_at
  )), '[]'::jsonb)
    into active_tokens
    from public.user_devices d
    join public.profiles p on p.user_id = d.user_id
    where d.user_id = claimed.recipient_user_id and d.disabled_at is null and p.notifications_enabled
      and d.push_token ~ '^(Expo|Exponent)PushToken\[[A-Za-z0-9_-]{16,200}\]$';
  return jsonb_build_object('id', claimed.id, 'kind', claimed.kind,
    'actor_nickname', claimed.actor_nickname, 'source_request_id', claimed.source_request_id,
    'tokens', active_tokens);
end;
$$;
revoke all on function public.claim_friend_notification_push(uuid) from public, anon, authenticated;
grant execute on function public.claim_friend_notification_push(uuid) to service_role;

comment on column public.group_notifications.settlement_request_id is
  'Settlement request that produced a settlement_requested notice for a paying member.';
comment on function public.list_my_group_notifications() is
  'Returns only notifications addressed to auth.uid(); invitation, trip start prompt and settlement request notices are returned only while still actionable.';
comment on function public.claim_group_notification_push(uuid) is
  'Service-role only. Claims one push attempt per group notification; returns null when already claimed or missing, and no tokens when the notice is no longer actionable.';

notify pgrst, 'reload schema';
commit;
