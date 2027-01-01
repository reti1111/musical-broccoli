-- All sessions impersonate one identity but request different pools.
-- The per-player advisory lock must leave exactly one queue row and no games.
set role service_role;
select public.veyra_join_matchmaking(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,
  180 + (:client_id * 60),
  2,
  false,
  1200,
  500
);
