create table if not exists public.tournament_results (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  season_key text not null check (season_key ~ '^[0-9]{4}-Q[1-4]$'),
  placement integer not null check (placement > 0),
  score numeric(4,1) not null default 0,
  buchholz numeric(6,1) not null default 0,
  award_points integer not null default 0 check (award_points >= 0),
  trophy text not null default 'participant' check (trophy in ('champion','silver','bronze','participant')),
  completed_at timestamptz not null default now(),
  unique (tournament_id,user_id)
);
create index if not exists tournament_results_season_points_idx
  on public.tournament_results(season_key,award_points desc,placement asc);
create index if not exists tournament_results_user_history_idx
  on public.tournament_results(user_id,completed_at desc);
alter table public.tournament_results enable row level security;
revoke all on public.tournament_results from anon,authenticated;
grant all on public.tournament_results to service_role;
