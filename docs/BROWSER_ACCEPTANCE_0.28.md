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
