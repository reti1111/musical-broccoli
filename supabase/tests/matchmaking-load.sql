-- Adjacent clients pair inside one of four independent time-control pools.
-- This workload allows different pools to progress concurrently.
set role service_role;
select public.veyra_join_matchmaking(
  md5('veyra-load-' || :run_id || '-pool-' || ((:client_id / 2) % 4)::text ||
      '-pair-' || (:client_id / 8)::text || '-side-' || (:client_id % 2)::text)::uuid,
  180 + (((:client_id / 2) % 4) * 60),
  2,
  false,
  1200,
  500
);
