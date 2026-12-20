create table if not exists public.tactics_duels (
  id uuid primary key default gen_random_uuid(),
  challenger_id uuid not null references auth.users(id) on delete cascade,
  opponent_id uuid not null references auth.users(id) on delete cascade,
  puzzle_id text not null check (puzzle_id in ('rook-mate','queen-support-mate')),
  status text not null default 'pending' check (status in ('pending','active','completed','declined','expired')),
  winner_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  finished_at timestamptz,
  expires_at timestamptz not null default (now() + interval '24 hours'),
  constraint tactics_duels_distinct_players check (challenger_id <> opponent_id)
);
create index if not exists tactics_duels_challenger_created_idx on public.tactics_duels (challenger_id, created_at desc);
create index if not exists tactics_duels_opponent_created_idx on public.tactics_duels (opponent_id, created_at desc);
create index if not exists tactics_duels_status_expires_idx on public.tactics_duels (status, expires_at);
alter table public.tactics_duels enable row level security;
revoke all on public.tactics_duels from anon, authenticated;
grant select on public.tactics_duels to authenticated;
drop policy if exists "Participants can view their tactics duels" on public.tactics_duels;
create policy "Participants can view their tactics duels" on public.tactics_duels
for select to authenticated
using ((select auth.uid()) = challenger_id or (select auth.uid()) = opponent_id);
