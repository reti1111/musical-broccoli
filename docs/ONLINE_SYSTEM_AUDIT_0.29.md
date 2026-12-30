# Online Game System Audit — 2026-12-29

## Scope

This audit covers Veyra's Supabase-backed anonymous Guest matchmaking, authoritative move submission, clocks, game-state synchronization, and the repository's migration reproducibility.

## Changes completed in this pass

- Anonymous Supabase Auth sessions are explicitly verified by `veyra-game-api` using the presented Bearer token and `admin.auth.getUser(accessToken)`.
- Guest sessions are limited to the configured live-game action allowlist.
- **Guest matchmaking is now forced unrated on the server.** The API no longer trusts a client-supplied `rated: true` when `authenticatedUser.is_anonymous === true`.
- Regression coverage was added to `scripts/product-smoke.test.mjs`.
- The fix is deployed to the linked Supabase project as Edge Function `veyra-game-api` version **43**.
- GitHub Actions run [#1396](https://github.com/reti1111/musical-broccoli/actions/runs/52554790648) completed successfully: `npm test` and `npm run build` passed.

## Live backend findings

- `games` and `game_moves` are members of the `supabase_realtime` publication. The client subscribes to game-row changes and also performs bounded resynchronization polling while a game is active.
- `matchmaking_queue` is not directly exposed to browser roles. Its table grants and matchmaking RPC execution are restricted to `service_role`.
- Browser roles have read access to games and move history through participant-scoped RLS policies; direct browser writes to those tables are not granted.
- Matchmaking uses a database advisory lock, matches compatible time controls/rated state, and removes queue entries older than 15 minutes.
- Move submission replays the stored UCI history, checks that it reconstructs the authoritative FEN, validates player/turn/legality, calculates the server-side clock, and commits the new game state plus move log through an atomic RPC.
- At audit time, the live database had **0 active games, 0 queue entries, and 0 move rows**. This is a point-in-time count, not a failure signal.

## Outstanding release blockers

### 1. Migration reproducibility

The linked Supabase project has 43 recorded migrations. The feature branch's `supabase/migrations` directory does not contain the 15 foundational online/social migration versions recorded by the live database (starting with the core schema, matchmaking, move commit, clock, timeout, and profile bootstrap migrations).

The live project has the schema and functions, but the repository alone cannot yet recreate that project from an empty Supabase database. Do not blindly reapply or mark these migrations as applied. Recover the exact DDL and policies, reconstruct the missing migration files in dependency order, then validate them against a clean database before release.

### 2. Two-player browser acceptance

A real two-independent-session match has not yet been verified. Required scenarios:

- Two separate browser profiles create independent anonymous Guest sessions.
- Both join the same time control and are paired exactly once.
- Each player sees the opponent's move and the same authoritative FEN.
- Clocks, increment, promotion, checkmate/draw, resignation, and timeout agree between clients.
- Refresh, temporary network loss, tab backgrounding, and reconnect restore the current game without duplicate moves.
- A Guest request attempting rated matchmaking remains unrated.

The repository currently has no verified Vercel preview URL for this branch, so browser-level acceptance remains blocked until a preview is available or the project is run locally in two independent browser profiles.

## Advisor notes

- Supabase security advisors report RLS-enabled tables with no policies and anonymous-session access warnings. These findings require table-by-table review; several tables are intentionally server-only and have no browser grants. Do not add permissive policies just to silence the advisor.
- Performance advisors currently flag missing foreign-key indexes in club/tournament-adjudication tables and an RLS init-plan issue in a club policy. These are not part of the core matchmaking path.
- Unused-index notices are not grounds for deletion while the associated tables have little or no production traffic.

## Release status

PR #17 remains **open, draft, and unmerged**. CI passing does not replace migration reconstruction or two-browser acceptance.


## Matchmaking hardening — 2026-12-29

- Unrated matchmaking pairs players immediately regardless of rating gap, provided the exact time control and increment match. Rated matchmaking widens its rating tolerance by 100 points every 15 seconds, up to 2,000 points; time control, increment, and rated/unrated mode must still match exactly.
- Queue cleanup now removes expired entries and entries belonging to players who already have an active game.
- Queue retries are idempotent: a transient network retry does not reset the player's original queue timestamp. Changing time control or rated mode starts a fresh wait window.
- The matchmaking RPC remains transaction-locked to prevent duplicate pairing, and it only grants execution to `service_role`.
- The browser subscribes to game inserts/updates for near-immediate match notification and keeps a 2.5-second, visibility-aware database resync as a fallback when Realtime disconnects.
- These SQL migrations were applied to the linked Supabase project and the live function definition was read back for verification.
- A real two-independent-browser match, network-loss recovery, and sustained concurrency/load test are still required before claiming production acceptance. The current deployment does not prove zero downtime or unlimited scale.

- Presence lease: waiting clients renew `last_seen_at` every 20 seconds; entries without a heartbeat for 90 seconds are removed before matchmaking, preventing abandoned tabs from being paired. Returning clients automatically rejoin if their lease expired and they do not already have an active game.
- Added partial indexes for active white/black player lookups and a queue lease index. The Edge Function is deployed as version **44**; the heartbeat RPC was verified to be callable only by `service_role`.

- Match mode: permanent Veyra accounts default to rated quick matches and can explicitly switch to unrated. Anonymous Guest sessions are always forced unrated by the Edge Function. Unrated matching ignores rating gaps; rated matching uses the widening rating window.


## Live deployment reconciliation — 2026-12-30

The repository branch and the linked production Supabase project are not yet at the same revision. This was checked read-only; no production schema or function changes were made.

- Production Edge Function `veyra-game-api` is version **44**. Its deployed Guest allowlist does not include `social_snapshot`, although the feature branch now includes that action. Anonymous-session requests to this action are present as HTTP **403** in the live function-edge logs. This explains the Messages/Friends snapshot failure seen on the deployed backend.
- The feature branch includes `social_snapshot` in `guestAllowedActions`; a product regression test now asserts this action remains permitted for Guest sessions.
- Production migration history currently ends at `20261230152042`. Branch migrations `20261230170000_veyra_client_table_least_privilege.sql` and `20261230190000_matchmaking_partitioned_advisory_locks.sql` are not recorded as applied in production.
- The production ACL inspection still reports broad table privileges on `messages` and `support_tickets` for `anon` and `authenticated`. Existing RLS policies constrain rows, but the branch's least-privilege migration has not yet been applied. Do not treat the branch migration as deployed.
- The production Edge Function and migration updates require a separately approved deployment. Until then, the branch fixes are tested in CI but the live Messages issue may persist.

## Latest verification boundary — 2026-12-30

- GitHub Actions run `52824640369`: regression tests, production build, and desktop/mobile Playwright browser acceptance all completed successfully.
- GitHub Actions run `52824640512`: isolated Guest RLS, message/support grants, matchmaking concurrency, duplicate move race, and move-versus-timeout race all completed successfully.
- The current branch additionally rotates the service-worker shell cache with the app version and corrects the Settings explanation of rated Veyra accounts versus unrated Guest sessions. Regression checks were added for both.
- Physical-device acceptance is still not executed. GitHub Pages remains an older deployment; TinyFish checks against it cannot certify this unmerged feature branch.
- PR #17 remains draft and unmerged. No public deployment or production Supabase write was performed.


## TinyFish deployed-site smoke check — 2026-12-30

A read-only TinyFish browser run was completed against the public GitHub Pages URL. The deployed footer reports **0.26.0**, while the current development branch is **0.28.0**; this is an older release, not the current PR branch.

Observed on the deployed 0.26.0 site:
- Navigation, local `e4` and `e5`, PGN import panel and Analysis Studio rendered.
- The move history incorrectly showed only one half-move (`e5`) after `e4 e5`.
- Undo and New Game did not change the visible board or history.
- The computer-mode selector displayed its options but did not change selection.
- Messages rendered an expected Guest-session gate; the read-only run did not start a Guest session or submit any data.

These findings are recorded against the old public deployment only. They do not establish a regression in the current branch, whose Playwright desktop/mobile acceptance suite passes. A fresh TinyFish run against a deployed build of the current branch is still required after a release deployment.
