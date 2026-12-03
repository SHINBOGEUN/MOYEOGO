begin;

create function public.edit_group_trip_details(
  requested_group_id uuid,
  requested_trip_id text,
  expected_details jsonb,
  requested_details jsonb
) returns void language plpgsql security definer set search_path = '' as $$
declare
  actor_id uuid := auth.uid();
  editable_fields constant text[] := array['name', 'destination', 'detailAddress', 'dateRange', 'treasurerId'];
  saved_snapshot jsonb;
  trip_path text[];
  saved_trip jsonb;
  saved_details jsonb;
  match_count integer;
  date_parts text[];
  start_date date;
  end_date date;
begin
  if actor_id is null then raise exception 'authentication_required'; end if;

  if jsonb_typeof(requested_details) is distinct from 'object'
     or requested_details - editable_fields <> '{}'::jsonb
     or exists (select 1 from unnest(editable_fields) as field(key)
                where jsonb_typeof(requested_details -> field.key) is distinct from 'string')
     or btrim(requested_details ->> 'name') = ''
     or btrim(requested_details ->> 'destination') = ''
     or btrim(requested_details ->> 'treasurerId') = '' then
    raise exception 'invalid_group_trip';
  end if;

  date_parts := regexp_match(requested_details ->> 'dateRange',
    '^\s*([0-9]{4})\.\s*([0-9]{1,2})\.\s*([0-9]{1,2})\.\s*-\s*([0-9]{4})\.\s*([0-9]{1,2})\.\s*([0-9]{1,2})\.\s*$');
  if date_parts is null then raise exception 'invalid_group_trip_date_range'; end if;
  begin
    start_date := make_date(date_parts[1]::integer, date_parts[2]::integer, date_parts[3]::integer);
    end_date := make_date(date_parts[4]::integer, date_parts[5]::integer, date_parts[6]::integer);
  exception when datetime_field_overflow then
    raise exception 'invalid_group_trip_date_range';
  end;
  if end_date < start_date then raise exception 'invalid_group_trip_date_range'; end if;

  -- Creation, deletion and trip sync take the same group lock before reading their inputs.
  select g.client_snapshot into saved_snapshot
  from public.groups g
  where g.id = requested_group_id and g.owner_user_id = actor_id
  for update;
  if jsonb_typeof(saved_snapshot #> '{group,trips}') is distinct from 'array' then
    raise exception 'group_trip_not_found_or_forbidden';
  end if;

  select count(*), array['group', 'trips', (min(item.ordinality) - 1)::text]
  into match_count, trip_path
  from jsonb_array_elements(saved_snapshot #> '{group,trips}') with ordinality as item(value, ordinality)
  where item.value ->> 'id' = requested_trip_id;
  if match_count <> 1 then raise exception 'group_trip_not_found_or_forbidden'; end if;

  saved_trip := saved_snapshot #> trip_path;
  saved_details := jsonb_build_object(
    'name', saved_trip -> 'name',
    'destination', saved_trip -> 'destination',
    'detailAddress', coalesce(saved_trip ->> 'detailAddress', ''),
    'dateRange', saved_trip -> 'dateRange',
    'treasurerId', saved_trip -> 'treasurerId'
  );
  if saved_details is distinct from expected_details then raise exception 'group_trip_details_conflict'; end if;
  if saved_details = requested_details then return; end if;

  if (saved_details -> 'treasurerId') is distinct from (requested_details -> 'treasurerId')
     and not exists (select 1 from jsonb_array_elements(saved_snapshot #> '{group,members}') as member(value)
                     where member.value ->> 'id' = requested_details ->> 'treasurerId') then
    raise exception 'invalid_group_trip_treasurer';
  end if;

  saved_snapshot := jsonb_set(saved_snapshot, trip_path, saved_trip || requested_details, false);
  if octet_length(saved_snapshot::text) > 1000000 then raise exception 'invalid_group_snapshot'; end if;

  update public.groups
  set client_snapshot = saved_snapshot, updated_at = clock_timestamp()
  where id = requested_group_id;
end;
$$;

revoke all on function public.edit_group_trip_details(uuid, text, jsonb, jsonb) from public, anon;
grant execute on function public.edit_group_trip_details(uuid, text, jsonb, jsonb) to authenticated;

comment on function public.edit_group_trip_details(uuid, text, jsonb, jsonb) is
  'Owner-only update of five editable fields on one existing app trip in the current locked group snapshot. Rejects stale editable fields.';

notify pgrst, 'reload schema';

commit;
