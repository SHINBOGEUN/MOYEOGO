-- Run as administrator in a disposable database after 202612230001.
-- Covers the permission table of the design (section 5), stale and repeated writes,
-- members who leave, deleted photos and the snapshot fields. Everything rolls back.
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

-- Calls set_group_trip_photo_note as the given account.
create function pg_temp.note(actor uuid, photo text, act text, caption text, taken_on date, taken_time time,
  expected bigint, trip text default 'trip') returns jsonb language plpgsql as $$
declare
  result jsonb;
begin
  perform set_config('request.jwt.claim.sub', actor::text, true);
  set local role authenticated;
  result := public.set_group_trip_photo_note('4da248e0-99aa-4200-856d-000000000500', trip, photo, act,
    caption, taken_on, taken_time, expected);
  reset role;
  return result;
exception when others then
  reset role;
  raise;
end;
$$;

create function pg_temp.note_err(actor uuid, photo text, act text, caption text, taken_on date, taken_time time,
  expected bigint, trip text default 'trip') returns text language plpgsql as $$
begin
  perform pg_temp.note(actor, photo, act, caption, taken_on, taken_time, expected, trip);
  return 'ok';
exception when others then
  return sqlerrm;
end;
$$;

create function pg_temp.snap(actor uuid) returns jsonb language plpgsql as $$
declare
  result jsonb;
begin
  perform set_config('request.jwt.claim.sub', actor::text, true);
  set local role authenticated;
  result := public.load_group_trip_sync_snapshot('4da248e0-99aa-4200-856d-000000000500', 'trip');
  reset role;
  return result;
end;
$$;

create function pg_temp.photo_note(actor uuid, photo text) returns jsonb language sql as $$
  select p -> 'note' from jsonb_array_elements(pg_temp.snap(actor) -> 'photos') p where p ->> 'id' = photo;
$$;

create function pg_temp.editor(actor uuid, target uuid, enabled boolean) returns text language plpgsql as $$
declare
  result boolean;
begin
  perform set_config('request.jwt.claim.sub', actor::text, true);
  set local role authenticated;
  result := public.set_group_photo_date_editor('4da248e0-99aa-4200-856d-000000000500', target, enabled);
  reset role;
  return result::text;
exception when others then
  reset role;
  return sqlerrm;
end;
$$;

create function pg_temp.editors(actor uuid) returns uuid[] language plpgsql as $$
declare
  result uuid[];
begin
  perform set_config('request.jwt.claim.sub', actor::text, true);
  set local role authenticated;
  select coalesce(array_agg(e.user_id order by e.user_id), '{}') into result
  from public.list_group_photo_date_editors('4da248e0-99aa-4200-856d-000000000500') e;
  reset role;
  return result;
end;
$$;

insert into auth.users(id, email, raw_user_meta_data) values
  ('4da248e0-99aa-4200-856d-000000000501', 'note-owner@example.invalid', '{}'),
  ('4da248e0-99aa-4200-856d-000000000502', 'note-editor@example.invalid', '{}'),
  ('4da248e0-99aa-4200-856d-000000000503', 'note-uploader@example.invalid', '{}'),
  ('4da248e0-99aa-4200-856d-000000000504', 'note-writer@example.invalid', '{}'),
  ('4da248e0-99aa-4200-856d-000000000505', 'note-other@example.invalid', '{}'),
  ('4da248e0-99aa-4200-856d-000000000506', 'note-outsider@example.invalid', '{}');

do $$
declare
  o uuid := '4da248e0-99aa-4200-856d-000000000501';  -- group owner
  e uuid := '4da248e0-99aa-4200-856d-000000000502';  -- member who will get the date permission
  u uuid := '4da248e0-99aa-4200-856d-000000000503';  -- member who uploads the photos
  w uuid := '4da248e0-99aa-4200-856d-000000000504';  -- member who writes captions and later leaves
  x uuid := '4da248e0-99aa-4200-856d-000000000505';  -- any other member
  z uuid := '4da248e0-99aa-4200-856d-000000000506';  -- owner of another group, not a member here
  gid uuid := '4da248e0-99aa-4200-856d-000000000500';
  other_gid uuid := '4da248e0-99aa-4200-856d-000000000599';
  photo_id text;
  r jsonb;
  rev_before bigint;
  input_before bigint;
  photo_version_before bigint;
  w_member uuid;
  x_member uuid;
  long_caption text := repeat('가', 60);
  emoji_caption text := repeat('😀', 60);
begin
  insert into public.groups(id, name, owner_user_id, client_group_id, client_snapshot)
  values (gid, 'Note group', o, 'g-note',
    '{"version":1,"group":{"id":"g-note","name":"Note group","members":[],"trips":[{"id":"trip"}]}}'),
    (other_gid, 'Other group', z, 'g-other',
    '{"version":1,"group":{"id":"g-other","name":"Other group","members":[],"trips":[{"id":"trip"}]}}');
  insert into public.group_members(group_id, user_id, display_name, role, status, client_member_id)
  select gid, o, 'Owner', 'owner', 'active', 'owner'
  where not exists (select 1 from public.group_members m where m.group_id = gid and m.user_id = o);
  update public.group_members set client_member_id = 'owner' where group_id = gid and user_id = o;
  insert into public.group_members(group_id, user_id, display_name, role, status, client_member_id) values
    (gid, e, 'Editor', 'member', 'active', 'editor'),
    (gid, u, 'Uploader', 'member', 'active', 'uploader'),
    (gid, w, 'Writer', 'member', 'active', 'writer'),
    (gid, x, 'Other', 'member', 'active', 'other');
  select id into w_member from public.group_members where group_id = gid and user_id = w;
  select id into x_member from public.group_members where group_id = gid and user_id = x;

  foreach photo_id in array array['p1', 'p2', 'p3', 'p4', 'p5'] loop
    insert into storage.objects(bucket_id, name, owner_id, metadata)
    values ('moyeogo-trip-photos', gid::text || '/trip/' || photo_id, u::text, '{"mimetype":"image/jpeg","size":42}');
    insert into public.group_trip_sync_photos(group_id, trip_client_id, photo_client_id, storage_key, mime_type,
      size_bytes, added_at, added_by_user_id)
    values (gid, 'trip', photo_id, gid::text || '/trip/' || photo_id, 'image/jpeg', 42,
      '2026-12-23T00:00:00Z', u);
  end loop;
  insert into public.group_trip_sync_state(group_id, trip_client_id) values (gid, 'trip') on conflict do nothing;

  -- Privileges: only the four functions are callable; tables are closed to app roles.
  assert has_function_privilege('authenticated', 'public.set_group_trip_photo_note(uuid,text,text,text,text,date,time,bigint)', 'EXECUTE');
  assert not has_function_privilege('anon', 'public.set_group_trip_photo_note(uuid,text,text,text,text,date,time,bigint)', 'EXECUTE');
  assert not has_function_privilege('authenticated', 'public.group_trip_photo_note_json(uuid,text,text,uuid)', 'EXECUTE');
  assert not has_table_privilege('authenticated', 'public.group_trip_photo_notes', 'SELECT');
  assert not has_table_privilege('authenticated', 'public.group_photo_date_editors', 'INSERT');
  perform set_config('request.jwt.claim.sub', x::text, true);
  set local role authenticated;
  assert pg_temp.err('select 1 from public.group_trip_photo_notes') like 'permission denied%', 'direct read allowed';
  assert pg_temp.err('select public.set_group_trip_photo_note(null, ''trip'', ''p1'', ''caption.set'', ''x'', null, null, 0)') = 'invalid_photo_note';
  reset role;
  perform set_config('request.jwt.claim.sub', '', true);
  set local role authenticated;
  assert pg_temp.err(format('select public.set_group_trip_photo_note(%L, ''trip'', ''p1'', ''caption.set'', ''x'', null, null, 0)', gid))
    = 'authentication_required';
  reset role;

  -- Snapshot: new flags; photos without a note row report null; values otherwise unchanged.
  r := pg_temp.snap(x);
  assert r -> 'photoNotesSupported' = 'true'::jsonb and r -> 'canEditPhotoDates' = 'false'::jsonb, r::text;
  assert r ? 'inputVersion' and r ? 'coverVersion' and r ? 'settlementVersion' and r ? 'expenses';
  assert pg_temp.photo_note(x, 'p1') = 'null'::jsonb;
  assert pg_temp.snap(o) -> 'canEditPhotoDates' = 'true'::jsonb;
  assert pg_temp.snap(z) is null, 'outsider read the snapshot';

  -- Caption validation: 60 characters (also 60 emoji) pass; 61, blank and line breaks fail.
  assert pg_temp.note_err(x, 'p5', 'caption.set', long_caption || '가', null, null, 0) = 'invalid_photo_note';
  assert pg_temp.note_err(x, 'p5', 'caption.set', '   ', null, null, 0) = 'invalid_photo_note';
  assert pg_temp.note_err(x, 'p5', 'caption.set', '', null, null, 0) = 'invalid_photo_note';
  assert pg_temp.note_err(x, 'p5', 'caption.set', null, null, null, 0) = 'invalid_photo_note';
  assert pg_temp.note_err(x, 'p5', 'caption.set', E'one\ntwo', null, null, 0) = 'invalid_photo_note';
  assert pg_temp.note_err(x, 'p5', 'caption.set', E'one\rtwo', null, null, 0) = 'invalid_photo_note';
  assert pg_temp.note_err(x, 'p5', 'caption.set', 'no version', null, null, null) = 'invalid_photo_note';
  assert pg_temp.note_err(x, 'p5', 'caption.edit', 'bad action', null, null, 0) = 'invalid_photo_note';
  assert pg_temp.note_err(u, 'p5', 'date.file', null, null, '10:00', null) = 'invalid_photo_note';
  assert pg_temp.note_err(u, 'p5', 'date.file', null, '2026-12-23', '10:00:00.5', null) = 'invalid_photo_note';
  r := pg_temp.note(x, 'p5', 'caption.set', emoji_caption, null, null, 0);
  assert r ->> 'caption' = emoji_caption and (r ->> 'captionVersion')::bigint = 1, r::text;
  r := pg_temp.note(x, 'p5', 'caption.set', long_caption, null, null, 1);
  assert r ->> 'caption' = long_caption and (r ->> 'captionVersion')::bigint = 2, r::text;

  -- Empty caption: any active account member writes it; others are refused.
  assert pg_temp.note_err(z, 'p1', 'caption.set', 'outsider', null, null, 0) = 'photo_note_forbidden';
  select (select revision from public.group_trip_sync_revisions where group_id = gid),
    (select input_version from public.group_trip_sync_state where group_id = gid and trip_client_id = 'trip'),
    (select version from public.group_trip_sync_photos where group_id = gid and photo_client_id = 'p1')
  into rev_before, input_before, photo_version_before;
  r := pg_temp.note(x, 'p1', 'caption.set', '바다 앞에서', null, null, 0);
  assert r ->> 'caption' = '바다 앞에서' and r ->> 'captionMemberId' = x_member::text
    and r ->> 'captionMemberName' = 'Other' and r -> 'captionMemberActive' = 'true'::jsonb
    and (r ->> 'captionVersion')::bigint = 1 and (r ->> 'dateVersion')::bigint = 0
    and r -> 'canEditCaption' = 'true'::jsonb and r -> 'canClearCaption' = 'true'::jsonb
    and r -> 'takenOn' = 'null'::jsonb and r -> 'dateSetManually' = 'false'::jsonb, r::text;
  -- A caption bumps the group revision and logs photo.note, but leaves the photo and settlement inputs alone.
  assert (select revision from public.group_trip_sync_revisions where group_id = gid) = coalesce(rev_before, 0) + 1;
  assert exists (select 1 from public.group_sync_events ev where ev.group_id = gid and ev.entity_type = 'photo'
    and ev.entity_client_id = 'p1' and ev.action = 'photo.note' and ev.actor_user_id = x
    and ev.group_revision = coalesce(rev_before, 0) + 1);
  assert (select version from public.group_trip_sync_photos where group_id = gid and photo_client_id = 'p1') = photo_version_before;
  assert (select input_version from public.group_trip_sync_state where group_id = gid and trip_client_id = 'trip')
    is not distinct from input_before;
  assert not exists (select 1 from public.group_notifications n where n.group_id = gid), 'caption sent a notification';

  -- The same write repeated after a lost response succeeds without a new version or event.
  r := pg_temp.note(x, 'p1', 'caption.set', '바다 앞에서', null, null, 0);
  assert (r ->> 'captionVersion')::bigint = 1, r::text;
  assert (select revision from public.group_trip_sync_revisions where group_id = gid) = coalesce(rev_before, 0) + 1;

  -- Two members writing an empty caption: the later one gets a conflict and the first text stays.
  assert pg_temp.note_err(w, 'p1', 'caption.set', '늦은 글', null, null, 0) = 'photo_note_conflict';
  assert pg_temp.photo_note(w, 'p1') ->> 'caption' = '바다 앞에서';
  r := pg_temp.photo_note(w, 'p1');
  assert r -> 'canEditCaption' = 'false'::jsonb and r -> 'canClearCaption' = 'false'::jsonb, r::text;
  assert pg_temp.photo_note(o, 'p1') -> 'canClearCaption' = 'true'::jsonb;
  assert pg_temp.photo_note(u, 'p1') -> 'canClearCaption' = 'true'::jsonb;
  assert pg_temp.photo_note(o, 'p1') -> 'canEditCaption' = 'false'::jsonb;

  -- Editing: only the writer. Owner, uploader and others cannot change the text, even with the current version.
  assert pg_temp.note_err(w, 'p1', 'caption.set', '다른 글', null, null, 1) = 'photo_note_forbidden';
  assert pg_temp.note_err(o, 'p1', 'caption.set', '모임장 글', null, null, 1) = 'photo_note_forbidden';
  assert pg_temp.note_err(u, 'p1', 'caption.set', '올린 사람 글', null, null, 1) = 'photo_note_forbidden';
  assert pg_temp.note_err(e, 'p1', 'caption.set', '권한자 글', null, null, 1) = 'photo_note_forbidden';
  -- The same writer on a second phone with a stale version gets a conflict, not an overwrite.
  r := pg_temp.note(x, 'p1', 'caption.set', '바다 앞에서 한 장', null, null, 1);
  assert (r ->> 'captionVersion')::bigint = 2, r::text;
  assert pg_temp.note_err(x, 'p1', 'caption.set', '다른 폰의 글', null, null, 1) = 'photo_note_conflict';

  -- Clearing: writer, owner and uploader may; other members may not. After clearing anyone writes.
  assert pg_temp.note_err(w, 'p1', 'caption.clear', null, null, null, 2) = 'photo_note_forbidden';
  assert pg_temp.note_err(e, 'p1', 'caption.clear', null, null, null, 2) = 'photo_note_forbidden';
  assert pg_temp.note_err(z, 'p1', 'caption.clear', null, null, null, 2) = 'photo_note_forbidden';
  assert pg_temp.note_err(z, 'p2', 'date.file', null, '2026-12-23', null, null) = 'photo_note_forbidden';
  assert pg_temp.note_err(o, 'p1', 'caption.clear', null, null, null, 1) = 'photo_note_conflict';
  r := pg_temp.note(o, 'p1', 'caption.clear', null, null, null, 2);
  assert r -> 'caption' = 'null'::jsonb and r -> 'captionMemberId' = 'null'::jsonb
    and (r ->> 'captionVersion')::bigint = 3 and r -> 'canClearCaption' = 'false'::jsonb, r::text;
  r := pg_temp.note(o, 'p1', 'caption.clear', null, null, null, 2);
  assert (r ->> 'captionVersion')::bigint = 3, 'repeated clear must succeed unchanged';
  r := pg_temp.note(w, 'p1', 'caption.set', '다시 쓴 글', null, null, 3);
  assert r ->> 'captionMemberId' = w_member::text and (r ->> 'captionVersion')::bigint = 4, r::text;
  r := pg_temp.note(u, 'p1', 'caption.clear', null, null, null, 4);
  assert (r ->> 'captionVersion')::bigint = 5, r::text;
  r := pg_temp.note(w, 'p1', 'caption.set', '또 쓴 글', null, null, 5);
  r := pg_temp.note(w, 'p1', 'caption.clear', null, null, null, 6);
  assert (r ->> 'captionVersion')::bigint = 7 and r -> 'caption' = 'null'::jsonb, r::text;

  -- File date: only the uploader, once, while no date exists and nobody chose one.
  assert pg_temp.note_err(x, 'p2', 'date.file', null, '2026-12-23', '23:59:00', null) = 'photo_date_forbidden';
  assert pg_temp.note_err(o, 'p2', 'date.file', null, '2026-12-23', '23:59:00', null) = 'photo_date_forbidden';
  assert pg_temp.note_err(e, 'p2', 'date.file', null, '2026-12-23', '23:59:00', null) = 'photo_date_forbidden';
  r := pg_temp.note(u, 'p2', 'date.file', null, '2026-12-23', '23:59:00', null);
  assert r ->> 'takenOn' = '2026-12-23' and r ->> 'takenTime' = '23:59:00'
    and r -> 'dateSetManually' = 'false'::jsonb and (r ->> 'dateVersion')::bigint = 1
    and (r ->> 'captionVersion')::bigint = 0 and r -> 'caption' = 'null'::jsonb, r::text;
  r := pg_temp.note(u, 'p2', 'date.file', null, '2026-12-23', '23:59:00', 99);
  assert (r ->> 'dateVersion')::bigint = 1, 'repeated file date must succeed unchanged';
  assert pg_temp.note_err(u, 'p2', 'date.file', null, '2026-12-24', '00:01:00', null) = 'photo_note_conflict';
  r := pg_temp.note(u, 'p3', 'date.file', null, '2026-12-24', null, null);
  assert r ->> 'takenOn' = '2026-12-24' and r -> 'takenTime' = 'null'::jsonb, r::text;

  -- Changing dates: owner and granted editors only. Uploading a photo is not enough.
  assert pg_temp.note_err(u, 'p2', 'date.set', null, '2026-12-22', null, 1) = 'photo_date_forbidden';
  assert pg_temp.note_err(x, 'p2', 'date.set', null, '2026-12-22', null, 1) = 'photo_date_forbidden';
  assert pg_temp.note_err(e, 'p2', 'date.set', null, '2026-12-22', null, 1) = 'photo_date_forbidden';
  assert pg_temp.note_err(z, 'p2', 'date.set', null, '2026-12-22', null, 1) = 'photo_note_forbidden';
  assert pg_temp.note_err(o, 'p2', 'date.set', null, '2026-12-22', null, null) = 'invalid_photo_note';

  -- Granting: owner only, to an active account member; a granted editor cannot pass it on.
  assert pg_temp.editor(x, e, true) = 'photo_date_editor_forbidden';
  assert pg_temp.editor(z, e, true) = 'photo_date_editor_forbidden';
  assert pg_temp.editor(o, z, true) = 'photo_date_editor_invalid_member';
  assert pg_temp.editor(o, o, true) = 'photo_date_editor_invalid_member';
  assert pg_temp.editor(o, null, true) = 'photo_date_editor_invalid_member';
  assert pg_temp.editor(o, e, true) = 'true';
  assert pg_temp.editor(o, e, true) = 'true', 'granting twice must succeed';
  assert pg_temp.editor(e, x, true) = 'photo_date_editor_forbidden';
  assert pg_temp.editors(x) = array[e], 'members must see the editor list';
  assert pg_temp.editors(z) = '{}'::uuid[], 'outsider read the editor list';
  assert pg_temp.snap(e) -> 'canEditPhotoDates' = 'true'::jsonb;
  assert pg_temp.snap(u) -> 'canEditPhotoDates' = 'false'::jsonb;

  -- The editor changes only the day; the taken time stays. A stale version is a conflict.
  assert pg_temp.note_err(e, 'p2', 'date.set', null, '2026-12-22', null, 0) = 'photo_note_conflict';
  r := pg_temp.note(e, 'p2', 'date.set', null, '2026-12-22', '08:00:00', 1);
  assert r ->> 'takenOn' = '2026-12-22' and r ->> 'takenTime' = '23:59:00'
    and r -> 'dateSetManually' = 'true'::jsonb and (r ->> 'dateVersion')::bigint = 2, r::text;
  r := pg_temp.note(e, 'p2', 'date.set', null, '2026-12-22', null, 1);
  assert (r ->> 'dateVersion')::bigint = 2, 'repeated date change must succeed unchanged';
  -- A person's date is never replaced by the file date, even by the uploader.
  assert pg_temp.note_err(u, 'p2', 'date.file', null, '2026-12-23', '23:59:00', null) = 'photo_note_conflict';
  -- Owner marks the date unknown; the time is kept and the file date still cannot come back.
  r := pg_temp.note(o, 'p2', 'date.set', null, null, null, 2);
  assert r -> 'takenOn' = 'null'::jsonb and r ->> 'takenTime' = '23:59:00'
    and r -> 'dateSetManually' = 'true'::jsonb and (r ->> 'dateVersion')::bigint = 3, r::text;
  assert pg_temp.note_err(u, 'p2', 'date.file', null, '2026-12-23', '23:59:00', null) = 'photo_note_conflict';
  -- Caption and date have separate versions: a date change does not stale a caption write.
  r := pg_temp.note(x, 'p2', 'caption.set', '밤바다', null, null, 0);
  assert (r ->> 'captionVersion')::bigint = 1 and (r ->> 'dateVersion')::bigint = 3, r::text;
  r := pg_temp.note(o, 'p2', 'date.set', null, '2026-12-21', null, 3);
  assert r ->> 'caption' = '밤바다' and (r ->> 'dateVersion')::bigint = 4, r::text;

  -- Revoking takes effect at once; the dates already changed stay.
  assert pg_temp.editor(o, e, false) = 'false';
  assert pg_temp.note_err(e, 'p2', 'date.set', null, '2026-12-20', null, 4) = 'photo_date_forbidden';
  assert pg_temp.photo_note(o, 'p2') ->> 'takenOn' = '2026-12-21';
  assert pg_temp.editors(o) = '{}'::uuid[];

  -- Leaving removes the date permission; a re-invited account starts without it.
  assert pg_temp.editor(o, e, true) = 'true';
  perform set_config('request.jwt.claim.sub', e::text, true);
  set local role authenticated;
  assert public.leave_remote_group(gid::text);
  reset role;
  assert not exists (select 1 from public.group_photo_date_editors where group_id = gid and user_id = e);
  insert into public.group_members(group_id, user_id, display_name, role, status, client_member_id)
  values (gid, e, 'Editor again', 'member', 'active', 'editor-2');
  assert pg_temp.snap(e) -> 'canEditPhotoDates' = 'false'::jsonb;
  assert pg_temp.note_err(e, 'p2', 'date.set', null, '2026-12-20', null, 4) = 'photo_date_forbidden';
  -- Unlinking an account (status kept active) also removes it.
  assert pg_temp.editor(o, e, true) = 'true';
  update public.group_members set user_id = null where group_id = gid and user_id = e;
  assert not exists (select 1 from public.group_photo_date_editors where group_id = gid and user_id = e);
  -- Other permissions are unchanged: the editor never could delete someone else's photo.
  assert pg_temp.editor(o, x, true) = 'true';
  perform set_config('request.jwt.claim.sub', x::text, true);
  set local role authenticated;
  assert pg_temp.err(format('select public.apply_group_trip_sync_change(%L, ''trip'', ''photo.delete'', ''p4'', ''{}'', 1, gen_random_uuid())', gid))
    = 'photo_delete_forbidden';
  reset role;
  assert pg_temp.editor(o, x, false) = 'false';

  -- A writer who left: the name stays, marked inactive, and anyone may edit or clear.
  r := pg_temp.note(w, 'p3', 'caption.set', '떠난 친구의 글', null, null, 0);
  perform set_config('request.jwt.claim.sub', w::text, true);
  set local role authenticated;
  assert public.leave_remote_group(gid::text);
  reset role;
  r := pg_temp.photo_note(x, 'p3');
  assert r ->> 'caption' = '떠난 친구의 글' and r ->> 'captionMemberName' = 'Writer'
    and r ->> 'captionMemberId' = w_member::text and r -> 'captionMemberActive' = 'false'::jsonb
    and r -> 'canEditCaption' = 'true'::jsonb and r -> 'canClearCaption' = 'true'::jsonb, r::text;
  assert pg_temp.note_err(w, 'p3', 'caption.set', '나간 뒤 글', null, null, 1) = 'photo_note_forbidden';
  r := pg_temp.note(x, 'p3', 'caption.set', '이어 쓴 글', null, null, 1);
  assert r ->> 'captionMemberId' = x_member::text and r -> 'captionMemberActive' = 'true'::jsonb, r::text;
  -- The rejoined account is a new member and does not own its old caption, but may edit an inactive one.
  r := pg_temp.note(u, 'p4', 'caption.set', '올린 사람 글', null, null, 0);
  update public.group_members set status = 'removed', user_id = null where group_id = gid and user_id = u;
  insert into public.group_members(group_id, user_id, display_name, role, status, client_member_id)
  values (gid, w, 'Writer again', 'member', 'active', 'writer-2');
  r := pg_temp.photo_note(w, 'p4');
  assert r -> 'captionMemberActive' = 'false'::jsonb and r -> 'canEditCaption' = 'true'::jsonb, r::text;

  -- Deleted photos: the note row goes with the photo and every action is refused.
  perform set_config('request.jwt.claim.sub', o::text, true);
  set local role authenticated;
  perform public.apply_group_trip_sync_change(gid, 'trip', 'photo.delete', 'p2', '{}', 1, gen_random_uuid());
  reset role;
  assert not exists (select 1 from public.group_trip_photo_notes where group_id = gid and photo_client_id = 'p2');
  assert pg_temp.note_err(x, 'p2', 'caption.set', '삭제 뒤', null, null, 0) = 'photo_note_not_found';
  assert pg_temp.note_err(o, 'p2', 'caption.clear', null, null, null, 1) = 'photo_note_not_found';
  assert pg_temp.note_err(o, 'p2', 'date.set', null, '2026-12-20', null, 4) = 'photo_note_not_found';
  assert pg_temp.note_err(o, 'missing', 'caption.set', '없는 사진', null, null, 0) = 'photo_note_not_found';
  assert pg_temp.note_err(o, 'p1', 'caption.set', '없는 여행', null, null, 0, 'gone') = 'photo_note_not_found';
  assert not exists (select 1 from jsonb_array_elements(pg_temp.snap(o) -> 'photos') p where p ->> 'id' = 'p2');
end;
$$;

rollback;
