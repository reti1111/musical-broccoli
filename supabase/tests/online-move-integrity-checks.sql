set role service_role;
do $move_race_check$
declare accepted_count integer; total_count integer; move_count integer; current_position text;
begin
  select count(*) filter(where accepted),count(*) into accepted_count,total_count from public.move_commit_attempts;
  select count(*) into move_count from public.game_moves where game_id='20000000-0000-4000-8000-000000000001';
  select current_fen into current_position from public.games where id='20000000-0000-4000-8000-000000000001';
  if accepted_count<>1 or total_count<>16 or move_count<>1 then
    raise exception 'Duplicate move race invariant failed: accepted %, attempts %, move rows %',accepted_count,total_count,move_count;
  end if;
  if current_position<>'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1' then
    raise exception 'Unexpected authoritative FEN after duplicate move race: %',current_position;
  end if;
end
$move_race_check$;

-- Black's legitimate reply from the new FEN is accepted.
select public.veyra_test_move_attempt(
 '20000000-0000-4000-8000-000000000001'::uuid,
 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'::uuid,
 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
 'e5','e7e5','1. e4 e5 *',178000
);

-- A stale white request and a non-player request must be rejected.
select public.veyra_test_move_attempt(
 '20000000-0000-4000-8000-000000000001'::uuid,
 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,
 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
 'e4','e2e4','1. e4 *',179000
);
select public.veyra_test_move_attempt(
 '20000000-0000-4000-8000-000000000001'::uuid,
 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'::uuid,
 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2',
 'Nf3','g1f3','1. e4 e5 2. Nf3 *',177000
);

do $move_acl_check$
begin
 if has_function_privilege('anon','public.veyra_commit_move(uuid,uuid,text,text,text,text,text,bigint,text,text)','EXECUTE')
   or has_function_privilege('authenticated','public.veyra_commit_move(uuid,uuid,text,text,text,text,text,bigint,text,text)','EXECUTE') then
   raise exception 'Browser roles must not execute the authoritative move RPC directly';
 end if;
 if not has_function_privilege('service_role','public.veyra_commit_move(uuid,uuid,text,text,text,text,text,bigint,text,text)','EXECUTE') then
   raise exception 'service_role must execute the authoritative move RPC';
 end if;
 if has_function_privilege('anon','public.veyra_flag_timeout_v2(uuid,uuid,text,text)','EXECUTE')
   or has_function_privilege('authenticated','public.veyra_flag_timeout_v2(uuid,uuid,text,text)','EXECUTE')
   or has_function_privilege('anon','public.veyra_apply_game_rating(public.games)','EXECUTE')
   or has_function_privilege('authenticated','public.veyra_apply_game_rating(public.games)','EXECUTE') then
   raise exception 'Browser roles must not execute timeout or rating RPCs directly';
 end if;
 if not has_function_privilege('service_role','public.veyra_flag_timeout_v2(uuid,uuid,text,text)','EXECUTE')
   or not has_function_privilege('service_role','public.veyra_apply_game_rating(public.games)','EXECUTE') then
   raise exception 'service_role must execute timeout and rating RPCs';
 end if;
end
$move_acl_check$;

do $move_final_check$
declare accepted_count integer; total_count integer; move_count integer; current_position text;
begin
 select count(*) filter(where accepted),count(*) into accepted_count,total_count from public.move_commit_attempts;
 select count(*) into move_count from public.game_moves where game_id='20000000-0000-4000-8000-000000000001';
 select current_fen into current_position from public.games where id='20000000-0000-4000-8000-000000000001';
 if accepted_count<>2 or total_count<>19 or move_count<>2 then
   raise exception 'Move integrity checks failed: accepted %, attempts %, move rows %',accepted_count,total_count,move_count;
 end if;
 if current_position<>'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2' then
   raise exception 'Final authoritative position mismatch: %',current_position;
 end if;
end
$move_final_check$;

-- Terminal-state races: a final checkmating move and a timeout claim must
-- compete for the same active-game row, and rating application must happen once.
select public.veyra_test_terminal_move(
 '20000000-0000-4000-8000-000000000002'::uuid,
 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'::uuid,
 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq g3 0 2',
 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3',
 'Qh4#','d8h4','1. f3 e5 2. g4 Qh4# 0-1',177000,'0-1','checkmate'
);
select public.veyra_test_timeout_attempt(
 '20000000-0000-4000-8000-000000000002'::uuid,
 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'::uuid,
 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq g3 0 2',
 '1-0'
);

select public.veyra_test_timeout_attempt(
 '20000000-0000-4000-8000-000000000003'::uuid,
 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'::uuid,
 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq g3 0 2',
 '1-0'
);
select public.veyra_test_terminal_move(
 '20000000-0000-4000-8000-000000000003'::uuid,
 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'::uuid,
 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq g3 0 2',
 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3',
 'Qh4#','d8h4','1. f3 e5 2. g4 Qh4# 0-1',177000,'0-1','checkmate'
);

do $terminal_race_check$
declare accepted_count integer; total_count integer; rating_count integer;
  move_first_count integer; timeout_first_count integer;
  game2_status text; game2_result text; game2_termination text;
  game3_status text; game3_result text; game3_termination text;
begin
  select count(*) filter(where accepted),count(*) into accepted_count,total_count
  from public.terminal_commit_attempts
  where game_id in ('20000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000003');
  if accepted_count<>2 or total_count<>4 then
    raise exception 'Terminal race acceptance mismatch: accepted %, attempts %',accepted_count,total_count;
  end if;

  select count(*) into rating_count from public.rating_application_attempts
  where game_id in ('20000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000003');
  if rating_count<>2 then
    raise exception 'Terminal rating side effect must run exactly twice (once per game), got %',rating_count;
  end if;
  select count(*) into move_first_count from public.rating_application_attempts
    where game_id='20000000-0000-4000-8000-000000000002';
  select count(*) into timeout_first_count from public.rating_application_attempts
    where game_id='20000000-0000-4000-8000-000000000003';
  if move_first_count<>1 or timeout_first_count<>1 then
    raise exception 'Rating side effect was not exactly-once per terminal game';
  end if;

  select status,result,termination into game2_status,game2_result,game2_termination
  from public.games where id='20000000-0000-4000-8000-000000000002';
  select status,result,termination into game3_status,game3_result,game3_termination
  from public.games where id='20000000-0000-4000-8000-000000000003';
  if game2_status<>'completed' or game2_result<>'0-1' or game2_termination<>'checkmate' then
    raise exception 'Checkmate-first terminal result was overwritten: %, %, %',game2_status,game2_result,game2_termination;
  end if;
  if game3_status<>'completed' or game3_result<>'1-0' or game3_termination<>'timeout' then
    raise exception 'Timeout-first terminal result was overwritten: %, %, %',game3_status,game3_result,game3_termination;
  end if;
  if (select count(*) from public.game_moves where game_id='20000000-0000-4000-8000-000000000002')<>4
    or (select count(*) from public.game_moves where game_id='20000000-0000-4000-8000-000000000003')<>3 then
    raise exception 'Terminal transition move-log row counts are incorrect';
  end if;
end
$terminal_race_check$;

reset role;
select 'Online move integrity: PASS' as result;

-- The move and timeout RPCs were invoked from two separate pgbench sessions.
do $concurrent_terminal_race_check$
declare
  accepted_count integer;
  total_count integer;
  rating_count integer;
  move_count integer;
  final_status text;
  final_result text;
  final_termination text;
begin
  select count(*) filter(where accepted),count(*)
    into accepted_count,total_count
  from public.terminal_commit_attempts
  where game_id='20000000-0000-4000-8000-000000000004';
  if accepted_count<>1 or total_count<>8 then
    raise exception 'Concurrent move-timeout race must accept exactly one of eight requests; accepted %, attempts %',
      accepted_count,total_count;
  end if;
  if (select count(*) from public.terminal_commit_attempts
      where game_id='20000000-0000-4000-8000-000000000004' and action='move')<>4
    or (select count(*) from public.terminal_commit_attempts
      where game_id='20000000-0000-4000-8000-000000000004' and action='timeout')<>4 then
    raise exception 'Expected four concurrent move requests and four concurrent timeout requests';
  end if;

  select status,result,termination into final_status,final_result,final_termination
  from public.games where id='20000000-0000-4000-8000-000000000004';
  if final_status<>'completed' or not (
    (final_termination='checkmate' and final_result='0-1')
    or (final_termination='timeout' and final_result='1-0')
  ) then
    raise exception 'Concurrent terminal result is inconsistent: status %, result %, termination %',
      final_status,final_result,final_termination;
  end if;

  select count(*) into rating_count from public.rating_application_attempts
  where game_id='20000000-0000-4000-8000-000000000004';
  if rating_count<>1 then
    raise exception 'Concurrent terminal race must apply rating exactly once, got %',rating_count;
  end if;

  select count(*) into move_count from public.game_moves
  where game_id='20000000-0000-4000-8000-000000000004';
  if final_termination='checkmate' and move_count<>4 then
    raise exception 'Checkmate winner must append exactly one final move, got % rows',move_count;
  end if;
  if final_termination='timeout' and move_count<>3 then
    raise exception 'Timeout winner must not append the rejected mate move, got % rows',move_count;
  end if;

  if not exists(select 1 from public.terminal_commit_attempts
    where game_id='20000000-0000-4000-8000-000000000004' and action='move')
    or not exists(select 1 from public.terminal_commit_attempts
    where game_id='20000000-0000-4000-8000-000000000004' and action='timeout') then
    raise exception 'Both concurrent request types must be represented in the race log';
  end if;
end
$concurrent_terminal_race_check$;

select 'Concurrent move-vs-timeout race: PASS' as result;
