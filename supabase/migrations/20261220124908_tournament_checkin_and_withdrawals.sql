alter table public.tournaments
  add column if not exists check_in_round integer not null default 0,
  add column if not exists check_in_opened_at timestamptz,
  add column if not exists check_in_closes_at timestamptz;

alter table public.tournament_players
  add column if not exists checked_in_round integer not null default 0,
  add column if not exists checked_in_at timestamptz,
  add column if not exists withdrawn_at timestamptz;

create index if not exists tournament_players_active_standings_idx
  on public.tournament_players(tournament_id, score desc, buchholz desc)
  where withdrawn_at is null;

create or replace function public.veyra_open_tournament_checkin(p_tournament_id uuid,p_host_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_tournament public.tournaments%rowtype;
  v_round integer;
  v_deadline timestamptz;
begin
  select * into v_tournament from public.tournaments
  where id=p_tournament_id for update;
  if not found then raise exception 'Turnuva bulunamadı.'; end if;
  if v_tournament.host_id is distinct from p_host_id then
    raise exception 'Yalnızca turnuva sahibi check-in açabilir.';
  end if;
  if v_tournament.status not in ('registration','active') then
    raise exception 'Bu turnuvada check-in açılamaz.';
  end if;
  v_round := v_tournament.current_round + 1;
  if v_round > v_tournament.rounds_total then
    raise exception 'Turnuvadaki tüm turlar tamamlandı.';
  end if;
  if v_tournament.check_in_round = v_round and v_tournament.check_in_opened_at is not null then
    raise exception 'Bu tur için check-in zaten açıldı.';
  end if;
  if v_tournament.current_round > 0 and exists (
    select 1 from public.tournament_matches m
    left join public.games g on g.id=m.game_id
    where m.tournament_id=p_tournament_id and m.round_number=v_tournament.current_round
      and m.result is distinct from 'bye'
      and (m.game_id is null or g.status <> 'completed' or g.result is null)
  ) then
    raise exception 'Önceki turun tüm maçları tamamlanmalı.';
  end if;
  v_deadline := now() + interval '90 seconds';
  update public.tournaments
  set check_in_round=v_round,check_in_opened_at=now(),check_in_closes_at=v_deadline
  where id=p_tournament_id;
  return jsonb_build_object('opened',true,'round',v_round,'closes_at',v_deadline);
end;
$$;

create or replace function public.veyra_checkin_tournament(p_tournament_id uuid,p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_tournament public.tournaments%rowtype;
begin
  select * into v_tournament from public.tournaments
  where id=p_tournament_id for update;
  if not found then raise exception 'Turnuva bulunamadı.'; end if;
  if v_tournament.check_in_opened_at is null
     or v_tournament.check_in_round <> v_tournament.current_round + 1
     or now() > v_tournament.check_in_closes_at then
    raise exception 'Check-in süresi açık değil.';
  end if;
  update public.tournament_players
  set checked_in_round=v_tournament.check_in_round,checked_in_at=now()
  where tournament_id=p_tournament_id and user_id=p_user_id and withdrawn_at is null;
  if not found then raise exception 'Aktif turnuva kaydın bulunamadı.'; end if;
  return jsonb_build_object('checked_in',true,'round',v_tournament.check_in_round);
end;
$$;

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
  set withdrawn_at=now()
  where tournament_id=p_tournament_id and withdrawn_at is null
    and (checked_in_round <> v_tournament.check_in_round or checked_in_at is null);
  get diagnostics v_withdrawn = row_count;
  return jsonb_build_object('finalized',true,'checked_in',v_checked,'withdrawn',v_withdrawn);
end;
$$;

-- Keep the existing transactional Swiss pairing routine, but remove players who
-- missed check-in from its pool and BYE selection without deleting their history.
do $$
declare
  v_definition text;
begin
  v_definition := pg_get_functiondef('public.veyra_start_tournament_round(uuid,uuid)'::regprocedure);
  v_definition := replace(
    v_definition,
    E'from public.tournament_players\n  where tournament_id = p_tournament_id;',
    E'from public.tournament_players\n  where tournament_id = p_tournament_id\n    and withdrawn_at is null;'
  );
  v_definition := replace(
    v_definition,
    E'where tp.tournament_id = p_tournament_id\n    order by (tp.byes > 0) asc',
    E'where tp.tournament_id = p_tournament_id\n      and tp.withdrawn_at is null\n    order by (tp.byes > 0) asc'
  );
  if position('and withdrawn_at is null' in v_definition) = 0
     or position('and tp.withdrawn_at is null' in v_definition) = 0 then
    raise exception 'Swiss eşleştirme fonksiyonu güvenli biçimde güncellenemedi.';
  end if;
  execute v_definition;
end;
$$;

revoke all on function public.veyra_open_tournament_checkin(uuid,uuid) from public,anon,authenticated;
revoke all on function public.veyra_checkin_tournament(uuid,uuid) from public,anon,authenticated;
revoke all on function public.veyra_finalize_tournament_checkin(uuid,uuid) from public,anon,authenticated;
grant execute on function public.veyra_open_tournament_checkin(uuid,uuid) to service_role;
grant execute on function public.veyra_checkin_tournament(uuid,uuid) to service_role;
grant execute on function public.veyra_finalize_tournament_checkin(uuid,uuid) to service_role;
