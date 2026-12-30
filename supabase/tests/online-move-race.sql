-- 16 clients submit the same white move from the same expected FEN.
-- Exactly one request may commit; the rest must be rejected as stale.
set role service_role;
select public.veyra_test_move_attempt(
 '20000000-0000-4000-8000-000000000001'::uuid,
 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,
 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
 'e4','e2e4','1. e4 *',179000
);
