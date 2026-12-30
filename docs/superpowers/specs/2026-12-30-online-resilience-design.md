# Veyra Chess Online Resilience — Design

## Intent
Prove that a final legal move and a timeout claim cannot both finish the same live game, then make the online board's offline/reconnect behavior explicit and safely testable. This protects fair results and prevents users from submitting moves while disconnected.

## Goals
- Run four move clients and four timeout clients concurrently against the same game row and expected FEN.
- Accept exactly one of eight terminal requests, preserve its result, write at most one terminal move, and apply rating exactly once.
- Show an explicit offline state, block move submission while offline, and reconcile authoritative game state on reconnect.
- Add reproducible mobile-browser acceptance coverage and a manual physical-device checklist.

## Non-goals
- No production Supabase writes or schema changes.
- No deployment or PR merge.
- No claim that emulated mobile-browser tests replace a physical phone test.
- No offline move queue or optimistic move persistence.

## Constraints
- Work only on `feature/lichess-board-play-and-board-themes`.
- Preserve the existing navigation and game UI.
- Keep test fixtures isolated in GitHub Actions PostgreSQL.
- Use the existing `veyra_commit_move` and `veyra_flag_timeout_v2` contracts; both use a conditional update of the same `games` row.
- The browser must re-fetch server state after reconnect; it must not replay locally queued moves.

## Approaches
1. **Two pgbench clients, separate transaction scripts (chosen):** launch move and timeout requests as independent PostgreSQL sessions at the same time. This tests actual row-lock competition rather than sequentially simulating both orders.
2. A single SQL script calling the RPCs in sequence: useful for order tests but cannot prove concurrent locking; rejected for the race requirement.
3. Test against production Supabase: rejected because it would mutate live game/rating data and is unnecessary for a deterministic isolated concurrency proof.

For reconnect:
1. **Offline-state guard plus authoritative resync (chosen):** disable board input while offline, show status, then re-fetch the game on the browser's `online` event and retain the existing polling fallback.
2. Queue local moves and replay after reconnect: rejected because stale positions and clocks can make queued moves illegal or unfair.
3. Only rely on Realtime: rejected because network interruptions can close the channel; the current 5-second poll remains the fallback.

## Design
- CI fixture adds a fourth rated game in the same pre-mate position used by the existing terminal tests.
- Two test-only wrappers pause briefly, call the existing move/timeout RPC mirrors, and record accepted/rejected attempts. Separate pgbench processes each launch four clients, for eight simultaneous requests competing on one game row.
- A SQL assertion verifies two attempts, one accepted, a completed game with a consistent result/termination pair, one rating side effect, and a move-log count consistent with which operation won.
- `OnlinePlay` tracks `navigator.onLine`, announces offline/online transitions, disables move input offline, and performs an immediate authoritative refresh on reconnect. No offline move is buffered.
- A Playwright mobile-project test seeds a deterministic anonymous test session and mocks only Supabase HTTP responses; it drops and restores browser connectivity, verifies no offline move is submitted, then verifies the refreshed server position is playable.
- A manual checklist records the remaining physical-device steps for two real Guest sessions.

## Success criteria
- CI race test proves exactly one terminal winner across separate database sessions.
- Playwright mobile reconnect test verifies offline guard and post-reconnect state reconciliation.
- Existing regression/build/browser tests remain green.
- PR remains draft and unmerged; production Supabase and public deployment remain unchanged.
