create table if not exists public.anti_cheat_engine_reviews (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  analyzed_player_id uuid not null references auth.users(id) on delete cascade,
  analyzed_by uuid not null references auth.users(id) on delete cascade,
  engine_version text not null default 'Stockfish 19 Lite',
  engine_depth integer not null check (engine_depth between 6 and 12),
  analysis_source text not null default 'client_stockfish_wasm' check (analysis_source = 'client_stockfish_wasm'),
  trust_level text not null default 'unverified_client' check (trust_level = 'unverified_client'),
  status text not null default 'triage_only' check (status in ('triage_only','reviewed','dismissed','confirmed')),
  analyzed_move_count integer not null default 0 check (analyzed_move_count >= 0),
  eligible_move_count integer not null default 0 check (eligible_move_count >= 0),
  top1_matches integer not null default 0 check (top1_matches >= 0),
  top3_matches integer not null default 0 check (top3_matches >= 0),
  forced_moves integer not null default 0 check (forced_moves >= 0),
  match_rate_percent numeric(5,2) not null default 0 check (match_rate_percent between 0 and 100),
  top3_match_rate_percent numeric(5,2) not null default 0 check (top3_match_rate_percent between 0 and 100),
  average_centipawn_loss numeric(8,2) not null default 0 check (average_centipawn_loss >= 0),
  median_centipawn_loss integer not null default 0 check (median_centipawn_loss >= 0),
  longest_top1_streak integer not null default 0 check (longest_top1_streak >= 0),
  evidence jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(game_id, analyzed_player_id)
);
create index if not exists anti_cheat_engine_reviews_player_idx
  on public.anti_cheat_engine_reviews(analyzed_player_id, created_at desc);
create index if not exists anti_cheat_engine_reviews_game_idx
  on public.anti_cheat_engine_reviews(game_id);
alter table public.anti_cheat_engine_reviews enable row level security;
revoke all on public.anti_cheat_engine_reviews from public, anon, authenticated;
grant all on public.anti_cheat_engine_reviews to service_role;
