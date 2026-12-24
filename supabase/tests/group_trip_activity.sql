-- Run as administrator in a disposable database after 202612240001.
-- Covers list_group_trip_activity: it runs (no 42702), five-row pages with a cursor that
-- survives a created_at tie across the page edge, empty and one-row trips, the expense.create
-- projection, and who is refused. Everything rolls back.
begin;

-- Returns the error text of one statement, or 'ok'.
create function pg_temp.err(statement text) returns text language plpgsql as $$
begin
  execute statement;
  return 'ok';
exception when others then
  return sqlerrm;
end;
$$;

-- Calls list_group_trip_activity as the given account; rows as a jsonb array in returned order.
create function pg_temp.act(actor uuid, trip text, lim integer default 5, cur text default null,
  gid uuid default '4da248e0-99aa-4200-856d-000000000700') returns jsonb language plpgsql as $$
declare
  result jsonb;
begin
  perform set_config('request.jwt.claim.sub', coalesce(actor::text, ''), true);
  set local role authenticated;
  select coalesce(jsonb_agg(s.x order by s.n), '[]'::jsonb) into result
  from (select to_jsonb(r) x, row_number() over () n
        from public.list_group_trip_activity(gid, trip, lim, cur) r) s;
  reset role;
  return result;
exception when others then
  reset role;
  raise;
end;
$$;

create function pg_temp.act_err(actor uuid, trip text, cur text default null,
  gid uuid default '4da248e0-99aa-4200-856d-000000000700') returns text language plpgsql as $$
begin
  perform pg_temp.act(actor, trip, 5, cur, gid);
  return 'ok';
exception when others then
  return sqlerrm;
end;
$$;

insert into auth.users(id, email, raw_user_meta_data) values
  ('4da248e0-99aa-4200-856d-000000000701', 'activity-owner@example.invalid', '{}'),
  ('4da248e0-99aa-4200-856d-000000000702', 'activity-member@example.invalid', '{}'),
  ('4da248e0-99aa-4200-856d-000000000703', 'activity-left@example.invalid', '{}'),
  ('4da248e0-99aa-4200-856d-000000000704', 'activity-pending@example.invalid', '{}'),
  ('4da248e0-99aa-4200-856d-000000000705', 'activity-outsider@example.invalid', '{}');

do $$
declare
  o uuid := '4da248e0-99aa-4200-856d-000000000701';  -- group owner
  m uuid := '4da248e0-99aa-4200-856d-000000000702';  -- active member
  l uuid := '4da248e0-99aa-4200-856d-000000000703';  -- member who left
  p uuid := '4da248e0-99aa-4200-856d-000000000704';  -- invited, not yet joined
  z uuid := '4da248e0-99aa-4200-856d-000000000705';  -- owner of another group only
  gid uuid := '4da248e0-99aa-4200-856d-000000000700';
  other_gid uuid := '4da248e0-99aa-4200-856d-000000000799';
  t0 timestamptz := '2026-12-20 10:00:00+00';
  page1 jsonb;
  page2 jsonb;
  r jsonb;
  ids text[];
begin
  insert into public.groups(id, name, owner_user_id, client_group_id, client_snapshot)
  values (gid, 'Activity group', o, 'g-activity',
    '{"version":1,"group":{"id":"g-activity","name":"Activity group","members":[],"trips":[{"id":"trip"},{"id":"empty"},{"id":"one"}]}}'),
    (other_gid, 'Other group', z, 'g-other',
    '{"version":1,"group":{"id":"g-other","name":"Other group","members":[],"trips":[{"id":"trip"}]}}');
  insert into public.group_members(group_id, user_id, display_name, role, status, client_member_id)
  select gid, o, 'Owner', 'owner', 'active', 'owner'
  where not exists (select 1 from public.group_members x where x.group_id = gid and x.user_id = o);
  insert into public.group_members(group_id, user_id, display_name, role, status, client_member_id) values
    (gid, m, 'Member', 'member', 'active', 'member'),
    (gid, l, 'Left', 'member', 'removed', 'left'),
    (gid, p, 'Pending', 'member', 'pending', 'pending');

  -- Seven listed events in "trip"; events 5 and 6 share created_at so the page edge is a tie.
  insert into public.group_sync_events(id, group_id, trip_client_id, entity_type, entity_client_id, action,
    entity_version, group_revision, actor_user_id, created_at) values
    ('00000000-0000-4000-8000-000000000001', gid, 'trip', 'photo', 'p1', 'photo.upsert', 1, 1, o, t0 + interval '1 minute'),
    ('00000000-0000-4000-8000-000000000002', gid, 'trip', 'expense', 'x1', 'expense.create', 1, 2, m, t0 + interval '2 minutes'),
    ('00000000-0000-4000-8000-000000000003', gid, 'trip', 'expense', 'x1', 'expense.update', 2, 3, m, t0 + interval '3 minutes'),
    ('00000000-0000-4000-8000-000000000004', gid, 'trip', 'photo', 'p1', 'photo.set_cover', 2, 4, o, t0 + interval '4 minutes'),
    ('00000000-0000-4000-8000-000000000005', gid, 'trip', 'settlement', 's', 'settlement.complete', 1, 5, o, t0 + interval '5 minutes'),
    ('00000000-0000-4000-8000-000000000006', gid, 'trip', 'settlement', 's', 'settlement.reopen', 2, 6, o, t0 + interval '5 minutes'),
    ('00000000-0000-4000-8000-000000000007', gid, 'trip', 'expense', 'x2', 'expense.create', 1, 7, l, t0 + interval '7 minutes'),
    -- Not listed: another trip, another group.
    ('00000000-0000-4000-8000-000000000008', gid, 'other-trip', 'photo', 'p9', 'photo.upsert', 1, 8, o, t0 + interval '8 minutes'),
    ('00000000-0000-4000-8000-000000000009', other_gid, 'trip', 'photo', 'p9', 'photo.upsert', 1, 1, z, t0 + interval '9 minutes'),
    -- The only event of "one".
    ('00000000-0000-4000-8000-000000000010', gid, 'one', 'expense', 'x3', 'expense.delete', 2, 9, m, t0 + interval '10 minutes');
  insert into public.group_sync_event_audit(event_id, actor_user_id, action, occurred_at, before_state, after_state) values
    ('00000000-0000-4000-8000-000000000002', m, 'expense.create', t0 + interval '2 minutes', null, '{"title":"점심","amount":42000,"payerMemberId":"member"}'),
    ('00000000-0000-4000-8000-000000000003', m, 'expense.update', t0 + interval '3 minutes', '{"title":"점심"}', '{"title":"저녁","amount":50000}'),
    ('00000000-0000-4000-8000-000000000007', l, 'expense.create', t0 + interval '7 minutes', null, '{"title":"택시","amount":8000}');

  assert has_function_privilege('authenticated', 'public.list_group_trip_activity(uuid,text,integer,text)', 'EXECUTE');
  assert not has_function_privilege('anon', 'public.list_group_trip_activity(uuid,text,integer,text)', 'EXECUTE');
  assert not has_table_privilege('authenticated', 'public.group_sync_event_audit', 'SELECT');

  -- Page 1: newest five, newest first, cursor only on the last row.
  page1 := pg_temp.act(m, 'trip');
  assert jsonb_array_length(page1) = 5, page1::text;
  select array_agg(e ->> 'id' order by n) into ids from jsonb_array_elements(page1) with ordinality a(e, n);
  assert ids = array['00000000-0000-4000-8000-000000000007', '00000000-0000-4000-8000-000000000006',
    '00000000-0000-4000-8000-000000000005', '00000000-0000-4000-8000-000000000004',
    '00000000-0000-4000-8000-000000000003'], ids::text;
  assert (select count(*) from jsonb_array_elements(page1) e where e ->> 'next_cursor' is not null) = 1, page1::text;
  assert page1 -> 4 ->> 'next_cursor' is not null, page1::text;
  -- Only expense.create shows title and amount; a member who left has no display name.
  r := page1 -> 0;
  assert r ->> 'action' = 'expense.create' and r ->> 'expense_title' = '택시'
    and (r ->> 'expense_amount_krw')::bigint = 8000 and r ->> 'actor_display_name' is null, r::text;
  r := page1 -> 4;
  assert r ->> 'action' = 'expense.update' and r ->> 'expense_title' is null and r ->> 'expense_amount_krw' is null
    and r ->> 'actor_display_name' = 'Member', r::text;
  assert (page1 -> 0) ?& array['id','group_id','trip_client_id','action','created_at','actor_display_name',
    'expense_title','expense_amount_krw','next_cursor'];
  assert not exists (select 1 from jsonb_array_elements(page1) e, jsonb_object_keys(e) k
    where k not in ('id','group_id','trip_client_id','action','created_at','actor_display_name',
      'expense_title','expense_amount_krw','next_cursor')), 'extra column';

  -- Page 2 from the cursor: the rest, no overlap, no further cursor.
  page2 := pg_temp.act(m, 'trip', 5, page1 -> 4 ->> 'next_cursor');
  select array_agg(e ->> 'id' order by n) into ids from jsonb_array_elements(page2) with ordinality a(e, n);
  assert ids = array['00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001'], ids::text;
  assert not exists (select 1 from jsonb_array_elements(page2) e where e ->> 'next_cursor' is not null), page2::text;
  r := page2 -> 0;
  assert r ->> 'expense_title' = '점심' and (r ->> 'expense_amount_krw')::bigint = 42000
    and r ->> 'actor_display_name' = 'Member', r::text;

  -- Smaller pages walk across the created_at tie (events 5 and 6) without skipping or repeating.
  page1 := pg_temp.act(o, 'trip', 2);
  assert jsonb_array_length(page1) = 2 and page1 -> 1 ->> 'id' = '00000000-0000-4000-8000-000000000006', page1::text;
  page2 := pg_temp.act(o, 'trip', 2, page1 -> 1 ->> 'next_cursor');
  assert page2 -> 0 ->> 'id' = '00000000-0000-4000-8000-000000000005'
    and page2 -> 1 ->> 'id' = '00000000-0000-4000-8000-000000000004', page2::text;
  -- Limits are clamped to 1..5.
  assert jsonb_array_length(pg_temp.act(o, 'trip', 50)) = 5;
  assert jsonb_array_length(pg_temp.act(o, 'trip', 0)) = 1;
  assert jsonb_array_length(pg_temp.act(o, 'trip', null)) = 5;

  -- Empty and one-row trips succeed (both failed with 42702 before 202612240001).
  assert pg_temp.act(m, 'empty') = '[]'::jsonb;
  r := pg_temp.act(m, 'one');
  assert jsonb_array_length(r) = 1 and r -> 0 ->> 'next_cursor' is null and r -> 0 ->> 'action' = 'expense.delete', r::text;

  -- Who is refused.
  assert pg_temp.act_err(null, 'trip') = 'authentication_required';
  assert pg_temp.act_err(z, 'trip') = 'trip_not_found_or_forbidden', 'outsider read the activity';
  assert pg_temp.act_err(l, 'trip') = 'trip_not_found_or_forbidden', 'member who left read the activity';
  assert pg_temp.act_err(p, 'trip') = 'trip_not_found_or_forbidden', 'pending member read the activity';
  assert pg_temp.act_err(m, 'other-trip') = 'trip_not_found_or_forbidden', 'trip missing from the snapshot was listed';
  assert pg_temp.act_err(m, 'trip', null, other_gid) = 'trip_not_found_or_forbidden', 'other group was listed';
  assert pg_temp.act_err(m, 'bad id!') = 'trip_not_found_or_forbidden';
  assert pg_temp.act_err(m, 'trip', 'not a cursor') = 'invalid_group_activity_cursor';
  assert pg_temp.act_err(m, 'trip', encode(convert_to('2026-12-20|x', 'UTF8'), 'base64')) = 'invalid_group_activity_cursor';
  -- The other group's owner sees only that group's own event.
  r := pg_temp.act(z, 'trip', 5, null, other_gid);
  assert jsonb_array_length(r) = 1 and r -> 0 ->> 'id' = '00000000-0000-4000-8000-000000000009', r::text;
end;
$$;

rollback;
