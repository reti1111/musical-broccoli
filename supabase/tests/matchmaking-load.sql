-- pgbench workload. Each transaction uses a fresh synthetic identity.
-- It runs only against the ephemeral CI Postgres service.
set role service_role;
select public.veyra_join_matchmaking(
  md5(random()::text || clock_timestamp()::text)::uuid,
  180,
  2,
  false,
  1200,
  500
);
