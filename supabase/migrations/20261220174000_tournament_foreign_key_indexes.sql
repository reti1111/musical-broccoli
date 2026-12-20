create index if not exists tournaments_host_id_idx
  on public.tournaments(host_id);
create index if not exists tournament_players_user_id_idx
  on public.tournament_players(user_id);
create index if not exists tournament_matches_white_player_idx
  on public.tournament_matches(white_player_id);
create index if not exists tournament_matches_black_player_idx
  on public.tournament_matches(black_player_id);
