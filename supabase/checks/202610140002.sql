select
  exists (
    select 1 from pg_catalog.pg_proc p
    where p.oid = pg_catalog.to_regprocedure('public.register_my_push_token(text, text)')
      and pg_catalog.strpos(p.prosrc, 'on conflict on constraint user_devices_push_token_key') > 0
  ) as applied;
