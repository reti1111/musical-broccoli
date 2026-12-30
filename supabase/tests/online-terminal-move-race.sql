-- Run in a dedicated pgbench client concurrently with online-terminal-timeout-race.sql.
set role service_role;
select public.veyra_test_terminal_move_race(
 '20000000-0000-4000-8000-000000000004'::uuid,
 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'::uuid,
 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq g3 0 2',
 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3',
 'Qh4#','d8h4','1. f3 e5 2. g4 Qh4# 0-1',177000,'0-1','checkmate'
);
