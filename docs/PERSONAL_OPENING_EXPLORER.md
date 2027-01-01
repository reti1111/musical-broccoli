# Veyra Personal Opening Explorer

## Scope

This increment extends the existing Analysis Studio explorer rather than replacing the Masters, Lichess or Syzygy integrations. It adds a local repertoire view based on the existing PGN archive.

## Data flow

- Reads `checkmate-arena-archive-v1` through the existing archive normalizer.
- Parses at most the newest 500 eligible PGN entries for opening summaries.
- Uses PGN `ECO`, `Opening` and `Variation` headers when available; otherwise it keeps a transparent move-line fallback label.
- Attributes wins, losses and draws to the user's color only when the archive contains a color and a usable PGN/archive result. Unknown metadata is not guessed.
- Position explorer scans at most 300 archive games and aggregates legal next moves from the exact current position.
- Exact transposition positions use the first four FEN fields (piece placement, side to move, castling rights and en-passant target). Shared positions reached through different UCI prefixes are counted as transpositions.
- Selecting an opening loads its archived PGN into Analysis Studio's existing study board. Personal next moves can be played directly on the current analysis board.
- The comparison view places personal move counts beside the current Masters/Lichess response when one is available.

## Lichess request policy

- Opening Explorer requests are serialized through one module-scoped queue.
- Successful responses are cached for five minutes, with a maximum of 100 entries.
- A HTTP 429 response causes an abortable wait of at least 60 seconds (or longer when `Retry-After` requests it), followed by one retry.
- If the retry is still rate-limited, a clear error is shown rather than an unbounded retry loop.
- A changed position aborts the pending request through the existing Analysis Studio controller.
- The local archive and repertoire remain available without a network connection.

## Performance and privacy

- No new runtime dependency, engine binary, database migration or account requirement.
- PGNs remain in browser local storage; no archive content is sent to the Lichess API.
- Per-game PGN size is bounded at 80 KB for this analysis path.
- Summary scans are capped at 500 entries; current-position scans are capped at 300.
- This is a deterministic archive report, not a prediction engine or an evaluation of opening quality.

## Verification

Unit tests cover color/result attribution, missing metadata, malformed and oversized PGNs, transposition grouping, minimum sample size for weakness flags, serial requests, 429 waiting, `Retry-After`, cache behavior and request cancellation.

Playwright coverage seeds a local archive, opens Analysis Studio, checks the repertoire summary, and loads a selected opening onto the board.

## Known limits

- ECO/opening names are only as complete as the imported PGN headers; missing headers are not silently inferred from an unverified external database.
- Transposition detection is limited to positions reached between plies 8 and 16 in the analyzed games.
- Weakness ranking requires at least three games with known user color and result, and reports decisive win rate rather than claiming engine-verified opening advantage.
- Local storage is browser/device scoped; there is no cross-device repertoire synchronization.
