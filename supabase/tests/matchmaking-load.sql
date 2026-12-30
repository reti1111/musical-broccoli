-- Real concurrent pairing workload. Adjacent pgbench clients form pairs.
-- :client_id is pgbench's built-in client index; :run_id is passed via -D.
set role service_role;
select public.veyra_join_matchmaking(
  md5('veyra-load-' || :run_id || '-pair-' || (:client_id / 2)::text || '-side-' || (:client_id % 2)::text)::uuid,
  180,
  2,
  false,
  1200,
  500
);
