# Veyra Chess — Research-backed development priorities

Date: 2027-01-01
Branch: `feature/lichess-board-play-and-board-themes`
Status: development notes; no deployment or merge performed.

## What changed in this increment

- The local-play browser regression now waits for an actual SAN move instead of treating the move-list thinking ellipsis as a completed bot reply.
- Added a browser hardware resource profile. On devices reporting four or fewer logical processors or 4 GB or less device memory, Analysis Studio and Game Review now start with one engine thread, a 16 MB hash, reduced default depth/time, and MultiPV 1. Users can still change analysis settings manually.
- Added unit coverage for constrained, very-constrained, normal desktop, and missing-memory-hint cases.
- Added a streaming Lichess CSV importer that validates the opponent setup move, legal multi-ply UCI/SAN line, provenance, and CC0 licence, then balances selection by tactical theme and rating band.
- Added the first verified CC0 multi-move starter puzzle and connected an imported-pack board to the Training Center. The full 1,200-puzzle curated pack is not generated yet.
- Added an optional Stockfish-based human-style candidate sampler to bot games. It is explicitly not a trained human model or Maia.
- Added Performance Lab with on-demand Stockfish startup, first-bestmove, stop-response, browser capability, optional JS heap, and legal-move microbenchmark readings.

Browser memory hints are coarse browser-provided estimates, not a physical RAM measurement. The profile is a safe default policy, not a hardware benchmark. Performance Lab memory readings do not include all WASM allocations. Physical-device acceptance is still required.

## Findings from the supplied ASHINA 8.8.8 archive

The archive is a browser extension, not a Veyra plugin. It contains useful reference patterns for opening-book metadata, engine lifecycle, review cards, and human-move prediction. Its bundled Maia-3 ONNX model is approximately 91 MB, with an additional approximately 13.5 MB ONNX Runtime WASM asset. Shipping those assets in the default Veyra download would conflict with Veyra's low-memory and fast-start goals.

The archive also contains fair-play avoidance behavior. That behavior is explicitly out of scope: Veyra must not suppress, evade, or interfere with another chess platform's fair-play or integrity controls. The archive was reviewed as reference material only; its code and model assets were not copied into Veyra.

## Research-backed opportunities

### 1. Human-style opponent — experimental approximation implemented

The bot panel now has an optional “İnsanî hamle çeşitliliği” toggle. It samples only from legal Stockfish MultiPV candidates, with a tighter centipawn-loss window at stronger skill levels and a mild preference for the selected bot style. This creates variation, but is not trained human behavior and must not be described as Maia or authentic human play.

Maia-3 remains the research path for a genuine human-move predictor. Its official repository is AGPL-3.0 and its documented inference package uses Python/PyTorch, NumPy, Hugging Face Hub, and python-chess. Do not silently bundle it into the browser app. A real Maia adapter requires a licence/distribution review, model-card review, explicit opt-in download or service decision, and low-memory benchmarks.

References:
- https://github.com/CSSLab/maia3/
- https://github.com/CSSLab/maia3/blob/main/LICENSE

### 2. Low-resource engine profile — implemented in this increment

Stockfish's threaded WebAssembly path requires cross-origin isolation headers. Veyra already configures COOP/COEP and has a Lite fallback. The new browser resource profile reduces the default thread count, hash size, depth, duration, and MultiPV for constrained devices.

Next:
- Add a visible “Düşük kaynak modu” explanation in engine settings.
- Record engine startup time, first bestmove latency, cancellation latency, and memory where browser APIs expose a reliable estimate.
- Verify that changing positions cancels stale work before rendering a new result.
- Keep the full engine as an explicit opt-in rather than a default download.

Reference: https://github.com/lichess-org/stockfish.wasm

### 3. Tactics 2.0 — importer and first puzzle implemented; collection expansion remains

The official Lichess puzzle dump is CC0-1.0 and contains over 6.2 million rated, tagged puzzles in the 2026-12-24 snapshot. This gives Veyra a credible source for a much broader curriculum without relying on scraped content. Do not ship the full multi-million-row dump to every browser: curate a compact, versioned offline subset and keep source IDs/provenance in the data manifest. Filter by rating, popularity, theme diversity, and solution length before validation.

The current daily calendar is large but mostly mate-in-one. Expand content by verified tactical motifs:
- fork, pin, skewer, discovered attack, deflection, decoy, clearance, zwischenzug;
- back-rank patterns, mating nets, underpromotion, defensive resources;
- multi-move lines with more than one plausible candidate and a validated opponent reply tree.

The importer now stores the post-opponent-move FEN, player colour, full legal SAN/UCI line, theme tags, rating metadata, source URL, and CC0 provenance. It rejects invalid FENs, illegal moves, unsupported tactical tags, and lines shorter than two player moves plus one opponent reply. The first verified seed is in public/data/veyra-tactics-v1.json. Generate the full balanced pack using docs/TACTICS_2_0_IMPORT.md; then audit theme/rating distribution and validate the full generated pack in CI. Lichess documents that mate-in-one puzzles can have multiple mating moves, so do not claim universal uniqueness. Do not inflate counts by duplicating positions.

### 4. Performance Lab — on-demand probe implemented

The Training Center now exposes a local-only Performance Lab. It measures the single-thread Stockfish 19 Lite startup, first move, stop response, browser capability hints, optional JS heap, and a small chess.js move-generation benchmark. It is deliberately opt-in and does not upload telemetry. The browser heap metric is incomplete for WASM; use repeated medians on desktop and real Android hardware before setting performance gates.

Reference: https://developer.mozilla.org/en-US/docs/Web/API/Performance/memory

### 5. Game Review — make explanations verifiable

Continue to prioritize:
- same-depth candidate comparisons;
- a visible best line and strongest reply;
- retry on the original position;
- clear separation between engine facts and heuristic coaching text;
- conservative move labels and explicit uncertainty where the engine has not verified a claim.

Do not label ordinary captures as “Brilliant”. Keep the label tied to an engine-verified exceptional sacrifice or similarly rare event.

### 6. Online reliability and API discipline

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
7. Generate and validate the balanced Tactics 2.0 pack; inspect the new browser UI with the pack present.
8. Run Performance Lab on a real Android device and a low-memory desktop; compare at least three runs.
9. Keep PR #17 draft until all release gates pass. Do not deploy or merge as part of this increment.

## Current release boundary

A successful type-check/build or unit test is not evidence of physical Android acceptance, a working OAuth provider, or a live remote API flow. The branch remains development-only until those checks are completed.
