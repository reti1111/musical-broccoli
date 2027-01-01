# Veyra Chess 0.28 — Browser and Android acceptance plan

Status: **not executed yet**. This file defines the acceptance procedure; it is not evidence that a live test passed.

## Environment gate

The Vercel team currently has no Git-linked project for \`reti1111/musical-broccoli\`, and there is no preview deployment URL for this feature branch. The connected browser extension is also unavailable in the current ChatGPT session. Consequently, remote browser acceptance cannot be truthfully marked complete until a preview URL and two independent signed-out browser profiles are available.

Use the same feature-branch preview build for both browser sessions. Do not use production \`main\` as a substitute.

## Two-browser test matrix

Use Browser A and Browser B as independent browser profiles (not two tabs sharing the same local storage). Record the browser version, OS, preview commit SHA, and test time.

### Arena — guest matchmaking and reconnect

1. Open the preview in both profiles and enter the Online Arena as separate anonymous Guest identities.
2. Select the same time control and join matchmaking from both profiles.
3. Verify that both sessions receive the same game ID and opposite colours.
4. Play at least six alternating legal moves. Confirm move order, FEN, move list, clocks, and result are consistent in both sessions.
5. Refresh Browser B while the game is active. Confirm it restores the same in-progress game and can submit the next legal move.
6. Attempt an illegal/stale move from a delayed tab. Confirm the server rejects it without corrupting the position.
7. Complete the game by checkmate or resignation. Confirm both sessions show the same result and the archive contains one completed game per participant.
8. Repeat with a private room: create in A, join the invite in B, play, refresh, and complete.

Pass criteria: no duplicate pairing, no divergent FEN, no accepted out-of-turn move, reconnect restores the authoritative state, and clocks continue from server state rather than resetting locally.

### Clubs — membership and authorization

1. In Browser A, create a club with approval-based membership.
2. In Browser B, discover it and request membership.
3. In A, verify the pending request and accept it.
4. In B, refresh the club page and verify active membership.
5. In A, assign B as admin; in B, verify the role is reflected.
6. Verify a regular member cannot approve another member, assign admins, or close the club.
7. Verify B can leave, and the member count/status refreshes in A.
8. Create a second open-membership club and verify B can join immediately.
9. Confirm quota and permission errors are surfaced as readable UI messages.

Pass criteria: server RPC/RLS remains authoritative; UI state refreshes in both profiles; no client-side role spoof can perform owner/admin-only actions.

### Lichess Board API — live game and reconnect

Requires two independently authorized Lichess accounts with Board API permission. Do not share access tokens between profiles.

1. Connect account A in Browser A and account B in Browser B.
2. Start a casual (unrated) seek from A and accept it from B, or use the Lichess pairing flow available to the accounts.
3. Verify both Veyra sessions identify the correct player colour and initial FEN.
4. Play at least six alternating moves and verify both streams update to the same move list and clocks.
5. Refresh one browser during the game. Confirm the active game stream reconnects without replaying a move.
6. Complete or resign the game. Confirm the live-game navigation guard clears only after the terminal status arrives.
7. Verify a network interruption or expired token produces a recoverable error and does not silently create a second seek.

Pass criteria: Board API stream remains authoritative, move submission is legal and turn-gated, reconnect resumes the same game, and terminal status clears the active-game guard.

## Android and mobile acceptance

Test on a physical Android phone in current Chrome and, if available, Firefox. Record device model, Android version, browser version, viewport, and available memory.

Viewport set:
- 360 × 800 portrait
- 393 × 873 portrait
- 800 × 360 landscape

### Board interaction

1. Open a local bot game and verify the board fits without horizontal page scrolling.
2. Make moves by tap-select/tap-destination and by drag-and-drop.
3. Test pawn promotion, castling, en passant, check indication, last-move highlight, and board flip.
4. Draw and clear arrows using the supported touch gesture; confirm a drag intended as a move is not accidentally interpreted as an arrow.
5. Open fullscreen, rotate the device, exit fullscreen, and verify board and side panel recover.
6. Repeat on Analysis Studio and Endgame Lab; verify the evaluation rail, move strip, PGN controls, and technique panel remain reachable.

### Performance and resilience

1. Measure cold load, JS transfer, first interactive board, and first Stockfish response on Wi-Fi and a throttled mobile connection.
2. Confirm Stockfish Dev initialization either completes with its matching NNUE or falls back to Lite; no indefinitely spinning engine state.
3. Run a short depth-8 analysis, then cancel it and change position. Confirm no stale result is painted onto the new position.
4. Run Game Review at MultiPV 3. Use MultiPV 5 only on a device that remains responsive; verify the UI warns that it costs more time and compute.
5. Watch memory and long tasks during a 20-move review. Record peak memory and any dropped interactions.
6. Background the app for 30 seconds, return, and verify the board state remains intact.
7. Repeat in landscape and at 200% browser text zoom.

Suggested release budgets (targets, not measured results): no horizontal overflow at the three viewports; no unhandled runtime exception; board interaction remains responsive during short analysis; cancellation takes effect before a new position is rendered; Stockfish failure is reported and Lite fallback is attempted.

## Evidence record

For every run, record:
- Preview URL and exact commit SHA
- Browser/device and viewport
- Scenario and steps completed
- Expected vs actual result
- Console/network errors with secrets and tokens redacted
- Pass / fail / blocked

A source-level test, static CSS assertion, or successful CI run does not replace this browser/device evidence.


## Analysis Studio and Game Review 5.0 acceptance

Status: **implementation updated; interactive browser/device acceptance still pending**.

### Analysis Studio — desktop and mobile
1. Load a normal starting position, run depth 8 / MultiPV 1, then MultiPV 3. Confirm every visible candidate belongs to the same deepest iteration and its score is shown from White's perspective.
2. Repeat with Black to move and a forced-mate position. Check score sign and mate winner/distance.
3. Start analysis, change the board position before it finishes, and confirm no result from the old FEN appears on the new board.
4. Start analysis, cancel it, switch engine mode, and start again. Confirm the previous worker stops and the new engine status is visible.
5. Toggle automatic analysis, change FEN, depth, MultiPV and engine mode. Confirm one analysis is started for the new settings rather than overlapping searches.
6. Load a PGN containing sibling and nested RAV branches. Preview each branch, branch from a preview, save it, export PGN, and re-import it. Compare parent IDs, branch ply, SAN legality and comments.
7. Switch between Masters Explorer and Lichess Explorer; test with no linked token and with a valid linked session. Confirm Explorer failure does not suppress an independent Syzygy result.
8. Request Cloud Eval, immediately change the position, and confirm the old response is discarded. Confirm a returned FEN mismatch is surfaced instead of being displayed.
9. Test Syzygy with a supported position of seven or fewer pieces and a position above the limit. Confirm the latter does not make an unsupported request.
10. Test the bot handoff from the live position, a historical position and a variation preview. Confirm exact FEN and side to move are transferred; terminal positions and active Lichess live games remain guarded.

### Game Review 5.0 — desktop and mobile
1. Import a PGN with a custom starting FEN and confirm all pre-move boards match the replayed positions.
2. Run a short game at depth 8 / MultiPV 3. Confirm progress, per-side ACPL, move labels, candidate lines, critical moments and graph navigation.
3. Switch to MultiPV 5, rerun, and confirm stale MultiPV 3 reports are not mixed into the new result.
4. Cancel halfway, resume, then finish. Confirm completed earlier plies are retained and no ply is duplicated.
5. Open a critical moment and compare the played-move arrow, best-move arrow, score perspective and continuation.
6. Enter retry mode and make a normal move by tap-select/tap-destination and by drag-and-drop.
7. Test a promotion position in retry mode. Verify queen, rook, bishop and knight choices all work for both tap and drag; canceling the promotion picker must not advance the board.
8. Test guided playback at 0.6s, 1.2s and 2.0s. Manually navigate, replace the PGN, start a new analysis and enter retry mode; playback must stop cleanly.
9. Reload a completed review from cache. Confirm its source PGN, FEN sequence, depth and MultiPV match the current request.
10. Check keyboard graph navigation, screen-reader labels, 200% zoom, narrow portrait layout and landscape layout.

### Suggested 30-minute physical-device run
This is a **test plan, not a completed test**. Use one real Android phone and record exact browser/device versions:
- 0–5 min: cold load, navigation, local board tap/drag, flip and promotion.
- 5–10 min: Analysis Studio depth-8 run, cancel, position change, MultiPV and Cloud Eval stale-response scenario.
- 10–15 min: PGN/RAV import, variation preview, save/export/re-import.
- 15–22 min: Game Review short PGN, move selection, eval graph, retry and all promotion choices.
- 22–27 min: 20-move review, memory/long-task observation, background/resume and landscape rotation.
- 27–30 min: repeat the most failure-prone board gestures; record console errors, dropped interactions and screenshots.

Record cold-load time, first-board interaction time, first engine response, peak memory if available, and any long task over 50 ms. Do not mark a scenario passed based only on source tests or a desktop viewport emulator.


## Bot behavior, Swiss pairing and tournament result acceptance

Status: **automated regression coverage added; live tournament and physical-device acceptance still pending**.

### Local Stockfish opponents
1. Start a bot game as White, play one legal move, and verify the engine returns exactly one legal reply.
2. Repeat as Black and verify the bot does not move before the human's turn.
3. Exercise a low-skill, club-level and high-skill profile. Confirm each profile uses its configured Stockfish Skill Level and only chooses among legal same-position MultiPV candidates inside its skill-specific loss window.
4. Verify checkmate, stalemate and no-legal-move positions do not trigger a spurious engine move.
5. On a low-memory Android device, confirm the engine budget is capped (depth 10 / 1.4-second search target when hardware signals indicate a very constrained device) and the worker receives a longer startup timeout.
6. Change the board position or exit the bot game while Stockfish is thinking. Confirm stale bestmove output is ignored.

### Swiss tournament integrity
1. Run an even-player tournament and verify one appearance per player per round and no repeated opponents.
2. Run an odd-player tournament and verify exactly one BYE per round, one point for the BYE, and no fictitious opponent in Buchholz or Sonneborn-Berger.
3. Confirm the live audit recomputes score, wins/draws/losses, BYEs, progressive score, Buchholz, Sonneborn-Berger and colour balance from completed game results.
4. Inject a completed game with a missing/invalid result and confirm the tournament does not finalize.
5. Inject a mismatch between tournament_matches.result and the authoritative game result and confirm the integrity warning appears.
6. Complete a tournament with tied score/tie-break values and verify deterministic final placement uses rating snapshot and join time as the final tie-breaks.
7. Configure more rounds than the current active field can play without repeating opponents; confirm the round-capacity warning appears before pairings.

The browser audit is read-only: it reports inconsistencies and never edits match results or standings. The deployed database's Swiss pairing RPC still requires migration-history recovery and isolated SQL pairing tests before any server-side pairing algorithm change is approved.

## Device and connection coverage boundary

- Playwright mobile emulation now includes 4× CPU throttling, repeated move input, offline move blocking, reconnect reconciliation, clock drift and Lichess stream retry.
- These are automated browser simulations, not physical Android evidence.
- Physical Android, low-memory phone, Wi-Fi loss/mobile-data handoff and two-independent-device tournament acceptance must be recorded using the device protocol in docs/testing/online-reconnect-physical-device.md.
