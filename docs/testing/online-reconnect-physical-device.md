# Veyra Chess — Physical Device Online Reconnect Acceptance

> This checklist requires two physical devices and a test match. CI's Pixel 7 Playwright project is an emulated mobile browser and is not a substitute for this run.

## Preconditions
- Use the PR preview only after it is deployed to a test URL; the current branch is not assumed to be deployed.
- Open Veyra Chess on two separate phones and use two independent Guest sessions.
- Start one unrated 3+2 game. Record both device/browser versions and the commit/deployment tested.
- Keep both devices on a stable Wi-Fi network for the baseline.

## Acceptance steps

1. **Baseline synchronization**
   - Confirm both devices show the same players, side to move, move list, and clocks.
   - Play at least four plies, alternating devices.
   - Confirm each move appears once on both screens and the clocks remain consistent with the server.

2. **Network loss while it is your turn**
   - On device A, enable airplane mode.
   - Confirm the offline notice appears and board squares become non-interactive.
   - Attempt a move; confirm no move is submitted or shown optimistically.
   - Confirm device B does not receive a phantom move from A.

3. **Reconnect**
   - Disable airplane mode and restore the original network.
   - Confirm the reconnect notice appears, then clears or is replaced by the current game state.
   - Confirm the server's FEN, PGN, move count, last move, and clocks are reloaded.
   - Make one legal move from A and confirm B receives it exactly once.

4. **Background / foreground**
   - Put device A's browser in the background for 20–30 seconds while B makes a legal move.
   - Return to A and confirm it refreshes the opponent's move and correct side-to-move state.
   - Confirm the active clock is based on server time, not time spent with the app suspended.

5. **Network handoff**
   - If available, switch A from Wi-Fi to mobile data while the game is active.
   - Confirm the game stays associated with the same Guest identity and game ID.
   - Confirm no duplicate move or duplicate rating/result is created.

6. **Reload recovery**
   - Reload A while the game remains active.
   - Confirm the active game is restored and the current server position appears.
   - Play one final move and confirm both devices converge.

## Pass criteria
- No offline move is accepted or optimistically displayed.
- Exactly one authoritative move is recorded per submitted move.
- Both clients converge to the same FEN, PGN, result, and clocks after reconnect.
- Reconnect does not create a new game, change Guest identity, or duplicate rating/result effects.
- No unhandled error or permanently stuck reconnect banner remains.

## Evidence to record
- Device model and OS/browser version for both phones.
- Preview URL and tested commit SHA.
- Approximate time and network transition for each interruption.
- Screenshots or short screen recordings of offline notice and successful resync.
- Game ID and final PGN (test-only match; do not include private user data).

## Current coverage boundary
- Automated Playwright coverage: mobile viewport and Chromium network emulation.
- Physical-device coverage: **not yet executed**. It requires the user's actual phones and a deployed preview.
