select
  pg_catalog.to_regprocedure('public.cancel_friend_request(uuid)') is not null
  and pg_catalog.to_regprocedure('public.remove_friend(uuid)') is not null as applied;
