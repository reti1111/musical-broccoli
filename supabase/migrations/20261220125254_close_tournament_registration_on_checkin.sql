create or replace function public.veyra_join_tournament(p_tournament_id uuid,p_user_id uuid,p_rating integer)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  t public.tournaments%rowtype;
  current_count integer;
begin
  select * into t from public.tournaments where id=p_tournament_id for update;
  if not found then return jsonb_build_object('ok',false,'reason','not_found'); end if;
  if t.status <> 'registration' or t.check_in_opened_at is not null then
    return jsonb_build_object('ok',false,'reason','closed');
  end if;
  if exists(select 1 from public.tournament_players where tournament_id=p_tournament_id and user_id=p_user_id) then
    return jsonb_build_object('ok',false,'reason','already_joined');
  end if;
  select count(*) into current_count from public.tournament_players
  where tournament_id=p_tournament_id and withdrawn_at is null;
  if current_count >= t.max_players then return jsonb_build_object('ok',false,'reason','full'); end if;
  insert into public.tournament_players(tournament_id,user_id,rating_snapshot)
  values(p_tournament_id,p_user_id,greatest(100,least(4000,p_rating)));
  return jsonb_build_object('ok',true,'joined',true);
end;
$$;
revoke all on function public.veyra_join_tournament(uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.veyra_join_tournament(uuid,uuid,integer) to service_role;