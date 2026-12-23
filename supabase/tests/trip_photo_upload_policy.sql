-- Run as administrator in a disposable database after 202612230002.
-- Who may insert a new photo object at <group>/<trip>/<photo>. Everything rolls back.
begin;

-- Inserts one object as the given account and returns 'ok' or the error text.
create function pg_temp.up(actor uuid, object_key text) returns text language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', actor::text, true);
  perform set_config('storage.operation', 'storage.object.upload', true);
  set local role authenticated;
  insert into storage.objects(bucket_id, name, owner_id, metadata)
  values ('moyeogo-trip-photos', object_key, actor::text, '{"mimetype":"image/jpeg","size":1}');
  reset role;
  return 'ok';
exception when others then
  reset role;
  return sqlerrm;
end;
$$;

insert into auth.users(id, email) values
  ('4da248e0-99aa-4200-856d-000000000801', 'up-owner@example.invalid'),
  ('4da248e0-99aa-4200-856d-000000000802', 'up-member@example.invalid'),
  ('4da248e0-99aa-4200-856d-000000000803', 'up-pending@example.invalid'),
  ('4da248e0-99aa-4200-856d-000000000804', 'up-left@example.invalid'),
  ('4da248e0-99aa-4200-856d-000000000805', 'up-other@example.invalid'),
  ('4da248e0-99aa-4200-856d-000000000806', 'up-pathname@example.invalid');

do $$
declare
  o uuid := '4da248e0-99aa-4200-856d-000000000801';
  m uuid := '4da248e0-99aa-4200-856d-000000000802';
  p uuid := '4da248e0-99aa-4200-856d-000000000803';
  l uuid := '4da248e0-99aa-4200-856d-000000000804';
  x uuid := '4da248e0-99aa-4200-856d-000000000805';
  y uuid := '4da248e0-99aa-4200-856d-000000000806';
  gid uuid := '4da248e0-99aa-4200-856d-000000000800';
  other_gid uuid := '4da248e0-99aa-4200-856d-000000000810';
  path_gid uuid := '4da248e0-99aa-4200-856d-000000000820';
  base text := gid::text || '/trip/';
  r text;
begin
  insert into public.groups(id, name, owner_user_id, client_group_id, client_snapshot) values
    (gid, 'Upload group', o, 'g-up',
      '{"version":1,"group":{"id":"g-up","name":"Upload group","members":[],"trips":[{"id":"trip"}]}}'),
    (other_gid, 'Other group', x, 'g-up-other',
      '{"version":1,"group":{"id":"g-up-other","name":"Other group","members":[],"trips":[{"id":"trip"}]}}'),
    -- A group whose name has the exact shape of a path into the first group.
    (path_gid, gid::text || '/trip/name-trick', y, 'g-up-path',
      '{"version":1,"group":{"id":"g-up-path","name":"x","members":[],"trips":[{"id":"trip"}]}}');
  -- Migration 1 adds the owner member by trigger; add it only if that trigger is off.
  insert into public.group_members(group_id, user_id, display_name, role, status)
  select g.id, g.owner_user_id, 'Owner', 'owner', 'active' from public.groups g
  where g.id in (gid, other_gid, path_gid)
    and not exists (select 1 from public.group_members gm where gm.group_id = g.id and gm.user_id = g.owner_user_id);
  insert into public.group_members(group_id, user_id, display_name, role, status) values
    (gid, m, 'Member', 'member', 'active'),
    (gid, p, 'Pending', 'member', 'pending'),
    (gid, l, 'Left', 'member', 'removed');

  r := pg_temp.up(o, base || 'by-owner');
  assert r = 'ok', 'owner upload: ' || r;
  r := pg_temp.up(m, base || 'by-member');
  assert r = 'ok', 'member upload: ' || r;
  r := pg_temp.up(p, base || 'by-pending');
  assert r like '%row-level security%', 'pending invite must be refused: ' || r;
  r := pg_temp.up(l, base || 'by-left');
  assert r like '%row-level security%', 'removed member must be refused: ' || r;
  r := pg_temp.up(x, base || 'by-other');
  assert r like '%row-level security%', 'member of another group must be refused: ' || r;
  r := pg_temp.up(y, base || 'name-trick');
  assert r like '%row-level security%', 'group name shaped like a path must not open another group: ' || r;
  -- Each refused account can still use its own group, so the refusals above are about the path.
  r := pg_temp.up(x, other_gid::text || '/trip/own');
  assert r = 'ok', 'other group owner in own group: ' || r;
  r := pg_temp.up(y, path_gid::text || '/trip/own');
  assert r = 'ok', 'path-named group owner in own group: ' || r;
  -- A trip missing from the group snapshot stays closed even for the owner.
  r := pg_temp.up(o, gid::text || '/no-such-trip/x');
  assert r like '%row-level security%', 'unknown trip must be refused: ' || r;

  assert (select count(*) from storage.objects where name like gid::text || '/%') = 2;
end;
$$;

rollback;
