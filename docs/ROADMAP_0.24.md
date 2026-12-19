# CHECKMATE ARENA — 0.24 development plan

This document is the release gate for the next development cycle. It separates work that can be completed in this static browser client from work that requires infrastructure, external registration, or user-controlled secrets.

## Current verified baseline

- React 19 + TypeScript + Vite; chess.js handles standard chess legality.
- chessops powers the eight local variants.
- Stockfish 19 Lite single-threaded WASM runs in a browser Worker.
- Local browser storage holds settings, study progress, links, and the latest 20 game records.
- 25 curated opening lines, 29 original lessons, 63 learning topics, and 50 bot presets are present.
- The bot presets share one Stockfish engine; displayed rating values are difficulty labels, not measured Elo.
- Current full-game report uses lightweight local search, not Stockfish review.
- The 0.23.0 quality workflow has passed tests and a production build. The Pages deployment workflow previously failed because Pages was not enabled in repository settings; that setting must be verified in GitHub.
- The Lichess client ID currently in the source is a project identifier placeholder, not proof that an OAuth application has been registered. OAuth must be validated with a registered client ID and exact redirect URI before being advertised as working.
- Chess.com PubAPI is read-only and browser-side access may be affected by cross-origin policy. A profile lookup is not proof of account ownership.
- No backend currently exists for online games, matchmaking, cloud identity, or cross-device synchronization.

## Ten workstreams and acceptance criteria

### 1. Reliability and regression coverage — client-side, first
- Keep `npm test` and `npm run build` mandatory in CI.
- Expand rules tests for FEN validation, check handling, draw conditions, promotions, PGN import/export, and curated opening lines.
- Manually verify bot move completion, clock flag-fall, undo, archive replay, mobile layout, fullscreen, and browser Back/Forward.
- Release gate: all automated tests and production build pass; no known blocking gameplay bug.

### 2. Modular architecture — client-side, first
- Split the monolithic app into focused game state, engine worker, clocks, persistence, navigation, and presentation modules.
- Keep chess rules in chess.js/chessops rather than duplicating legality logic.
- Release gate: same user-visible behavior, typed boundaries, no circular dependencies, tests pass.

### 3. Bot quality — client-side, first
- Add deterministic worker lifecycle tests and bounded engine timeouts.
- Calibrate labels through repeatable match batches before describing them as Elo.
- Clearly distinguish Stockfish strength presets from distinct human-like personalities.
- Release gate: every bot returns a legal move or a visible recoverable error; no frozen game.

### 4. Full-game Stockfish review — client-side, next
- Analyze each position from the correct side-to-move perspective.
- Classify inaccuracies, mistakes, blunders, missed wins, and best moves using explicit centipawn/mate thresholds.
- Provide best-line explanations and a move-by-move evaluation graph.
- Run analysis in a cancellable worker with bounded time and progress feedback.
- Release gate: review can be cancelled, resumed/retried, and does not alter the played game.

### 5. Tactical training — data + client-side, next
- Add validated puzzles with FEN, solution line, theme, and source/license metadata.
- Validate every solution line with chess.js before bundling.
- Track attempts and completion locally; do not claim a puzzle is unique or rated unless the data supports it.
- Release gate: each puzzle has a legal solution and a clear failure/retry path.

### 6. Opening explorer — data/API, next
- Expand ECO coverage and attach source metadata to imported game statistics.
- If using Lichess Opening Explorer, respect official API limits and attribution/terms.
- Keep offline curated repertoire available when external API is unavailable.
- Release gate: show source, sample size, and last-updated context; never fabricate win-rate statistics.

### 7. Academy and coach — client-side, next
- Expand original lessons and interactive exercises.
- Coach remains explicitly rule-based unless a real, disclosed AI service is configured.
- Add accessible keyboard and touch controls to study boards.
- Release gate: every lesson has a goal, explanation, exercise, and completion state.

### 8. Optional identity and cloud sync — backend + external registration
- Register a real Lichess OAuth application and configure its client ID and redirect URI; never embed a client secret in browser code.
- Validate Chess.com public API access and CORS behavior; use a controlled server-side proxy only if permitted and necessary.
- If cloud accounts are added, use secure server-side sessions, data export/deletion, and minimal stored data.
- Release gate: no passwords or long-lived provider secrets in localStorage or source control; account linking is optional.

### 9. Online play — backend required
- Use authenticated WebSocket sessions, server-authoritative legal move validation, server clocks, reconnect/resume, and abuse/rate controls.
- Add private friend rooms before public matchmaking.
- Do not simulate online play with local two-player mode.
- Release gate: two independent browsers can complete a match with server-verified moves and clock results.

### 10. Release polish and governance — client-side + hosting
- Verify Pages is enabled with GitHub Actions as the source; verify the deployed URL after a successful workflow.
- Check PWA install/offline behavior, responsive layouts, reduced motion, keyboard navigation, privacy/terms, and third-party notices.
- Keep GPL notices for bundled Stockfish/chessops components and verify licenses before importing any external data or code.
- Release gate: clean CI, successful deployment, documented known limitations, and no broken navigation.

## ASHINA 8.8.8 archive review

The supplied archive is a browser extension package, not a drop-in app module. It contains opening-book binaries, a Stockfish worker, Komodo/Torch assets, and a Maia3 ONNX model of roughly 91 MB plus ONNX Runtime WASM. Do not copy the archive wholesale into this project.

Before reusing any component, verify its upstream source, exact license, redistribution terms, model/data provenance, security behavior, and performance on low-memory mobile devices. The Maia3 model is too large to add to the default mobile download without a separate opt-in architecture and measured loading strategy. Extension-specific scripts and platform-injection behavior are out of scope.

## Execution order

Complete workstreams 1–3 and release checks first; then 4–7. Workstreams 8–9 require separate infrastructure decisions and must not be represented as completed by a static-site code change. Workstream 10 is a continuous release gate.
