-- Run after the migrations in a disposable database as its administrator.
-- Assertions run as app roles; seeded users, groups and tokens roll back.
begin;

create function pg_temp.expect_error(statement text, expected text)
returns void language plpgsql as $$
begin
  execute statement;
  raise exception 'expected error %', expected;
exception when others then
  if sqlerrm <> expected and sqlstate <> expected then raise; end if;
end;
$$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000101', 'owner@example.invalid', '{}'),
  ('00000000-0000-0000-0000-000000000102', 'friend@example.invalid', '{}'),
  ('00000000-0000-0000-0000-000000000103', 'recipient@example.invalid', '{}'),
  ('00000000-0000-0000-0000-000000000104', 'other@example.invalid', '{}');
insert into public.friend_requests(requester_user_id, addressee_user_id, status) values
  ('00000000-0000-0000-0000-000000000101', '00000000-0000-0000-0000-000000000102', 'accepted');

set local role anon;
select pg_temp.expect_error(
  $$select public.accept_group_invitation(repeat('a', 64))$$, '42501');
select pg_temp.expect_error(
  $$select public.create_group_invitation(gen_random_uuid(), 'Invitee', gen_random_uuid())$$, '42501');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000101', true) is not null as owner_session;

select public.save_group_snapshot('invite-test', 'Group',
  '[{"member_id":"owner","display_name":"Owner"},{"member_id":"guest","display_name":"Guest"}]',
  '{"version":1,"group":{"id":"invite-test","name":"Group","members":[{"id":"owner","name":"Owner"},{"id":"guest","name":"Guest"}],"trips":[]}}'
);

do $$
declare
  test_group_id uuid;
  first_token text;
  token text;
  friend_member uuid;
  old_friend_token text := repeat('f', 64);
  owner_id uuid := '00000000-0000-0000-0000-000000000101';
  friend_id uuid := '00000000-0000-0000-0000-000000000102';
  recipient_id uuid := '00000000-0000-0000-0000-000000000103';
  other_id uuid := '00000000-0000-0000-0000-000000000104';
  roster jsonb;
  invitation_id uuid;
  preview jsonb;
  accepted jsonb;
begin
  select g.id into strict test_group_id from public.groups g where g.client_group_id = 'invite-test';
  first_token := public.create_group_invitation(test_group_id, 'Link invitee', owner_id) ->> 'token';
  token := public.create_group_invitation(test_group_id, 'Link invitee', owner_id) ->> 'token';

  perform pg_temp.expect_error(format('select public.create_group_invitation(%L, %L, %L)', test_group_id, 'Guest', owner_id),
    'duplicate_group_member');

  select g.client_snapshot #> '{group,members}' into roster from public.groups g where g.id = test_group_id;
  assert jsonb_array_length(roster) = 3, 'reissuing must reuse the pending slot';
  perform public.edit_group_roster(test_group_id, owner_id, 'Group', roster, 'Renamed', (
    select jsonb_agg(jsonb_build_object('member_id', m ->> 'id', 'display_name', m ->> 'name') order by n)
    from jsonb_array_elements(roster) with ordinality as items(m,n)
  ) || '[{"member_id":"friend","display_name":"Friend","friend_user_id":"00000000-0000-0000-0000-000000000102"}]',
    roster || '[{"id":"friend","name":"Friend"}]');
  select gm.id into strict friend_member from public.group_members gm where gm.group_id = test_group_id and gm.client_member_id = 'friend';
  assert exists (select 1 from public.group_members gm where gm.group_id = test_group_id and gm.client_member_id = 'guest'
    and gm.status = 'active' and gm.user_id is null), 'guest membership changed';
  perform pg_temp.expect_error(format('select public.create_group_invitation(%L, now() + interval ''1 day'')', friend_member),
    'not_allowed_or_invalid_member');
  perform pg_temp.expect_error(format('select public.edit_group_roster(%L, %L, %L, %L, %L, %L, %L)',
    test_group_id, owner_id, 'Group', roster, 'Stale', '[]', '[]'), 'group_roster_changed');

  select g.client_snapshot #> '{group,members}' into roster from public.groups g where g.id = test_group_id;
  perform public.create_group_trip(test_group_id,
    '{"id":"invite-test-trip","name":"Trip","destination":"Seoul","detailAddress":"","dateRange":"2027. 1. 1. - 2027. 1. 2.","treasurerId":"guest","expenses":[]}');
  perform public.edit_group_roster(test_group_id, owner_id, 'Renamed', roster, 'Final', (
    select jsonb_agg(jsonb_build_object('member_id', m ->> 'id', 'display_name', m ->> 'name') order by n)
    from jsonb_array_elements(roster) with ordinality as items(m,n)
  ), roster);
  assert exists (select 1 from public.group_members gm where gm.id = friend_member
    and gm.invited_user_id = friend_id and gm.status = 'pending'), 'friend invite was altered by roster save';
  assert exists (select 1 from public.groups g where g.id = test_group_id
    and g.client_snapshot #>> '{group,trips,0,id}' = 'invite-test-trip'), 'roster edit lost the current trip';

  -- Model a token issued against a friend slot by the old UUID-only RPC.
  reset role;
  select i.id into strict invitation_id from public.group_member_invitations i where i.group_member_id = friend_member;
  insert into public.group_invitations(group_id, group_member_id, created_by_user_id, token_hash, expires_at)
  values (test_group_id, friend_member, owner_id, extensions.digest(old_friend_token, 'sha256'), clock_timestamp() + interval '1 day');
  set local role authenticated;

  perform set_config('request.jwt.claim.sub', recipient_id::text, true);
  assert not public.is_group_member(test_group_id), 'membership visible before acceptance';
  assert not exists (select 1 from public.groups g where g.id = test_group_id), 'group row visible before acceptance';
  assert public.list_my_group_snapshots() = '[]'::jsonb, 'snapshot visible before acceptance';
  assert not has_table_privilege(current_user, 'public.group_invitations', 'SELECT'), 'token hashes are readable';
  perform pg_temp.expect_error(format('select public.create_group_invitation(%L, %L, %L)', test_group_id, 'New member', recipient_id),
    'group_not_found_or_not_owner');
  perform pg_temp.expect_error(format('select public.accept_group_invitation(%L, %L)', token, other_id),
    'authentication_required');
  perform pg_temp.expect_error(format('select public.accept_group_invitation(%L)', first_token), 'invitation_invalid');
  perform pg_temp.expect_error(format('select public.accept_group_invitation(%L)', old_friend_token), 'invitation_invalid');
  perform pg_temp.expect_error(format('select public.accept_group_member_invitation(%L)', invitation_id),
    'invitation_not_found_or_already_handled');
  perform pg_temp.expect_error('select public.accept_group_invitation(''malformed'')', 'invitation_invalid');

  preview := public.preview_group_invitation(token, recipient_id);
  assert preview - 'expiresAt' = '{"groupName":"Final","memberName":"Link invitee"}'::jsonb, 'unexpected preview payload';
  assert not public.is_group_member(test_group_id), 'preview changed membership';

  reset role;
  update public.group_invitations set expires_at = clock_timestamp() - interval '1 second'
  where token_hash = extensions.digest(token, 'sha256');
  set local role authenticated;
  perform pg_temp.expect_error(format('select public.accept_group_invitation(%L)', token), 'invitation_expired');

  perform set_config('request.jwt.claim.sub', owner_id::text, true);
  token := public.create_group_invitation(test_group_id, 'Link invitee', owner_id) ->> 'token';
  perform pg_temp.expect_error(format('select public.accept_group_invitation(%L)', token),
    'invitation_account_already_in_group');
  perform set_config('request.jwt.claim.sub', friend_id::text, true);
  perform pg_temp.expect_error(format('select public.accept_group_invitation(%L)', token),
    'invitation_account_already_in_group');
  assert jsonb_array_length(public.list_my_group_invitations()) = 1, 'friend invite disappeared';
  assert (public.accept_group_member_invitation(invitation_id) ->> 'status') = 'accepted', 'friend acceptance failed';

  perform set_config('request.jwt.claim.sub', recipient_id::text, true);
  accepted := public.accept_group_invitation(token, recipient_id);
  assert accepted ->> 'groupId' = 'invite-test', 'did not return the app group ID';
  assert public.is_group_member(test_group_id), 'acceptance did not activate membership';
  assert public.list_my_group_snapshots() #>> array['0','memberStatuses',accepted ->> 'memberId'] = 'active',
    'snapshot did not reflect acceptance';
  perform pg_temp.expect_error(format('select public.accept_group_invitation(%L)', token), 'invitation_already_used');

  perform set_config('request.jwt.claim.sub', other_id::text, true);
  perform pg_temp.expect_error(format('select public.accept_group_invitation(%L)', token), 'invitation_already_used');
  assert not public.is_group_member(test_group_id), 'replay activated a second account';
end;
$$;

rollback;
