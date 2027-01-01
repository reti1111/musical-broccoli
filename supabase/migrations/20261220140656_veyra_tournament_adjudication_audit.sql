create table if not exists public.tournament_match_adjudications (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  match_id uuid not null unique references public.tournament_matches(id) on delete cascade,
  host_id uuid references auth.users(id) on delete set null,
  result text not null check (result in ('1-0','0-1','1/2-1/2')),
  reason_code text not null check (reason_code in ('opponent_no_show','connection_lost','technical_issue','other')),
  created_at timestamptz not null default now()
);
create index if not exists tournament_match_adjudications_tournament_idx
  on public.tournament_match_adjudications(tournament_id, created_at desc);
alter table public.tournament_match_adjudications enable row level security;
revoke all on public.tournament_match_adjudications from public, anon, authenticated;
grant all on public.tournament_match_adjudications to service_role;

drop function if exists public.veyra_adjudicate_tournament_match(uuid,uuid,text);
create or replace function public.veyra_adjudicate_tournament_match(
  p_match_id uuid,
  p_host_id uuid,
  p_result text,
  p_reason_code text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_match public.tournament_matches%rowtype;
  v_tournament public.tournaments%rowtype;
  v_adjudication_id uuid;
begin
  if p_result not in ('1-0','0-1','1/2-1/2') then
    raise exception 'Geçersiz turnuva sonucu.';
  end if;
  if p_reason_code not in ('opponent_no_show','connection_lost','technical_issue','other') then
    raise exception 'Geçersiz organizatör karar nedeni.';
  end if;
  select * into v_match from public.tournament_matches
    where id = p_match_id for update;
  if not found or v_match.game_id is null then
    raise exception 'Turnuva maçı bulunamadı.';
  end if;
  select * into v_tournament from public.tournaments
    where id = v_match.tournament_id for update;
  if not found or v_tournament.host_id is distinct from p_host_id then
    raise exception 'Yalnızca turnuva sahibi sonuç kararı verebilir.';
  end if;
  if v_tournament.status <> 'active' or v_match.round_number <> v_tournament.current_round then
    raise exception 'Yalnızca aktif turun devam eden maçları sonuçlandırılabilir.';
  end if;
  if v_match.result = 'bye' then
    raise exception 'BYE maçı sonuçlandırılamaz.';
  end if;
  update public.games
    set status = 'completed', result = p_result,
        termination = 'tournament_adjudication', finished_at = now()
    where id = v_match.game_id and status = 'in_progress';
  if not found then
    raise exception 'Yalnızca devam eden maçlar için organizatör kararı verilebilir.';
  end if;
  update public.tournament_matches set result = p_result where id = p_match_id;
  insert into public.tournament_match_adjudications
    (tournament_id,match_id,host_id,result,reason_code)
    values (v_match.tournament_id,p_match_id,p_host_id,p_result,p_reason_code)
    returning id into v_adjudication_id;
  return jsonb_build_object(
    'adjudicated', true, 'match_id', p_match_id, 'result', p_result,
    'reason_code', p_reason_code, 'adjudication_id', v_adjudication_id
  );
end;
$function$;
revoke all on function public.veyra_adjudicate_tournament_match(uuid,uuid,text,text) from public, anon, authenticated;
grant execute on function public.veyra_adjudicate_tournament_match(uuid,uuid,text,text) to service_role;