-- Veyra platform integrity: cover remaining foreign keys and consolidate
-- equivalent SELECT policies without changing who can read a game.

create index if not exists anti_cheat_engine_reviews_analyzed_by_idx
  on public.anti_cheat_engine_reviews(analyzed_by);
create index if not exists anti_cheat_move_rate_limits_game_id_idx
  on public.anti_cheat_move_rate_limits(game_id);
create index if not exists anti_cheat_reports_reporter_id_idx
  on public.anti_cheat_reports(reporter_id);
create index if not exists anti_cheat_sanctions_reviewed_by_idx
  on public.anti_cheat_sanctions(reviewed_by);
create index if not exists daily_puzzle_completions_puzzle_date_idx
  on public.daily_puzzle_completions(puzzle_date);
create index if not exists daily_puzzle_completions_puzzle_id_idx
  on public.daily_puzzle_completions(puzzle_id);
create index if not exists daily_puzzles_puzzle_id_idx
  on public.daily_puzzles(puzzle_id);
create index if not exists games_draw_offer_by_idx
  on public.games(draw_offer_by);
create index if not exists private_game_rooms_game_id_idx
  on public.private_game_rooms(game_id);
create index if not exists private_game_rooms_guest_id_idx
  on public.private_game_rooms(guest_id);
create index if not exists tactics_duels_winner_id_idx
  on public.tactics_duels(winner_id);

-- The two previous permissive policies were combined with an equivalent OR.
-- Players retain access to their own games; accepted friends can still read
-- only in-progress games. This removes the duplicate-policy lint warning.
drop policy if exists "Accepted friends can spectate live games" on public.games;
drop policy if exists "Players can read their own games" on public.games;

create policy "Players and accepted friends can read games"
on public.games
for select
to authenticated
using (
  (select auth.uid()) = white_player_id
  or (select auth.uid()) = black_player_id
  or (
    status = 'in_progress'
    and exists (
      select 1
      from public.friendships f
      where f.status = 'accepted'
        and (
          (f.requester_id = (select auth.uid())
            and f.addressee_id = any(array[games.white_player_id, games.black_player_id]))
          or
          (f.addressee_id = (select auth.uid())
            and f.requester_id = any(array[games.white_player_id, games.black_player_id]))
        )
    )
  )
);
