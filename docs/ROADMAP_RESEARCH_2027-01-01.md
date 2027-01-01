# Veyra Chess — Research-backed development priorities

Date: 2027-01-01
Branch: `feature/lichess-board-play-and-board-themes`
Status: development notes; no deployment or merge performed.

## What changed in this increment

- The local-play browser regression now waits for an actual SAN move instead of treating the move-list thinking ellipsis as a completed bot reply.
- Added a browser hardware resource profile. On devices reporting four or fewer logical processors or 4 GB or less device memory, Analysis Studio and Game Review now start with one engine thread, a 16 MB hash, reduced default depth/time, and MultiPV 1. Users can still change analysis settings manually.
- Added unit coverage for constrained, very-constrained, normal desktop, and missing-memory-hint cases.

Browser memory hints are coarse browser-provided estimates, not a physical RAM measurement. The profile is a safe default policy, not a hardware benchmark. Physical-device acceptance is still required.

## Findings from the supplied ASHINA 8.8.8 archive

The archive is a browser extension, not a Veyra plugin. It contains useful reference patterns for opening-book metadata, engine lifecycle, review cards, and human-move prediction. Its bundled Maia-3 ONNX model is approximately 91 MB, with an additional approximately 13.5 MB ONNX Runtime WASM asset. Shipping those assets in the default Veyra download would conflict with Veyra's low-memory and fast-start goals.

The archive also contains fair-play avoidance behavior. That behavior is explicitly out of scope: Veyra must not suppress, evade, or interfere with another chess platform's fair-play or integrity controls. The archive was reviewed as reference material only; its code and model assets were not copied into Veyra.

## Research-backed opportunities

### 1. Human-like opponent mode — optional future experiment

Maia models are designed to predict human moves at skill levels, rather than simply choose the objectively strongest move. The official Maia-3 project recommends Maia-3 for new work and publishes its model/inference code. This is a meaningful direction for a genuinely different opponent experience, unlike the current 50 presets that share Stockfish.

Recommendation:
- Keep Stockfish as the default tactical/strong engine.
- Prototype Maia only as an optional opponent family, clearly labelled as human-move prediction rather than an Elo-certified opponent.
- Do not bundle a 91 MB model into the initial app shell. Prefer a user-initiated, cached download or a separately hosted inference service, subject to licensing, privacy, and operating-cost review.
- Benchmark CPU time, memory, first-load transfer, and move latency on a 4 GB / low-core device before release.

Reference: https://github.com/CSSLab/maia3/

### 2. Low-resource engine profile — implemented in this increment

Stockfish's threaded WebAssembly path requires cross-origin isolation headers. Veyra already configures COOP/COEP and has a Lite fallback. The new browser resource profile reduces the default thread count, hash size, depth, duration, and MultiPV for constrained devices.

Next:
- Add a visible “Düşük kaynak modu” explanation in engine settings.
- Record engine startup time, first bestmove latency, cancellation latency, and memory where browser APIs expose a reliable estimate.
- Verify that changing positions cancels stale work before rendering a new result.
- Keep the full engine as an explicit opt-in rather than a default download.

Reference: https://github.com/lichess-org/stockfish.wasm

### 3. Training content quality — next highest product value

The official Lichess puzzle dump is CC0-1.0 and contains over 6.2 million rated, tagged puzzles in the 2026-12-24 snapshot. This gives Veyra a credible source for a much broader curriculum without relying on scraped content. Do not ship the full multi-million-row dump to every browser: curate a compact, versioned offline subset and keep source IDs/provenance in the data manifest. Filter by rating, popularity, theme diversity, and solution length before validation.

The current daily calendar is large but mostly mate-in-one. Expand content by verified tactical motifs:
- fork, pin, skewer, discovered attack, deflection, decoy, clearance, zwischenzug;
- back-rank patterns, mating nets, underpromotion, defensive resources;
- multi-move lines with more than one plausible candidate and a validated opponent reply tree.

Every puzzle record should include FEN, side to move, full legal solution tree, motif tags, difficulty rationale, source/provenance, and licence. Reject illegal SAN/UCI, ambiguous intended solutions, and positions with multiple unacknowledged winning moves. Do not inflate puzzle counts by duplicating positions.

### 4. Game Review — make explanations verifiable

Continue to prioritize:
- same-depth candidate comparisons;
- a visible best line and strongest reply;
- retry on the original position;
- clear separation between engine facts and heuristic coaching text;
- conservative move labels and explicit uncertainty where the engine has not verified a claim.

Do not label ordinary captures as “Brilliant”. Keep the label tied to an engine-verified exceptional sacrifice or similarly rare event.

### 5. Online reliability and API discipline

Keep the server authoritative for move legality, clocks, tournament pairings, and club permissions. Test reconnect with two independent clients, not two tabs sharing local storage. For Lichess API usage, send a clear User-Agent, make one request at a time, and pause at least one minute after HTTP 429 before resuming.

References:
- https://database.lichess.org/ (CC0 puzzle database and snapshot metadata)
- https://huggingface.co/datasets/Lichess/chess-puzzles (dataset schema, tags, and row count)
- https://lichess.org/page/api-tips

## Execution order

1. Get a green Playwright run after the bot placeholder assertion fix.
2. Verify adaptive engine defaults on desktop and mobile; include a real low-memory Android device.
3. Finish the remote schema recovery and clean-install gate before any migration changes.
4. Expand the multi-move tactical bank with provenance and legal solution-tree validation.
5. Prototype Maia as an optional, non-default opponent only after resource and licensing benchmarks.
6. Complete physical Android and two-client online acceptance.
7. Keep PR #17 draft until all release gates pass. Do not deploy or merge as part of this increment.

## Current release boundary

A successful type-check/build or unit test is not evidence of physical Android acceptance, a working OAuth provider, or a live remote API flow. The branch remains development-only until those checks are completed.
