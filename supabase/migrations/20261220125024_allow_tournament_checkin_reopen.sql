create or replace function public.veyra_open_tournament_checkin(p_tournament_id uuid,p_host_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_tournament public.tournaments%rowtype; v_round integer; v_deadline timestamptz;
begin
 select * into v_tournament from public.tournaments where id=p_tournament_id for update;
 if not found then raise exception 'Turnuva bulunamadı.'; end if;
 if v_tournament.host_id is distinct from p_host_id then raise exception 'Yalnızca turnuva sahibi check-in açabilir.'; end if;
 if v_tournament.status not in ('registration','active') then raise exception 'Bu turnuvada check-in açılamaz.'; end if;
 v_round:=v_tournament.current_round+1;
 if v_round>v_tournament.rounds_total then raise exception 'Turnuvadaki tüm turlar tamamlandı.'; end if;
 if v_tournament.check_in_round=v_round and v_tournament.check_in_opened_at is not null then
   if v_tournament.check_in_closes_at is not null and now()<v_tournament.check_in_closes_at then
     raise exception 'Bu tur için check-in zaten açık.';
   end if;
   update public.tournament_players set checked_in_round=0,checked_in_at=null
   where tournament_id=p_tournament_id and withdrawn_at is null;
 end if;
 if v_tournament.current_round>0 and exists(select 1 from public.tournament_matches m left join public.games g on g.id=m.game_id where m.tournament_id=p_tournament_id and m.round_number=v_tournament.current_round and m.result is distinct from 'bye' and (m.game_id is null or g.status<>'completed' or g.result is null)) then
   raise exception 'Önceki turun tüm maçları tamamlanmalı.';
 end if;
 v_deadline:=now()+interval '90 seconds';
 update public.tournaments set check_in_round=v_round,check_in_opened_at=now(),check_in_closes_at=v_deadline where id=p_tournament_id;
 return jsonb_build_object('opened',true,'round',v_round,'closes_at',v_deadline);
end; $$;
revoke all on function public.veyra_open_tournament_checkin(uuid,uuid) from public,anon,authenticated;
grant execute on function public.veyra_open_tournament_checkin(uuid,uuid) to service_role;