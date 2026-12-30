-- Real concurrent pairing workload. Clients are grouped into pairs.
-- Each client gets one unique identity; both clients in a pair use the same
-- deterministic pairing key so the RPC must create actual games under contention.
\set pair_no ((:client_id + 1) / 2)
\set side (:client_id % 2)
\set user_id 'md5(''veyra-load-'' || :'run_id' || ''-pair-'' || :pair_no || ''-side-'' || :side)::uuid'
set role service_role;
select public.veyra_join_matchmaking(
  :user_id,
  180,
  2,
  false,
  1200,
  500
);
