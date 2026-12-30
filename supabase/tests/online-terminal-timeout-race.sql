-- Run in a dedicated pgbench client concurrently with online-terminal-move-race.sql.
set role service_role;
select public.veyra_test_timeout_race(
 '20000000-0000-4000-8000-000000000004'::uuid,
 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'::uuid,
 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq g3 0 2',
 '1-0'
);
