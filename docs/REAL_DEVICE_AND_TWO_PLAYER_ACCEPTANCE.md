# Veyra Chess — real-device and two-player acceptance protocol

This is a manual release gate. Automated Playwright tests use independent browser contexts and deterministic API mocks; they are not evidence of a live two-user match or a physical-device test.

## A. Two independent players (staging / preview only)

Use two separate browser profiles or two different devices. Do not use a production rated game for acceptance.

1. Open the same preview commit in both profiles and sign in as separate Guest identities.
2. Confirm the displayed identity IDs differ and both clients show the same waiting/match state.
3. Start an unrated 3+2 match. Confirm both players enter the same game ID and see opposite colors.
4. Play alternating legal moves. Confirm the opponent's move appears once, the FEN/PGN agree, and the active clock changes on the correct side.
5. Submit two near-simultaneous moves from the same client. Exactly one must commit; the rejected client must reconcile to the server position.
6. Offer a draw from one side and accept from the other. Repeat with a declined offer.
7. Disconnect one profile during the opponent's turn, reconnect it, and verify that the latest FEN, move list, result and remaining clocks reconcile without duplicate moves.
8. End a second test game by resignation and a third by timeout. Verify result and termination are identical on both clients.
9. Export the PGN from the archive and replay it locally. Confirm the final FEN and result match the server.
10. Record the test game IDs and delete only those explicitly created test records after the test, if the staging environment provides a safe cleanup route.

Pass criteria: no duplicate or missing moves, no split-brain FEN/PGN, no clock rollback, no stale active game after completion, and no cross-user access to another test player's private data.

## B. Physical mobile device

Run on an actual phone, not only Playwright device emulation.

- Android: current stable Chrome.
- iOS: current stable Safari, if iOS is a supported target.
- Test portrait and landscape, browser chrome shown/hidden, and full-screen entry/exit.
- Test tap-to-move and drag-to-move with a finger; verify promotion selection and no accidental page scrolling while dragging.
- Test the board at narrow width and after device rotation; verify no clipped squares, controls or clocks.
- Keep a game open while switching apps briefly, then return and verify the server state and clock resynchronize.
- Test a real network transition (Wi-Fi to mobile data) only if available and safe; verify reconnect does not duplicate a move.
- Check touch targets, contrast, reduced-motion preference and sound controls.

Record device model, OS/browser version, tested commit SHA, viewport/orientation, test case, pass/fail, and any console/network error. Avoid including personal account data in screenshots.

## C. Evidence and release gate

Attach:
- Two-player test commit SHA and the two test game IDs.
- Short recording or screenshots of both clients showing the same game state.
- Console/network logs with tokens and personal identifiers redacted.
- Physical-device test matrix and any failures.

Do not mark these gates complete from mocked Playwright tests alone. A live preview/staging environment and two independent sign-in sessions are required.
