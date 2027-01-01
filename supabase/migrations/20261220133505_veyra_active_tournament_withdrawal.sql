create or replace function public.veyra_withdraw_from_tournament(
  p_tournament_id uuid,
  p_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_tournament public.tournaments%rowtype;
  v_player public.tournament_players%rowtype;
  v_active_match boolean;
begin
  select * into v_tournament from public.tournaments where id = p_tournament_id for update;
  if not found then raise exception 'Turnuva bulunamadı.'; end if;
  if v_tournament.status <> 'active' then raise exception 'Bu işlem yalnızca başlamış turnuvalarda kullanılabilir.'; end if;
  if v_tournament.host_id = p_user_id then raise exception 'Turnuva organizatörü aktif turnuvadan bu yolla çekilemez.'; end if;
  select * into v_player from public.tournament_players
    where tournament_id = p_tournament_id and user_id = p_user_id for update;
  if not found then raise exception 'Bu turnuvaya kayıtlı değilsin.'; end if;
  if v_player.withdrawn_at is not null then
    return jsonb_build_object('withdrawn', true, 'already_withdrawn', true);
  end if;
  select exists (
    select 1 from public.tournament_matches m join public.games g on g.id = m.game_id
    where m.tournament_id = p_tournament_id and m.round_number = v_tournament.current_round
      and g.status = 'in_progress' and (m.white_player_id = p_user_id or m.black_player_id = p_user_id)
  ) into v_active_match;
  update public.tournament_players set withdrawn_at = now()
    where tournament_id = p_tournament_id and user_id = p_user_id;
  return jsonb_build_object('withdrawn', true,
    'current_round_match_preserved', v_active_match,
    'effective_from_round', v_tournament.current_round + 1);
end;
$function$;
revoke all on function public.veyra_withdraw_from_tournament(uuid, uuid) from public, anon, authenticated;
grant execute on function public.veyra_withdraw_from_tournament(uuid, uuid) to service_role;
