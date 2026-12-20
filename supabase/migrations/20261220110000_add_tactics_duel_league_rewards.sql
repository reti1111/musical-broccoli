-- Veyra friend tactical duel points, streaks and achievement rewards.
create table if not exists public.tactics_duel_stats (
  user_id uuid primary key references auth.users(id) on delete cascade,
  total_wins integer not null default 0 check (total_wins >= 0),
  current_streak integer not null default 0 check (current_streak >= 0),
  best_streak integer not null default 0 check (best_streak >= 0),
  total_points integer not null default 0 check (total_points >= 0),
  updated_at timestamptz not null default now()
);
create table if not exists public.tactics_duel_weekly_scores (
  user_id uuid not null references auth.users(id) on delete cascade,
  week_start date not null,
  points integer not null default 0 check (points >= 0),
  wins integer not null default 0 check (wins >= 0),
  current_streak integer not null default 0 check (current_streak >= 0),
  best_streak integer not null default 0 check (best_streak >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, week_start)
);
create index if not exists tactics_duel_weekly_rank_idx on public.tactics_duel_weekly_scores (week_start, points desc, wins desc, updated_at asc);
create table if not exists public.tactics_duel_awards (
  user_id uuid not null references auth.users(id) on delete cascade,
  award_key text not null,
  period_key text not null default 'all-time',
  earned_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb,
  primary key (user_id, award_key, period_key)
);
create index if not exists tactics_duel_awards_user_earned_idx on public.tactics_duel_awards (user_id, earned_at desc);
alter table public.tactics_duel_stats enable row level security;
alter table public.tactics_duel_weekly_scores enable row level security;
alter table public.tactics_duel_awards enable row level security;
revoke all on public.tactics_duel_stats, public.tactics_duel_weekly_scores, public.tactics_duel_awards from anon, authenticated;
grant select on public.tactics_duel_stats, public.tactics_duel_weekly_scores, public.tactics_duel_awards to authenticated;
drop policy if exists "Players can view their own tactical duel stats" on public.tactics_duel_stats;
create policy "Players can view their own tactical duel stats" on public.tactics_duel_stats for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Players can view their own weekly tactical score" on public.tactics_duel_weekly_scores;
create policy "Players can view their own weekly tactical score" on public.tactics_duel_weekly_scores for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Players can view their own tactical awards" on public.tactics_duel_awards;
create policy "Players can view their own tactical awards" on public.tactics_duel_awards for select to authenticated using ((select auth.uid()) = user_id);

create or replace function public.claim_tactics_duel_win(p_duel_id uuid, p_user_id uuid, p_week_start date)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_duel public.tactics_duels%rowtype;
  v_loser uuid;
  v_total_wins integer;
  v_current_streak integer;
  v_best_streak integer;
  v_total_points integer;
  v_week_points integer;
  v_week_wins integer;
begin
  if p_week_start is distinct from (date_trunc('week', now() at time zone 'utc'))::date then raise exception 'Week period is stale'; end if;
  select * into v_duel from public.tactics_duels where id = p_duel_id for update;
  if not found then return jsonb_build_object('claimed', false, 'reason', 'not_found'); end if;
  if p_user_id not in (v_duel.challenger_id, v_duel.opponent_id) then return jsonb_build_object('claimed', false, 'reason', 'not_participant'); end if;
  if v_duel.status <> 'active' or v_duel.expires_at <= now() then return jsonb_build_object('claimed', false, 'reason', 'inactive'); end if;
  if v_duel.winner_id is not null then return jsonb_build_object('claimed', false, 'reason', 'already_claimed', 'winner_id', v_duel.winner_id); end if;
  v_loser := case when p_user_id = v_duel.challenger_id then v_duel.opponent_id else v_duel.challenger_id end;
  update public.tactics_duels set status = 'completed', winner_id = p_user_id, finished_at = now() where id = p_duel_id;
  insert into public.tactics_duel_stats (user_id,total_wins,current_streak,best_streak,total_points,updated_at)
  values (p_user_id,1,1,1,3,now())
  on conflict (user_id) do update set
    total_wins = public.tactics_duel_stats.total_wins + 1,
    current_streak = public.tactics_duel_stats.current_streak + 1,
    best_streak = greatest(public.tactics_duel_stats.best_streak, public.tactics_duel_stats.current_streak + 1),
    total_points = public.tactics_duel_stats.total_points + 3, updated_at = now()
  returning total_wins,current_streak,best_streak,total_points into v_total_wins,v_current_streak,v_best_streak,v_total_points;
  insert into public.tactics_duel_weekly_scores (user_id,week_start,points,wins,current_streak,best_streak,updated_at)
  values (p_user_id,p_week_start,3,1,v_current_streak,v_current_streak,now())
  on conflict (user_id,week_start) do update set
    points = public.tactics_duel_weekly_scores.points + 3,
    wins = public.tactics_duel_weekly_scores.wins + 1,
    current_streak = v_current_streak,
    best_streak = greatest(public.tactics_duel_weekly_scores.best_streak,v_current_streak),
    updated_at = now()
  returning points,wins into v_week_points,v_week_wins;
  insert into public.tactics_duel_awards (user_id,award_key,period_key,metadata)
  select p_user_id,award_key,'all-time',jsonb_build_object('threshold',threshold)
  from (values ('first_win',1),('wins_10',10),('wins_25',25),('wins_50',50),('streak_3',3),('streak_5',5),('streak_10',10)) as awards(award_key,threshold)
  where (award_key like 'wins_%' and v_total_wins >= threshold)
     or (award_key = 'first_win' and v_total_wins >= threshold)
     or (award_key like 'streak_%' and v_current_streak >= threshold)
  on conflict do nothing;
  if v_week_points >= 30 then
    insert into public.tactics_duel_awards (user_id,award_key,period_key,metadata) values (p_user_id,'weekly_30',p_week_start::text,jsonb_build_object('points',v_week_points)) on conflict do nothing;
  end if;
  if v_week_points >= 60 then
    insert into public.tactics_duel_awards (user_id,award_key,period_key,metadata) values (p_user_id,'weekly_60',p_week_start::text,jsonb_build_object('points',v_week_points)) on conflict do nothing;
  end if;
  insert into public.tactics_duel_stats (user_id,updated_at) values (v_loser,now())
  on conflict (user_id) do update set current_streak = 0, updated_at = now();
  insert into public.tactics_duel_weekly_scores (user_id,week_start,updated_at) values (v_loser,p_week_start,now())
  on conflict (user_id,week_start) do update set current_streak = 0, updated_at = now();
  return jsonb_build_object('claimed',true,'winner_id',p_user_id,'loser_id',v_loser,'total_wins',v_total_wins,'current_streak',v_current_streak,'best_streak',v_best_streak,'total_points',v_total_points,'weekly_points',v_week_points,'weekly_wins',v_week_wins);
end;
$$;
revoke all on function public.claim_tactics_duel_win(uuid,uuid,date) from public,anon,authenticated;
grant execute on function public.claim_tactics_duel_win(uuid,uuid,date) to service_role;
