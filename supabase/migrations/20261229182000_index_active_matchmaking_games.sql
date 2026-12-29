create index if not exists games_white_active_started_idx
  on public.games (white_player_id, started_at desc)
  where status = 'in_progress';

create index if not exists games_black_active_started_idx
  on public.games (black_player_id, started_at desc)
  where status = 'in_progress';
