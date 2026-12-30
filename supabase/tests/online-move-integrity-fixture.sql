-- CI-only approximation of the live atomic move-commit RPC.
-- The live Supabase function is separately audited; this fixture tests the
-- concurrency contract without ever touching production.
create or replace function public.veyra_commit_move(
  p_game_id uuid,p_player_id uuid,p_expected_fen text,p_new_fen text,
  p_san text,p_uci text,p_pgn text,p_clock_ms bigint,
  p_result text default null,p_termination text default null
)
returns jsonb language plpgsql set search_path to ''
as $function$
declare v_game public.games%rowtype; v_ply integer;
begin
  if p_result is not null and p_result not in ('1-0','0-1','1/2-1/2') then raise exception 'Invalid game result'; end if;
  if p_clock_ms is null or p_clock_ms < 0 then raise exception 'Invalid clock value'; end if;
  update public.games g set
    current_fen=p_new_fen,pgn=p_pgn,last_move_at=pg_catalog.now(),
    white_clock_ms=case when g.white_player_id=p_player_id then p_clock_ms else g.white_clock_ms end,
    black_clock_ms=case when g.black_player_id=p_player_id then p_clock_ms else g.black_clock_ms end,
    status=case when p_result is null then 'in_progress' else 'completed' end,
    result=p_result,termination=p_termination,
    finished_at=case when p_result is null then null else pg_catalog.now() end
  where g.id=p_game_id and g.status='in_progress' and g.current_fen=p_expected_fen
    and ((pg_catalog.split_part(g.current_fen,' ',2)='w' and g.white_player_id=p_player_id)
      or (pg_catalog.split_part(g.current_fen,' ',2)='b' and g.black_player_id=p_player_id))
  returning g.* into v_game;
  if not found then raise exception 'Game changed, finished, or move is out of turn'; end if;
  select coalesce(pg_catalog.max(m.ply),0)+1 into v_ply from public.game_moves m where m.game_id=p_game_id;
  insert into public.game_moves(game_id,ply,player_id,san,uci,fen_after,clock_ms)
  values(p_game_id,v_ply,p_player_id,p_san,p_uci,p_new_fen,p_clock_ms);
  return pg_catalog.jsonb_build_object('game_id',v_game.id,'ply',v_ply,'fen',v_game.current_fen,'pgn',v_game.pgn,
    'status',v_game.status,'result',v_game.result,'termination',v_game.termination,
    'white_clock_ms',v_game.white_clock_ms,'black_clock_ms',v_game.black_clock_ms);
end;
$function$;
revoke all on function public.veyra_commit_move(uuid,uuid,text,text,text,text,text,bigint,text,text) from public,anon,authenticated;
grant execute on function public.veyra_commit_move(uuid,uuid,text,text,text,text,text,bigint,text,text) to service_role;

grant all on public.game_moves to service_role;

create table public.move_commit_attempts (
  id bigserial primary key,
  accepted boolean not null,
  created_at timestamptz not null default now()
);

grant all on public.move_commit_attempts to service_role;
grant usage, select on sequence public.move_commit_attempts_id_seq to service_role;

create or replace function public.veyra_test_move_attempt(
  p_game_id uuid,p_player_id uuid,p_expected_fen text,p_new_fen text,
  p_san text,p_uci text,p_pgn text,p_clock_ms bigint
)
returns boolean language plpgsql set search_path to ''
as $function$
begin
  perform public.veyra_commit_move(p_game_id,p_player_id,p_expected_fen,p_new_fen,p_san,p_uci,p_pgn,p_clock_ms);
  insert into public.move_commit_attempts(accepted) values(true);
  return true;
exception when others then
  insert into public.move_commit_attempts(accepted) values(false);
  return false;
end;
$function$;
revoke all on function public.veyra_test_move_attempt(uuid,uuid,text,text,text,text,text,bigint) from public,anon,authenticated;
grant execute on function public.veyra_test_move_attempt(uuid,uuid,text,text,text,text,text,bigint) to service_role;

insert into public.games(
 id,white_player_id,black_player_id,status,time_control_seconds,increment_seconds,rated,
 current_fen,pgn,white_clock_ms,black_clock_ms,started_at,last_move_at
) values(
 '20000000-0000-4000-8000-000000000001',
 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
 'in_progress',180,2,false,
 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1','*',180000,180000,now(),now()
);
