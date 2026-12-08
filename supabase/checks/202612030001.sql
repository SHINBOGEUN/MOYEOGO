select
  exists (
    select 1 from pg_catalog.pg_proc p
    where p.oid = pg_catalog.to_regprocedure('public.apply_group_trip_sync_change(uuid, text, text, text, jsonb, bigint, uuid)')
      and pg_catalog.strpos(p.prosrc, 'prior_expense.payer_member_client_id=payer_value') > 0
      and pg_catalog.strpos(p.prosrc, 'prior_expense.participant_member_client_ids ? p.value') > 0
  )
  and exists (
    select 1 from pg_catalog.pg_proc p
    where p.oid = pg_catalog.to_regprocedure('public.request_group_trip_settlement(uuid, text, bigint, jsonb)')
      and pg_catalog.strpos(p.prosrc, 'with saved_members as (') > 0
      and pg_catalog.strpos(p.prosrc, 'settlement_transfer_plan_mismatch') > 0
  ) as applied;
