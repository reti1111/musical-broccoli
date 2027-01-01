alter table public.tournament_players
  add column if not exists sonneborn_berger numeric not null default 0,
  add column if not exists progressive_score numeric not null default 0,
  add column if not exists color_balance integer not null default 0;
alter table public.tournament_results
  add column if not exists sonneborn_berger numeric not null default 0,
  add column if not exists progressive_score numeric not null default 0,
  add column if not exists color_balance integer not null default 0;

do $$
declare v_definition text;
begin
  v_definition:=pg_get_functiondef('public.veyra_start_tournament_round(uuid,uuid)'::regprocedure);
  v_definition:=replace(v_definition,
    '  select array_agg(user_id order by score desc, buchholz desc, rating_snapshot desc, joined_at asc)',
    $insert$
  update public.tournament_players tp
  set sonneborn_berger=coalesce((
    select sum(op.score * case
      when g.result='1/2-1/2' then 0.5
      when g.result='1-0' and m.white_player_id=tp.user_id then 1
      when g.result='0-1' and m.black_player_id=tp.user_id then 1
      else 0 end)
    from public.tournament_matches m
    join public.games g on g.id=m.game_id and g.status='completed'
    join public.tournament_players op on op.tournament_id=m.tournament_id
      and op.user_id=case when m.white_player_id=tp.user_id then m.black_player_id else m.white_player_id end
    where m.tournament_id=p_tournament_id
      and m.result is distinct from 'bye'
      and (m.white_player_id=tp.user_id or m.black_player_id=tp.user_id)
  ),0),
  color_balance=coalesce((
    select count(*) filter(where m.white_player_id=tp.user_id)::integer
      - count(*) filter(where m.black_player_id=tp.user_id)::integer
    from public.tournament_matches m
    where m.tournament_id=p_tournament_id and m.result is distinct from 'bye'
      and (m.white_player_id=tp.user_id or m.black_player_id=tp.user_id)
  ),0)
  where tp.tournament_id=p_tournament_id;

  with round_points as (
    select player_id,round_number,sum(points)::numeric as points
    from (
      select m.white_player_id as player_id,m.round_number,
        case when m.result='bye' then 1 when g.result='1-0' then 1 when g.result='1/2-1/2' then 0.5 else 0 end as points
      from public.tournament_matches m left join public.games g on g.id=m.game_id
      where m.tournament_id=p_tournament_id and m.white_player_id is not null
      union all
      select m.black_player_id as player_id,m.round_number,
        case when g.result='0-1' then 1 when g.result='1/2-1/2' then 0.5 else 0 end as points
      from public.tournament_matches m left join public.games g on g.id=m.game_id
      where m.tournament_id=p_tournament_id and m.black_player_id is not null
    ) raw_points
    group by player_id,round_number
  ), cumulative as (
    select player_id,sum(points) over(partition by player_id order by round_number) as running_score
    from round_points
  ), progressive as (
    select player_id,sum(running_score) as progressive_score from cumulative group by player_id
  )
  update public.tournament_players tp
  set progressive_score=coalesce(p.progressive_score,0)
  from (select user_id,coalesce(progressive.progressive_score,0) as progressive_score
        from public.tournament_players left join progressive on progressive.player_id=user_id
        where tournament_id=p_tournament_id) p
  where tp.tournament_id=p_tournament_id and tp.user_id=p.user_id;

  select array_agg(user_id order by score desc, buchholz desc, sonneborn_berger desc, progressive_score desc, rating_snapshot desc, joined_at asc)
$insert$);
  v_definition:=replace(v_definition,
    'order by (tp.byes > 0) asc, tp.score asc, tp.buchholz asc, tp.rating_snapshot asc, tp.joined_at desc',
    'order by (tp.byes > 0) asc, tp.score asc, tp.buchholz asc, tp.sonneborn_berger asc, tp.progressive_score asc, tp.rating_snapshot asc, tp.joined_at desc');
  if position('sonneborn_berger desc' in v_definition)=0
     or position('tp.sonneborn_berger asc' in v_definition)=0
     or position('color_balance=' in v_definition)=0 then
    raise exception 'Turnuva eşitlik bozma güncellemesi güvenli biçimde uygulanamadı.';
  end if;
  execute v_definition;
end;
$$;
