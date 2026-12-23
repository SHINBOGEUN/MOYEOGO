begin;

-- One short caption and one taken date per shared trip photo. Stored apart from
-- group_trip_sync_photos so a caption edit never bumps the photo version (which
-- would make every phone download the file again) and never touches expenses.
create table public.group_trip_photo_notes (
  group_id uuid not null,
  trip_client_id text not null,
  photo_client_id text not null,
  caption text check (caption is null or (
    char_length(caption) between 1 and 60 and btrim(caption) <> ''
    and caption !~ '[\r\n\u2028\u2029\u0085]')),
  -- The writer is a member row, not an account: the row and its name survive leaving.
  caption_member_id uuid references public.group_members(id) on delete set null,
  taken_on date check (taken_on is null or taken_on between date '1900-01-01' and date '2999-12-31'),
  taken_time time check (taken_time is null or taken_time = date_trunc('second', taken_time::interval)::time),
  date_set_manually boolean not null default false,
  caption_version bigint not null default 0 check (caption_version >= 0),
  date_version bigint not null default 0 check (date_version >= 0),
  updated_at timestamptz not null default now(),
  primary key (group_id, trip_client_id, photo_client_id),
  foreign key (group_id, trip_client_id, photo_client_id)
    references public.group_trip_sync_photos(group_id, trip_client_id, photo_client_id) on delete cascade,
  check (caption is not null or caption_member_id is null)
);

-- Per-member permission to change photo dates. The owner always has it implicitly.
create table public.group_photo_date_editors (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  granted_by uuid references auth.users(id) on delete set null,
  granted_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

alter table public.group_trip_photo_notes enable row level security;
alter table public.group_photo_date_editors enable row level security;
revoke all on public.group_trip_photo_notes, public.group_photo_date_editors from public, anon, authenticated;

-- Shared PhotoNote JSON for the write RPC and the trip snapshot. Null when the photo
-- is not a live photo of that trip. Internal: callers are security definer functions.
create function public.group_trip_photo_note_json(
  requested_group_id uuid, requested_trip_id text, requested_photo_id text, actor_id uuid
) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'caption', n.caption,
    'captionMemberId', n.caption_member_id,
    'captionMemberName', case when n.caption is not null then cm.display_name end,
    'captionMemberActive', coalesce(n.caption is not null and cm.status = 'active' and cm.user_id is not null, false),
    'takenOn', to_char(n.taken_on, 'YYYY-MM-DD'),
    'takenTime', to_char(n.taken_time, 'HH24:MI:SS'),
    'dateSetManually', coalesce(n.date_set_manually, false),
    'captionVersion', coalesce(n.caption_version, 0),
    'dateVersion', coalesce(n.date_version, 0),
    'canEditCaption', me.id is not null and (n.caption is null or cm.id = me.id
      or not coalesce(cm.status = 'active' and cm.user_id is not null, false)),
    'canClearCaption', me.id is not null and n.caption is not null and (cm.id = me.id
      or not coalesce(cm.status = 'active' and cm.user_id is not null, false)
      or g.owner_user_id = actor_id or p.added_by_user_id = actor_id)
  )
  from public.group_trip_sync_photos p
  join public.groups g on g.id = p.group_id
  left join public.group_trip_photo_notes n on n.group_id = p.group_id
    and n.trip_client_id = p.trip_client_id and n.photo_client_id = p.photo_client_id
  left join public.group_members cm on cm.id = n.caption_member_id and cm.group_id = p.group_id
  left join public.group_members me on me.group_id = p.group_id and me.user_id = actor_id
    and me.status = 'active' and actor_id is not null
  where p.group_id = requested_group_id and p.trip_client_id = requested_trip_id
    and p.photo_client_id = requested_photo_id and p.deleted_at is null;
$$;
revoke all on function public.group_trip_photo_note_json(uuid, text, text, uuid) from public, anon, authenticated;

create function public.set_group_trip_photo_note(
  target_group_id uuid,
  target_trip_id text,
  target_photo_id text,
  note_action text,
  note_caption text default null,
  note_taken_on date default null,
  note_taken_time time default null,
  expected_version bigint default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor_id uuid := auth.uid();
  owner_id uuid;
  group_snapshot jsonb;
  me public.group_members%rowtype;
  photo public.group_trip_sync_photos%rowtype;
  note public.group_trip_photo_notes%rowtype;
  writer_active boolean;
  rev bigint;
begin
  if actor_id is null then raise exception 'authentication_required'; end if;
  if target_group_id is null
     or target_trip_id is null or target_trip_id !~ '^[A-Za-z0-9_-]{1,128}$'
     or target_photo_id is null or target_photo_id !~ '^[A-Za-z0-9_-]{1,128}$'
     or note_action is null or note_action not in ('caption.set', 'caption.clear', 'date.file', 'date.set')
     or (note_action in ('caption.set', 'caption.clear', 'date.set') and expected_version is null)
     or (note_action = 'caption.set' and (note_caption is null or char_length(note_caption) not between 1 and 60
       or btrim(note_caption) = '' or note_caption ~ '[\r\n\u2028\u2029\u0085]'))
     or (note_action = 'date.file' and note_taken_on is null)
     or (note_taken_on is not null and note_taken_on not between date '1900-01-01' and date '2999-12-31')
     or (note_taken_time is not null and note_taken_time <> date_trunc('second', note_taken_time::interval)::time) then
    raise exception 'invalid_photo_note';
  end if;

  -- Same group lock as apply_group_trip_sync_change: photo deletes and revisions serialize with this.
  select g.owner_user_id, g.client_snapshot into owner_id, group_snapshot
  from public.groups g where g.id = target_group_id for update;
  select m.* into me from public.group_members m
  where m.group_id = target_group_id and m.user_id = actor_id and m.status = 'active';
  if owner_id is null or me.id is null then raise exception 'photo_note_forbidden'; end if;
  if not exists (
    select 1 from jsonb_array_elements(case when jsonb_typeof(group_snapshot #> '{group,trips}') = 'array'
      then group_snapshot #> '{group,trips}' else '[]'::jsonb end) t(value)
    where t.value ->> 'id' = target_trip_id
  ) then raise exception 'photo_note_not_found'; end if;
  select p.* into photo from public.group_trip_sync_photos p
  where p.group_id = target_group_id and p.trip_client_id = target_trip_id
    and p.photo_client_id = target_photo_id and p.deleted_at is null;
  if photo.group_id is null then raise exception 'photo_note_not_found'; end if;

  insert into public.group_trip_photo_notes(group_id, trip_client_id, photo_client_id)
  values (target_group_id, target_trip_id, target_photo_id) on conflict do nothing;
  select n.* into note from public.group_trip_photo_notes n
  where n.group_id = target_group_id and n.trip_client_id = target_trip_id
    and n.photo_client_id = target_photo_id for update;
  select coalesce(bool_or(w.status = 'active' and w.user_id is not null), false) into writer_active
  from public.group_members w where w.id = note.caption_member_id and w.group_id = target_group_id;

  if note_action = 'caption.set' then
    -- A retry of an applied write succeeds without a new version.
    if note.caption = note_caption and note.caption_member_id = me.id then
      return public.group_trip_photo_note_json(target_group_id, target_trip_id, target_photo_id, actor_id);
    end if;
    if expected_version <> note.caption_version then raise exception 'photo_note_conflict'; end if;
    if note.caption is not null and note.caption_member_id is distinct from me.id and writer_active then
      raise exception 'photo_note_forbidden';
    end if;
    update public.group_trip_photo_notes n
    set caption = note_caption, caption_member_id = me.id, caption_version = n.caption_version + 1, updated_at = now()
    where n.group_id = target_group_id and n.trip_client_id = target_trip_id and n.photo_client_id = target_photo_id;
  elsif note_action = 'caption.clear' then
    if note.caption is null then
      return public.group_trip_photo_note_json(target_group_id, target_trip_id, target_photo_id, actor_id);
    end if;
    if expected_version <> note.caption_version then raise exception 'photo_note_conflict'; end if;
    if note.caption_member_id is distinct from me.id and writer_active
       and owner_id <> actor_id and photo.added_by_user_id <> actor_id then
      raise exception 'photo_note_forbidden';
    end if;
    update public.group_trip_photo_notes n
    set caption = null, caption_member_id = null, caption_version = n.caption_version + 1, updated_at = now()
    where n.group_id = target_group_id and n.trip_client_id = target_trip_id and n.photo_client_id = target_photo_id;
  elsif note_action = 'date.file' then
    if photo.added_by_user_id <> actor_id then raise exception 'photo_date_forbidden'; end if;
    if note.taken_on is not null or note.date_set_manually then
      if not note.date_set_manually and note.taken_on = note_taken_on
         and note.taken_time is not distinct from note_taken_time then
        return public.group_trip_photo_note_json(target_group_id, target_trip_id, target_photo_id, actor_id);
      end if;
      -- The file date is written once and never replaces a date a person chose.
      raise exception 'photo_note_conflict';
    end if;
    update public.group_trip_photo_notes n
    set taken_on = note_taken_on, taken_time = note_taken_time, date_set_manually = false,
      date_version = n.date_version + 1, updated_at = now()
    where n.group_id = target_group_id and n.trip_client_id = target_trip_id and n.photo_client_id = target_photo_id;
  else
    -- Uploading a photo grants no date permission; a revoked editor is refused even on retry.
    if owner_id <> actor_id and not exists (
      select 1 from public.group_photo_date_editors e where e.group_id = target_group_id and e.user_id = actor_id
    ) then raise exception 'photo_date_forbidden'; end if;
    if note.date_set_manually and note.taken_on is not distinct from note_taken_on then
      return public.group_trip_photo_note_json(target_group_id, target_trip_id, target_photo_id, actor_id);
    end if;
    if expected_version <> note.date_version then raise exception 'photo_note_conflict'; end if;
    -- Only the day changes; the taken time stays as read from the file.
    update public.group_trip_photo_notes n
    set taken_on = note_taken_on, date_set_manually = true, date_version = n.date_version + 1, updated_at = now()
    where n.group_id = target_group_id and n.trip_client_id = target_trip_id and n.photo_client_id = target_photo_id;
  end if;

  insert into public.group_trip_sync_revisions(group_id) values (target_group_id) on conflict do nothing;
  update public.group_trip_sync_revisions r set revision = r.revision + 1, updated_at = now()
  where r.group_id = target_group_id returning r.revision into rev;
  insert into public.group_sync_events(group_id, trip_client_id, entity_type, entity_client_id, action,
    entity_version, group_revision, actor_user_id)
  select target_group_id, target_trip_id, 'photo', target_photo_id, 'photo.note',
    n.caption_version + n.date_version, rev, actor_id
  from public.group_trip_photo_notes n
  where n.group_id = target_group_id and n.trip_client_id = target_trip_id and n.photo_client_id = target_photo_id;
  return public.group_trip_photo_note_json(target_group_id, target_trip_id, target_photo_id, actor_id);
end;
$$;

create function public.set_group_photo_date_editor(
  target_group_id uuid, target_user_id uuid, enabled boolean
) returns boolean language plpgsql security definer set search_path = '' as $$
declare
  actor_id uuid := auth.uid();
begin
  if actor_id is null then raise exception 'authentication_required'; end if;
  perform 1 from public.groups g where g.id = target_group_id and g.owner_user_id = actor_id for update;
  if not found then raise exception 'photo_date_editor_forbidden'; end if;
  if target_user_id is null or enabled is null then raise exception 'photo_date_editor_invalid_member'; end if;
  if not enabled then
    delete from public.group_photo_date_editors e where e.group_id = target_group_id and e.user_id = target_user_id;
    return false;
  end if;
  -- The owner already has the permission; only another active account member can receive it.
  if target_user_id = actor_id or not exists (
    select 1 from public.group_members m where m.group_id = target_group_id and m.user_id = target_user_id
      and m.status = 'active' and m.role = 'member'
  ) then raise exception 'photo_date_editor_invalid_member'; end if;
  insert into public.group_photo_date_editors(group_id, user_id, granted_by)
  values (target_group_id, target_user_id, actor_id) on conflict do nothing;
  return true;
end;
$$;

create function public.list_group_photo_date_editors(target_group_id uuid)
returns table(user_id uuid, granted_at timestamptz) language sql stable security definer set search_path = '' as $$
  select e.user_id, e.granted_at
  from public.group_photo_date_editors e
  join public.group_members m on m.group_id = e.group_id and m.user_id = e.user_id and m.status = 'active'
  where e.group_id = target_group_id and exists (
    select 1 from public.group_members me
    where me.group_id = target_group_id and me.user_id = (select auth.uid()) and me.status = 'active'
  )
  order by e.granted_at, e.user_id;
$$;

-- Same values as 202611260001, plus the photo note fields. Old apps ignore the new keys.
create or replace function public.load_group_trip_sync_snapshot(requested_group_id uuid,requested_trip_id text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'groupRevision',coalesce((select r.revision from public.group_trip_sync_revisions r where r.group_id=g.id),0),
    'coverPhotoId',(select s.cover_photo_id from public.group_trip_sync_state s where s.group_id=g.id and s.trip_client_id=requested_trip_id),
    'coverVersion',coalesce((select s.cover_version from public.group_trip_sync_state s where s.group_id=g.id and s.trip_client_id=requested_trip_id),0),
    'settledAt',(select s.settled_at from public.group_trip_sync_state s where s.group_id=g.id and s.trip_client_id=requested_trip_id),
    'settlementVersion',coalesce((select s.settlement_version from public.group_trip_sync_state s where s.group_id=g.id and s.trip_client_id=requested_trip_id),0),
    'inputVersion',coalesce((select s.input_version from public.group_trip_sync_state s where s.group_id=g.id and s.trip_client_id=requested_trip_id),0),
    'photoNotesSupported',true,
    'canEditPhotoDates',g.owner_user_id=m.user_id or exists(select 1 from public.group_photo_date_editors e
      where e.group_id=g.id and e.user_id=m.user_id),
    'photos',coalesce((select jsonb_agg(jsonb_build_object('id',p.photo_client_id,'storageKey',p.storage_key,'mimeType',p.mime_type,
      'sizeBytes',p.size_bytes,'width',p.width,'height',p.height,'latitude',p.latitude,'longitude',p.longitude,'addedAt',p.added_at,'version',p.version,
      'note',case when exists(select 1 from public.group_trip_photo_notes n where n.group_id=p.group_id
          and n.trip_client_id=p.trip_client_id and n.photo_client_id=p.photo_client_id)
        then public.group_trip_photo_note_json(p.group_id,p.trip_client_id,p.photo_client_id,m.user_id) end)
      order by p.added_at,p.photo_client_id) from public.group_trip_sync_photos p where p.group_id=g.id and p.trip_client_id=requested_trip_id and p.deleted_at is null),'[]'::jsonb),
    'expenses',coalesce((select jsonb_agg(jsonb_build_object('id',e.expense_client_id,'title',e.title,'amount',e.amount_krw,
      'payerId',e.payer_member_client_id,'participantIds',e.participant_member_client_ids,'createdByUserId',e.created_by_user_id,'version',e.version)
      order by e.created_at,e.expense_client_id) from public.group_trip_sync_expenses e where e.group_id=g.id and e.trip_client_id=requested_trip_id and e.deleted_at is null),'[]'::jsonb)
  )
  from public.groups g join public.group_members m on m.group_id=g.id and m.user_id=(select auth.uid()) and m.status='active'
  where g.id=requested_group_id and requested_trip_id ~ '^[A-Za-z0-9_-]{1,128}$'
    and exists(select 1 from jsonb_array_elements(case when jsonb_typeof(g.client_snapshot #> '{group,trips}')='array'
      then g.client_snapshot #> '{group,trips}' else '[]'::jsonb end) t(value) where t.value->>'id'=requested_trip_id)
  limit 1;
$$;

-- A deleted photo takes its caption and date with it.
create function public.delete_group_trip_photo_note_on_photo_delete()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.group_trip_photo_notes n
  where n.group_id = new.group_id and n.trip_client_id = new.trip_client_id and n.photo_client_id = new.photo_client_id;
  return new;
end;
$$;
create trigger group_trip_photo_note_photo_deleted
  after update of deleted_at on public.group_trip_sync_photos
  for each row when (old.deleted_at is null and new.deleted_at is not null)
  execute function public.delete_group_trip_photo_note_on_photo_delete();

-- Leaving, removal or an unlinked account ends the date permission; rejoining starts without it.
create function public.delete_group_photo_date_editor_on_member_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.user_id is not null and (tg_op = 'DELETE' or new.status <> 'active' or new.user_id is distinct from old.user_id) then
    delete from public.group_photo_date_editors e where e.group_id = old.group_id and e.user_id = old.user_id;
  end if;
  return null;
end;
$$;
create trigger group_photo_date_editor_member_change
  after update of status, user_id or delete on public.group_members
  for each row execute function public.delete_group_photo_date_editor_on_member_change();

revoke all on function public.delete_group_trip_photo_note_on_photo_delete(),
  public.delete_group_photo_date_editor_on_member_change() from public, anon, authenticated;
revoke all on function public.set_group_trip_photo_note(uuid, text, text, text, text, date, time, bigint),
  public.set_group_photo_date_editor(uuid, uuid, boolean),
  public.list_group_photo_date_editors(uuid),
  public.load_group_trip_sync_snapshot(uuid, text) from public, anon;
grant execute on function public.set_group_trip_photo_note(uuid, text, text, text, text, date, time, bigint),
  public.set_group_photo_date_editor(uuid, uuid, boolean),
  public.list_group_photo_date_editors(uuid),
  public.load_group_trip_sync_snapshot(uuid, text) to authenticated;

comment on table public.group_trip_photo_notes is
  'Caption and taken date per shared trip photo. Written only by set_group_trip_photo_note; deleted with the photo.';
comment on table public.group_photo_date_editors is
  'Members the group owner allowed to change photo dates. Removed when the member stops being an active account.';
comment on function public.set_group_trip_photo_note(uuid, text, text, text, text, date, time, bigint) is
  'caption.set / caption.clear / date.file / date.set on one live photo of a current trip, with per-field versions.';

notify pgrst, 'reload schema';

commit;
