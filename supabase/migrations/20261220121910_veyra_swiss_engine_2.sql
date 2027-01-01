create or replace function public.veyra_start_tournament_round(p_tournament_id uuid,p_host_id uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
  v_tournament public.tournaments%rowtype;
  v_next_round integer;
  v_pool uuid[];
  v_first uuid;
  v_second uuid;
  v_candidate uuid;
  v_best uuid;
  v_bye uuid;
  v_i integer;
  v_best_i integer;
  v_cost numeric;
  v_best_cost numeric;
  v_repeat integer;
  v_first_white integer;
  v_first_black integer;
  v_second_white integer;
  v_second_black integer;
  v_forward numeric;
  v_reverse numeric;
  v_white uuid;
  v_black uuid;
  v_game_id uuid;
  v_pair_count integer := 0;
  v_player record;
  v_stats record;
begin
  select * into v_tournament from public.tournaments where id=p_tournament_id for update;
  if not found then raise exception 'Turnuva bulunamadı.'; end if;
  if v_tournament.host_id <> p_host_id then raise exception 'Yalnızca turnuva sahibi tur başlatabilir.'; end if;
  if v_tournament.status not in ('registration','active') then raise exception 'Turnuva başlatılamaz.'; end if;
  v_next_round := v_tournament.current_round + 1;
  if v_next_round > v_tournament.rounds_total then raise exception 'Turnuvadaki tüm turlar tamamlandı.'; end if;

  if v_tournament.current_round > 0 and exists (
    select 1 from public.tournament_matches m left join public.games g on g.id=m.game_id
    where m.tournament_id=p_tournament_id and m.round_number=v_tournament.current_round
      and m.result is distinct from 'bye'
      and (m.game_id is null or g.status <> 'completed' or g.result is null)
  ) then
    raise exception 'Önceki turun tüm maçları tamamlanmalı. Devam eden veya sonuçsuz maçlar için organizatör sonuç kararı vermeli.';
  end if;
  if exists (
    select 1 from public.games g join public.tournament_players tp
      on tp.tournament_id=p_tournament_id and (tp.user_id=g.white_player_id or tp.user_id=g.black_player_id)
    where g.status='in_progress'
  ) then raise exception 'Katılımcıların devam eden başka maçları var; önce bu maçları bitirmeleri gerekiyor.'; end if;

  if v_tournament.current_round > 0 then
    for v_player in select user_id from public.tournament_players where tournament_id=p_tournament_id loop
      select
        coalesce(sum(case when m.result='bye' then 1
          when g.result='1-0' and m.white_player_id=v_player.user_id then 1
          when g.result='0-1' and m.black_player_id=v_player.user_id then 1
          when g.result='1/2-1/2' then 0.5 else 0 end),0) as score,
        count(*) filter (where m.result='bye'
          or (g.result='1-0' and m.white_player_id=v_player.user_id)
          or (g.result='0-1' and m.black_player_id=v_player.user_id))::integer as wins,
        count(*) filter (where g.result='1/2-1/2')::integer as draws,
        count(*) filter (where (g.result='0-1' and m.white_player_id=v_player.user_id)
          or (g.result='1-0' and m.black_player_id=v_player.user_id))::integer as losses,
        count(*) filter (where m.result='bye')::integer as byes
      into v_stats
      from public.tournament_matches m left join public.games g on g.id=m.game_id
      where m.tournament_id=p_tournament_id
        and (m.white_player_id=v_player.user_id or m.black_player_id=v_player.user_id);
      update public.tournament_players set score=v_stats.score,wins=v_stats.wins,
        draws=v_stats.draws,losses=v_stats.losses,byes=v_stats.byes
      where tournament_id=p_tournament_id and user_id=v_player.user_id;
    end loop;
    update public.tournament_players tp set buchholz=coalesce((
      select sum(op.score) from public.tournament_matches m
      join public.tournament_players op on op.tournament_id=m.tournament_id
        and op.user_id=case when m.white_player_id=tp.user_id then m.black_player_id else m.white_player_id end
      where m.tournament_id=p_tournament_id and m.result is distinct from 'bye'
        and (m.white_player_id=tp.user_id or m.black_player_id=tp.user_id)
    ),0) where tp.tournament_id=p_tournament_id;
  end if;

  select array_agg(user_id order by score desc,buchholz desc,rating_snapshot desc,joined_at asc)
  into v_pool from public.tournament_players where tournament_id=p_tournament_id;
  if coalesce(array_length(v_pool,1),0)<4 then raise exception 'Turnuvayı başlatmak için en az 4 oyuncu gerekli.'; end if;

  if array_length(v_pool,1)%2=1 then
    select user_id into v_bye from public.tournament_players
    where tournament_id=p_tournament_id
    order by (byes>0) asc,score asc,buchholz asc,rating_snapshot asc,joined_at desc limit 1;
    v_pool := array_remove(v_pool,v_bye);
  end if;

  while coalesce(array_length(v_pool,1),0)>=2 loop
    v_first:=v_pool[1]; v_best:=null; v_best_i:=null; v_best_cost:=null;
    select count(*) filter(where white_player_id=v_first)::integer,
           count(*) filter(where black_player_id=v_first)::integer
      into v_first_white,v_first_black from public.tournament_matches
      where tournament_id=p_tournament_id and result is distinct from 'bye'
        and (white_player_id=v_first or black_player_id=v_first);
    for v_i in 2..array_length(v_pool,1) loop
      v_candidate:=v_pool[v_i];
      select count(*) into v_repeat from public.tournament_matches m
        where m.tournament_id=p_tournament_id and m.white_player_id is not null and m.black_player_id is not null
          and ((m.white_player_id=v_first and m.black_player_id=v_candidate)
            or (m.white_player_id=v_candidate and m.black_player_id=v_first));
      select count(*) filter(where white_player_id=v_candidate)::integer,
             count(*) filter(where black_player_id=v_candidate)::integer
        into v_second_white,v_second_black from public.tournament_matches
        where tournament_id=p_tournament_id and result is distinct from 'bye'
          and (white_player_id=v_candidate or black_player_id=v_candidate);
      v_forward:=abs((v_first_white+1)-v_first_black)+abs(v_second_white-(v_second_black+1));
      v_reverse:=abs(v_first_white-(v_first_black+1))+abs((v_second_white+1)-v_second_black);
      select abs(a.score-b.score)*1000+case when v_repeat>0 then 1000000 else 0 end
        +least(v_forward,v_reverse)*10 into v_cost
      from public.tournament_players a join public.tournament_players b
        on b.tournament_id=a.tournament_id and b.user_id=v_candidate
      where a.tournament_id=p_tournament_id and a.user_id=v_first;
      if v_best_cost is null or v_cost<v_best_cost then
        v_best_cost:=v_cost;v_best:=v_candidate;v_best_i:=v_i;
      end if;
    end loop;
    v_second:=v_best;
    select count(*) filter(where white_player_id=v_first)::integer,
           count(*) filter(where black_player_id=v_first)::integer
      into v_first_white,v_first_black from public.tournament_matches
      where tournament_id=p_tournament_id and result is distinct from 'bye'
        and (white_player_id=v_first or black_player_id=v_first);
    select count(*) filter(where white_player_id=v_second)::integer,
           count(*) filter(where black_player_id=v_second)::integer
      into v_second_white,v_second_black from public.tournament_matches
      where tournament_id=p_tournament_id and result is distinct from 'bye'
        and (white_player_id=v_second or black_player_id=v_second);
    v_forward:=abs((v_first_white+1)-v_first_black)+abs(v_second_white-(v_second_black+1));
    v_reverse:=abs(v_first_white-(v_first_black+1))+abs((v_second_white+1)-v_second_black);
    if v_forward<=v_reverse then v_white:=v_first;v_black:=v_second;
    else v_white:=v_second;v_black:=v_first; end if;

    insert into public.games(white_player_id,black_player_id,status,time_control_seconds,
      increment_seconds,rated,white_clock_ms,black_clock_ms)
    values(v_white,v_black,'in_progress',v_tournament.time_control_seconds,
      v_tournament.increment_seconds,false,v_tournament.time_control_seconds*1000,
      v_tournament.time_control_seconds*1000) returning id into v_game_id;
    insert into public.tournament_matches(tournament_id,round_number,white_player_id,black_player_id,game_id)
    values(p_tournament_id,v_next_round,v_white,v_black,v_game_id);
    v_pair_count:=v_pair_count+1;
    v_pool:=array_remove(v_pool,v_first);v_pool:=array_remove(v_pool,v_second);
  end loop;

  if v_bye is not null then
    insert into public.tournament_matches(tournament_id,round_number,white_player_id,result)
    values(p_tournament_id,v_next_round,v_bye,'bye');
    update public.tournament_players set byes=byes+1
      where tournament_id=p_tournament_id and user_id=v_bye;
  end if;
  update public.tournaments set status='active',current_round=v_next_round,
    started_at=coalesce(started_at,now()) where id=p_tournament_id;
  return jsonb_build_object('started',true,'round',v_next_round,'pairings',v_pair_count,'bye',v_bye);
end;
$$;

create or replace function public.veyra_adjudicate_tournament_match(
  p_match_id uuid,p_host_id uuid,p_result text
) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare v_match public.tournament_matches%rowtype; v_host uuid;
begin
  if p_result not in ('1-0','0-1','1/2-1/2') then raise exception 'Geçersiz turnuva sonucu.'; end if;
  select * into v_match from public.tournament_matches where id=p_match_id for update;
  if not found or v_match.game_id is null then raise exception 'Turnuva maçı bulunamadı.'; end if;
  select host_id into v_host from public.tournaments where id=v_match.tournament_id for update;
  if v_host is distinct from p_host_id then raise exception 'Yalnızca turnuva sahibi sonuç kararı verebilir.'; end if;
  if v_match.result='bye' then raise exception 'BYE maçı sonuçlandırılamaz.'; end if;
  update public.games set status='completed',result=p_result,
    termination='tournament_adjudication',finished_at=now()
  where id=v_match.game_id and status='in_progress';
  if not found then raise exception 'Yalnızca devam eden maçlar için organizatör kararı verilebilir.'; end if;
  update public.tournament_matches set result=p_result where id=p_match_id;
  return jsonb_build_object('adjudicated',true,'match_id',p_match_id,'result',p_result);
end;
$$;

revoke all on function public.veyra_start_tournament_round(uuid,uuid) from public,anon,authenticated;
grant execute on function public.veyra_start_tournament_round(uuid,uuid) to service_role;
revoke all on function public.veyra_adjudicate_tournament_match(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.veyra_adjudicate_tournament_match(uuid,uuid,text) to service_role;
