# Veyra Syzygy Endgame Assistant

## Scope

The assistant extends the existing Lichess Syzygy tablebase integration. It does not download tablebase files or add a large engine binary. The same lightweight client is shared by Analysis Studio and Endgame Lab.

## Eligibility

A position is queried only when all of these are true:

- Standard chess variant.
- A valid FEN accepted by chess.js.
- Seven pieces or fewer, counting both kings.
- No castling rights (`-` in the FEN castling field).

Positions outside these conditions are explained locally and never sent to the endpoint. Syzygy does not cover positions with castling rights.

## Result interpretation

The client preserves the API category rather than collapsing every category into a simple win/loss:

- `win` / `loss`: result is decisive within the 50-move rule.
- `cursed-win` / `blessed-loss`: theoretical win/loss, but a draw under the 50-move rule.
- `draw`: draw.
- `syzygy-win` / `syzygy-loss`: theoretical WDL is known, but the 50-move outcome is not confirmed.
- `maybe-win`, `maybe-loss`, `unknown`: no exact result claim.

Move categories are from the perspective of the side to move after the candidate move. `judgeSyzygyMove` inverts that perspective before deciding whether the mover kept or lost the current result.

## DTZ and DTM

- DTZ50 is distance to a zeroing move (a pawn move or capture) under Syzygy's 50-move model. It is not distance to mate.
- `precise_dtz` is preferred when supplied. If only `dtz` is supplied, the UI marks it as rounded.
- DTM is distance to mate and is displayed only when the API provides it.
- Distances are shown in plies (half-moves), retaining the sign from the side-to-move perspective.
- The UI does not fabricate centipawn scores from tablebase categories.

## Request handling

- One module-scoped serial queue prevents overlapping tablebase requests from the Analysis Studio and Endgame Lab client.
- Successful responses are cached for 15 minutes, keyed by the normalized full FEN (including the halfmove clock).
- HTTP 429 waits at least 60 seconds, or longer if `Retry-After` requests it, then retries once.
- HTTP 404, invalid JSON, unsupported positions and aborted requests are handled explicitly.
- The cache is bounded to 250 entries and can be cleared in tests.

## User experience

- Analysis Studio shows the tablebase result, DTZ50, DTM, top continuations and a move-quality explanation.
- Endgame Lab has a manual Syzygy panel for supported lesson positions, including best-move application to the board.
- The lesson library covers basic king-pawn, rook-mate, queen-mate, rook+pawn promotion and queen+pawn promotion positions, plus the KBNK checkpoint.
- The existing KBNK live lesson uses the shared client and only treats a black-to-move result as a confirmed loss when the category is exact under the 50-move rule.
- Existing lessons remain available offline; only the live tablebase query requires a network connection.

## Verification

Unit tests cover eligibility, category semantics, opponent-perspective move scoring, precise/rounded DTZ, caching, serial requests, 429 backoff and unsupported-position no-network behavior.

Playwright coverage mocks the tablebase response, checks the displayed result and metrics, and applies a returned best move to the Endgame Lab board.

## Known limits

- DTM is optional and is not guaranteed for every tablebase position.
- A tablebase response is a perfect-play result, not a human explanation of technique; the existing lesson hints remain a separate teaching layer.
- The API is an external service. If it is unavailable, the local lessons still work, but no live tablebase result is invented.
