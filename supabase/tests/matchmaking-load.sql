-- Real concurrent pairing workload. Clients are grouped into pairs.
-- Every adjacent pair of pgbench clients uses two distinct deterministic
-- synthetic identities that must be paired by the matchmaking RPC.
set role service_role;
select public.veyra_join_matchmaking(
  md5('veyra-load-' || :'run_id' || '-pair-' || ((:client_id + 1) / 2)::text || '-side-' || (:client_id % 2)::text)::uuid,
  180,
  2,
  false,
  1200,
  500
);
