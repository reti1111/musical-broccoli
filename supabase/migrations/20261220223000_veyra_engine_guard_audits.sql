create table if not exists public.anti_cheat_game_audits (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null unique references public.games(id) on delete cascade,
  audited_by uuid not null references auth.users(id) on delete cascade,
  audit_status text not null check (audit_status in ('verified_record','integrity_warning','unavailable')),
  engine_analysis_status text not null default 'not_run' check (engine_analysis_status in ('not_run','queued','completed','failed')),
  pgn_sha256 text,
  move_count integer not null default 0 check (move_count >= 0),
  pgn_result text,
  stored_result text,
  final_fen_matches boolean,
  issues jsonb not null default '[]'::jsonb,
  audited_at timestamptz not null default now()
);
create index if not exists anti_cheat_game_audits_audited_by_idx on public.anti_cheat_game_audits(audited_by,audited_at desc);
alter table public.anti_cheat_game_audits enable row level security;
revoke all on public.anti_cheat_game_audits from public,anon,authenticated;
grant all on public.anti_cheat_game_audits to service_role;

alter table public.anti_cheat_game_audits
  add column if not exists move_log_matches boolean,
  add column if not exists move_log_count integer not null default 0 check (move_log_count >= 0),
  add column if not exists fast_move_count integer not null default 0 check (fast_move_count >= 0),
  add column if not exists median_think_time_ms integer check (median_think_time_ms is null or median_think_time_ms >= 0);
