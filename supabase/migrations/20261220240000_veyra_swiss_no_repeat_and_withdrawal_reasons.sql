alter table public.tournament_players
  add column if not exists withdrawal_reason text
  check (withdrawal_reason is null or withdrawal_reason in ('voluntary','checkin_no_show'));

create or replace function public.veyra_finalize_tournament_checkin(p_tournament_id uuid,p_host_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_tournament public.tournaments%rowtype;
  v_checked integer;
  v_withdrawn integer;
begin
  select * into v_tournament from public.tournaments
  where id=p_tournament_id for update;
  if not found then raise exception 'Turnuva bulunamadı.'; end if;
  if v_tournament.host_id is distinct from p_host_id then
    raise exception 'Yalnızca turnuva sahibi turu başlatabilir.';
  end if;
  if v_tournament.check_in_round <> v_tournament.current_round + 1
     or v_tournament.check_in_opened_at is null then
    raise exception 'Önce bu tur için check-in açılmalı.';
  end if;
  if now() < v_tournament.check_in_closes_at then
    raise exception 'Check-in devam ediyor. Sürenin bitmesini bekle.';
  end if;
  select count(*) into v_checked from public.tournament_players
  where tournament_id=p_tournament_id and withdrawn_at is null
    and checked_in_round=v_tournament.check_in_round and checked_in_at is not null;
  if v_checked < 4 then
    raise exception 'Turu başlatmak için en az 4 oyuncunun check-in yapması gerekiyor.';
  end if;
  update public.tournament_players
  set withdrawn_at=now(),withdrawal_reason='checkin_no_show'
  where tournament_id=p_tournament_id and withdrawn_at is null
    and (checked_in_round <> v_tournament.check_in_round or checked_in_at is null);
  get diagnostics v_withdrawn = row_count;
  return jsonb_build_object('finalized',true,'checked_in',v_checked,'withdrawn',v_withdrawn);
end;
$$;

create or replace function public.veyra_withdraw_from_tournament(p_tournament_id uuid,p_user_id uuid)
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
  select * into v_tournament from public.tournaments where id=p_tournament_id for update;
  if not found then raise exception 'Turnuva bulunamadı.'; end if;
  if v_tournament.status <> 'active' then raise exception 'Bu işlem yalnızca başlamış turnuvalarda kullanılabilir.'; end if;
  if v_tournament.host_id = p_user_id then raise exception 'Turnuva organizatörü aktif turnuvadan bu yolla çekilemez.'; end if;
  select * into v_player from public.tournament_players
    where tournament_id=p_tournament_id and user_id=p_user_id for update;
  if not found then raise exception 'Bu turnuvaya kayıtlı değilsin.'; end if;
  if v_player.withdrawn_at is not null then
    return jsonb_build_object('withdrawn',true,'already_withdrawn',true,
      'withdrawal_reason',v_player.withdrawal_reason);
  end if;
  select exists (
    select 1 from public.tournament_matches m join public.games g on g.id=m.game_id
    where m.tournament_id=p_tournament_id and m.round_number=v_tournament.current_round
      and g.status='in_progress'
      and (m.white_player_id=p_user_id or m.black_player_id=p_user_id)
  ) into v_active_match;
  update public.tournament_players
  set withdrawn_at=now(),withdrawal_reason='voluntary'
  where tournament_id=p_tournament_id and user_id=p_user_id;
  return jsonb_build_object('withdrawn',true,
    'current_round_match_preserved',v_active_match,
    'effective_from_round',v_tournament.current_round+1,
    'withdrawal_reason','voluntary');
end;
$function$;

do $$
declare
  v_definition text;
  v_old text;
  v_new text;
begin
  v_definition:=pg_get_functiondef('public.veyra_start_tournament_round(uuid,uuid)'::regprocedure);
  v_old:=$old$
      if v_best_cost is null or v_cost < v_best_cost then
        v_best_cost := v_cost;
        v_best := v_candidate;
        v_best_i := v_i;
      end if;
    end loop;

    v_second := v_best;
$old$;
  v_new:=$new$
      if v_repeat = 0 and (v_best_cost is null or v_cost < v_best_cost) then
        v_best_cost := v_cost;
        v_best := v_candidate;
        v_best_i := v_i;
      end if;
    end loop;

    if v_best is null then
      raise exception 'Bu tur için tekrar rakip eşleştirmeden geçerli bir eşleşme bulunamadı. Turnuva katılımcılarını kontrol edin.';
    end if;

    v_second := v_best;
$new$;
  if position(v_old in v_definition)=0 then
    raise exception 'Swiss eşleştirme fonksiyonunun beklenen bölümü bulunamadı; migration güvenli biçimde durduruldu.';
  end if;
  v_definition:=replace(v_definition,v_old,v_new);
  if position('if v_repeat = 0 and' in v_definition)=0
     or position('if v_best is null then' in v_definition)=0 then
    raise exception 'Tekrar eşleşme koruması doğrulanamadı.';
  end if;
  execute v_definition;
end;
$$;
