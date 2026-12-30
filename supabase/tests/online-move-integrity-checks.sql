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
reset role;
select 'Online move integrity: PASS' as result;
