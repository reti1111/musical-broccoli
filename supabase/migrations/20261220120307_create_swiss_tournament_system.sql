create table if not exists public.tournaments (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 4 and 48),
  description text not null default '' check (char_length(description) <= 240),
  host_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'registration' check (status in ('registration','active','completed','cancelled')),
  format text not null default 'swiss' check (format = 'swiss'),
  time_control_seconds integer not null default 300 check (time_control_seconds between 30 and 86400),
  increment_seconds integer not null default 0 check (increment_seconds between 0 and 120),
  max_players integer not null default 32 check (max_players between 4 and 128),
  rounds_total integer not null default 5 check (rounds_total between 2 and 9),
  current_round integer not null default 0 check (current_round between 0 and 9),
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz
);
create table if not exists public.tournament_players (
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  score numeric(4,1) not null default 0 check (score >= 0),
  buchholz numeric(6,1) not null default 0 check (buchholz >= 0),
  rating_snapshot integer not null default 1200 check (rating_snapshot between 100 and 4000),
  wins integer not null default 0, draws integer not null default 0, losses integer not null default 0, byes integer not null default 0,
  joined_at timestamptz not null default now(),
  primary key (tournament_id,user_id)
);
create table if not exists public.tournament_matches (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  round_number integer not null check (round_number between 1 and 9),
  white_player_id uuid references auth.users(id) on delete set null,
  black_player_id uuid references auth.users(id) on delete set null,
  game_id uuid unique references public.games(id) on delete set null,
  result text check (result in ('1-0','0-1','1/2-1/2','bye')),
  created_at timestamptz not null default now(),
  unique (tournament_id,round_number,white_player_id,black_player_id)
);
create index if not exists tournaments_status_created_idx on public.tournaments(status,created_at desc);
create index if not exists tournament_players_standings_idx on public.tournament_players(tournament_id,score desc,buchholz desc,rating_snapshot desc);
create index if not exists tournament_matches_round_idx on public.tournament_matches(tournament_id,round_number);
alter table public.tournaments enable row level security;
alter table public.tournament_players enable row level security;
alter table public.tournament_matches enable row level security;
revoke all on public.tournaments from anon, authenticated;
revoke all on public.tournament_players from anon, authenticated;
revoke all on public.tournament_matches from anon, authenticated;
grant all on public.tournaments to service_role;
grant all on public.tournament_players to service_role;
grant all on public.tournament_matches to service_role;
