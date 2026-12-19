# CHECKMATE ARENA — Product Gap Audit 0.21.0

Audit date: 2026-12-19  
Repository reviewed: `reti1111/musical-broccoli`  
Application stack: React 19, TypeScript, Vite 7, chess.js 1.4, chessops 0.15.2, Stockfish 19 Lite single-threaded WASM.

This is a code-and-product audit, not a claim that every item below has been implemented. “Present” means that the corresponding behaviour or component exists in the reviewed source. “Gap” means that the current project does not yet provide a complete equivalent.

## 1. Executive summary

CHECKMATE ARENA is already a capable local chess app. Its next quality increase should come from reliability, deeper review workflows and data-rich training—not from adding many decorative controls.

The most important product distinction is:

- Standard chess and computer play are available locally.
- The 50 bot names are difficulty presets for one Stockfish Lite engine; they are not 50 separate trained personalities or measured Elo ratings.
- The eight variants are local two-player games. Standard-chess Stockfish bot play is not a variant bot.
- Single-position analysis uses Stockfish 19 Lite. The full-game review uses a separate fast local search engine and its labels are approximate.
- The opening guide is a small curated line catalogue, not a large statistical opening database.
- Puzzles are currently a very small static collection, not an adaptive puzzle service.
- The app is client-only. It has no account system, cloud sync, online matchmaking or server-authoritative multiplayer.

That scope is acceptable for a local-first project, but must be clearly represented in the interface.

## 2. Verified current feature inventory

### Play and rules
- Standard chess move validation through chess.js.
- Check, checkmate, stalemate, draw detection and promotion.
- Tap/click and desktop drag-and-drop move input.
- Move list, undo, new game, board rotation and full-screen board mode.
- Local two-player and standard-chess computer games.
- Six time presets, increment handling, pause/resume and flag-fall handling.
- Fifty selectable bot profiles using the same Stockfish Lite engine with varied skill/time settings.
- Captured-piece trays and material lead.
- Three board colour themes and optional sound.

### Analysis and records
- PGN import/export and FEN import/copy.
- Stockfish Lite single-position analysis with up to three candidate lines.
- Stockfish move hints.
- Local game save/restore.
- A rolling local archive of up to twenty finished games.
- Archive replay with move navigation.
- Full-game report using a separate lightweight local engine.
- Local dashboard statistics and an eighteen-line ECO/opening catalogue.

### Training and variants
- Two fixed checkmate-in-one puzzles.
- Short text lessons on forks, pins and open files.
- Eight chessops variant modes: Chess960, Crazyhouse, King of the Hill, Three-check, Atomic, Antichess, Horde and Racing Kings.
- Variant-specific rules and Crazyhouse reserve/drop support.
- Underpromotion selection in variant games is now available.

### Platform and delivery
- React/TypeScript/Vite application.
- PWA manifest and service worker.
- Local browser storage; no account required.
- Single-threaded Stockfish Lite assets prepared and hash-checked during install/build.
- GitHub Actions production build check.
- Core chess regression tests are now run through `npm test` in CI.

## 3. Correctness and reliability findings

### 3.1 Clock-fall results and archive replay

**Previous gap:** The archive effect only reacted to chess.js game-over states. A clock flag does not necessarily put the chess position into checkmate/draw, so timed games could finish without being archived.

**0.21.0 change:** Clock-fall states are included in archive creation, the flagged side is recorded, and archive replay restores the finished flag state. The status view distinguishes an ordinary flag from the common insufficient-material draw case.

**Further work:** Add tests around both sides flagging, archive restoration, and material edge cases. The current insufficient-material helper is a conservative first pass; a complete FIDE flag-fall adjudicator should evaluate whether the non-flagging side has any legal mating possibility.

### 3.2 Bot undo semantics

**Previous gap:** Undo removed a single ply. After the bot replied, this could leave the turn on the bot and cause it to immediately move again.

**0.21.0 change:** In standard computer games, undo removes the latest bot reply and the player's preceding move, restoring the human decision point. If the bot has not moved yet, it removes only the player's pending move.

**Further work:** Add UI tests for undo while the bot is thinking, after a completed reply, after promotion, and after a timed move. Clarify whether increment time should be restored exactly or whether undo is disabled in rated/competitive modes if those modes are ever added.

### 3.3 Analysis worker lifecycle

**Previous gap:** Hint, position analysis and full-game review could lack a reliable timeout or cancellation path. A worker could continue consuming CPU after the user changed positions or games.

**0.21.0 change:** Worker references, cancellation, error/message-error paths and bounded timeouts were added. Position analysis is capped by both a depth ceiling and a maximum move time. MultiPV result updates are throttled to reduce render churn.

**Further work:** Use a single persistent Stockfish worker with explicit UCI state management, rather than starting a new WASM worker for every bot turn and every analysis request. A worker service should queue requests, stop the current search safely, and reject stale results using a monotonically increasing position ID.

### 3.4 Destructive actions

**Previous gap:** Starting a new game, changing the time preset, importing a position, opening an archive or starting a puzzle could replace a game without a warning.

**0.21.0 change:** Confirmation prompts protect these high-impact actions when a live game contains moves.

**Further work:** Replace browser confirm dialogs with a consistent in-app dialog. Offer “Save to archive and continue”, “Discard”, and “Cancel”, while never silently discarding an unfinished game.

### 3.5 PGN export

**Previous gap:** The object URL was revoked immediately after clicking the download element.

**0.21.0 change:** The download anchor is attached and removed cleanly, and the object URL is revoked after a short delay.

**Further work:** Add PGN tests for custom FEN starts, promotions, comments, variations and time-forfeit results.

## 4. Product gaps by area

Priority definitions:
- **P0:** correctness, data loss, hangs or core game integrity.
- **P1:** essential study/play feature with strong user value.
- **P2:** advanced improvement, polish or larger platform feature.
- **P3:** infrastructure-heavy or community feature.

### A. Game and board experience

| Priority | Gap | Required implementation | Acceptance criteria |
|---|---|---|---|
| P1 | Position editor | Add/remove/move pieces, side to move, castling rights, en-passant square, halfmove/fullmove counters and validation | Valid positions produce valid FEN; invalid king counts, impossible pawn placement and bad rights are reported clearly |
| P1 | Analysis variations | Branching move tree, multiple candidate lines, editable continuation and branch switching | Creating a side line does not overwrite the main line; PGN export preserves variations |
| P1 | Board input settings | Tap-to-move, drag, legal-move hints, premove disabled in competitive contexts, coordinates and animation settings | All move input methods remain legal-rule validated |
| P1 | Game result controls | Resign, draw offer/accept, claim draw where applicable, rematch and new-game flow | Result is stored consistently and cannot be changed by stale UI state |
| P2 | Additional board/piece themes | Piece sets, board palette, coordinate options and contrast-safe presets | Theme survives reload and passes contrast checks |
| P2 | Sound settings | Separate move, capture, check, promotion and result sounds with volume toggle | Audio can be disabled completely; no audio context is created until user interaction |
| P2 | Accessibility | Keyboard board navigation, clear focus, screen-reader move announcements and reduced-motion support | Core board operation is possible without drag-and-drop |

### B. Computer opponents and chess engine

| Priority | Gap | Required implementation | Acceptance criteria |
|---|---|---|---|
| P0 | Persistent engine lifecycle | Engine manager with request IDs, UCI state machine, stop/ready handshake and safe restart | No concurrent search in one engine; stale bestmove is ignored |
| P1 | Configurable analysis | Depth/time, MultiPV count, hash size and evaluation bar options | Settings validated against device capabilities |
| P1 | Full-game Stockfish review | Analyze each position with Stockfish; cache per-FEN results; resume after cancellation | Report clearly identifies engine version/depth and whether each move has complete analysis |
| P1 | Better bot difficulty calibration | Time controls, skill caps, blunder chance or deliberately limited search where supported | Display labels remain approximate and never claim measured Elo without a calibration dataset |
| P2 | Variant-aware bot play | Variant-specific legal move generation and compatible engines | Bot cannot make an illegal variant move; unsupported variants are clearly labelled |
| P2 | Engine resource controls | Pause/background throttling, worker reuse, node/time budgets and hash clear | Mobile devices do not run indefinite searches; memory use remains bounded |

### C. Game Review and analysis

The current report is useful as a quick local indicator, but it is not equivalent to a deeply analyzed review. The app should avoid a single percentage that implies measured chess strength.

| Priority | Gap | Required implementation | Acceptance criteria |
|---|---|---|---|
| P1 | Move classifications | Best, excellent, good, inaccuracy, mistake, blunder, missed win and book labels using a documented formula | Labels are based on comparable before/after engine evaluations and disclose analysis depth |
| P1 | Critical moments | Identify evaluation swings, forced tactics, missed mates and conversion mistakes | Each critical moment opens the exact position and engine line |
| P1 | Retry a move | Let the player replay a position against the engine or solve the missed tactic | Retry is isolated from the archived original game |
| P1 | Evaluation graph | Clickable evaluation chart with mate markers and move classification colours | Clicking a point navigates to the corresponding ply |
| P1 | Threats and arrows | Best move, candidate lines, attacked squares and hanging-piece indicators | Arrows can be toggled and do not obscure legal board input |
| P2 | Coach explanations | Human-readable explanations for why a move is good/bad and what plan matters | Every explanation is linked to a concrete threat, tactic or positional concept |
| P2 | Saved analysis | Named studies, annotations, comments and alternate lines | Save/load round-trip preserves game headers and variations |

### D. Openings and game explorer

**Current gap:** The project has a curated list of eighteen opening sequences and ideas. It does not currently have a statistical master-game explorer.

A complete opening explorer should include:
- ECO/name identification from a move prefix.
- A move tree with the number of games for each continuation.
- White wins, draws and Black wins by move.
- Player/event/date filters where data licensing permits.
- “My games” filters based on the local archive.
- A way to save a personal repertoire and compare it to played moves.
- A clear label for the dataset, date range, sample size and source.

**Acceptance criteria:** Statistics are shown only when sourced from a named dataset. Small sample sizes are disclosed; there are no fabricated win rates or sample counts.

### E. Puzzles and learning

**Current gap:** Two static mate-in-one puzzles and a small set of text lessons are not enough to support a lasting training loop.

Recommended puzzle progression:
1. Mate in one, two and three.
2. Hanging pieces and undefended pieces.
3. Forks, pins, skewers, discovered attacks and double checks.
4. Defensive tactics: only moves, intermezzos and escape squares.
5. Endgame tactics and basic theoretical positions.
6. Opening traps with clear educational framing.

Recommended puzzle systems:
- Validated puzzle source and licence.
- Puzzle metadata: solution line, rating, themes, side to move and source.
- Multi-move solution trees, not just one expected from/to square.
- Hint levels: identify the threat, show candidate squares, then reveal a move.
- Retry, reveal solution and explanation.
- Local progress, streak, accuracy and theme performance.
- Daily selection from a sufficiently large licensed corpus.

**Acceptance criteria:** Each puzzle is replayed through the legal chess rules; the solution is validated against the full expected line; no puzzle is marked solved merely because the first move matches a hardcoded square.

### F. Statistics and personal progress

Recommended local statistics:
- Games played, wins, losses and draws by colour.
- Results by time control and bot profile.
- Opening frequency and results.
- Average game length and resignation/flag rate.
- Tactical themes missed in reviewed games.
- Performance by phase: opening, middlegame and endgame.
- Trend over the last 10/25/50 games.
- Personal repertoire adherence.

**Acceptance criteria:** Statistics are calculated from stored games, expose their sample size and distinguish measured results from approximate engine-derived indicators. Local data must remain exportable.

### G. Archive and data portability

Recommended:
- Search and filter by date, result, colour, opponent profile and time control.
- Archive export as a PGN collection.
- Import multiple PGN games and report malformed games individually.
- Store game headers: player names, event, site, date, round, time control and result.
- Optional named collections and study folders.
- Backup/restore of settings and local archive.
- Quota-aware storage with graceful handling when browser storage is full.

**Acceptance criteria:** No import silently overwrites a game; every imported item either succeeds or returns a row-level error; export can be round-tripped without losing main-line moves and headers.

### H. Online and social play

This is not a front-end-only feature. Proper multiplayer requires:
- Authenticated accounts and session expiry.
- Server-authoritative legal move validation.
- Clock authority on the server.
- Matchmaking and friend challenge flow.
- Reconnection/resume logic and duplicate-event protection.
- Rate limits, moderation and report tools.
- Game integrity logs and fair-play policy.
- Secure storage and a privacy policy.

Until that infrastructure exists, the UI should not imply that real online players, ratings, clubs or tournaments are available.

### I. Mobile, accessibility and performance

Recommended improvements:
- Split the monolithic App component into game state, clock, board, engine, archive, analysis and training modules.
- Memoize board squares and player strips; avoid rebuilding the whole portal every clock tick.
- Use one persistent engine worker and cancel searches on route/position changes.
- Lazy-load variant rules and optional training modules.
- Respect reduced-motion and device memory.
- Avoid unbounded localStorage growth; move the archive to IndexedDB when it becomes larger.
- Add error boundaries and a visible diagnostics panel.
- Test portrait, landscape, narrow screens, keyboard-only use and touch-only use.

**Acceptance criteria:** The board remains responsive during bot search; clock display is correct under tab throttling; no stale worker can apply a move; the UI gives a recoverable error instead of becoming permanently stuck.

## 5. Research comparison and product benchmarks

The comparison is about feature workflows, not copying private code, branding or artwork.

### Chess.com workflows
- Its Analysis Board supports making moves, editing a position, importing FEN/PGN, loading games/collections, setting game metadata, configurable engine lines/arrows/evaluation and practicing a position against a computer. CHECKMATE ARENA currently covers basic PGN/FEN loading and single-position analysis but lacks the complete position editor, study collections, branch tree, editable metadata and configurable analysis panel.  
  Reference: https://support.chess.com/en/articles/8583825-how-do-i-use-the-analysis-board
- Game Review presents accuracy, move categories, key moments, coach explanations and retry opportunities. CHECKMATE ARENA has a quick local report but not the full guided loop, and must continue labelling its custom engine result as approximate.  
  Reference: https://support.chess.com/en/articles/8584089-how-does-game-review-work
- Game Explorer offers move-frequency statistics, win/draw/loss distributions, selectable game databases and notable games. CHECKMATE ARENA's eighteen curated opening lines do not provide those dataset-backed statistics.  
  References: https://support.chess.com/en/articles/8615183-what-is-the-game-explorer and https://support.chess.com/en/articles/8708732-how-do-i-use-the-game-explorer
- Lessons are organised into learning paths and a lesson library, with interactive challenges. CHECKMATE ARENA currently has only short static explanations.  
  Reference: https://support.chess.com/en/articles/8609703-how-do-lessons-work-on-chess-com
- Advanced Stats groups results into opening, tactics, strategy and endgame patterns. CHECKMATE ARENA's local stats are currently much more limited.  
  Reference: https://support.chess.com/en/articles/15451190-how-do-i-use-advanced-stats

### Lichess workflows
Lichess lists an analysis board, studies, learn-from-mistakes, insights, puzzle modes, an opening explorer, tablebases, tournaments and eight variants among its product features. These are useful benchmarks for a local-first chess product. CHECKMATE ARENA should prioritise studies/variations, meaningful puzzles, a sourced opening explorer and replayable game insights before building social/community infrastructure.  
Reference: https://lichess.org/features

### What not to copy
- Do not use another service's private source code, logos, branding, proprietary piece art or copyrighted lessons.
- Do not invent master-game counts, opening win rates, player ratings or engine accuracy.
- Do not claim the bot labels are actual Elo measurements.
- Do not claim the quick local report is Stockfish output.

## 6. Prioritised release plan

### 0.21.x — Reliability and regression baseline
- Complete the current bug-fix pass.
- Expand tests to timer outcomes, archive restore, worker cancellation and bot undo.
- Test all eight variants' basic legality and game-end rules.
- Add browser-level tests for tap, drag, promotion, full-screen and mobile layouts.
- Keep PWA cache scope isolated and verify offline startup.

### 0.22 — Analysis Board 2.0
- Visual evaluation bar and configurable arrows.
- Position editor with FEN validation and castling/en-passant controls.
- Variation tree with branches and saveable annotations.
- Depth/time/MultiPV settings and persistent engine manager.
- Practice position against computer.

### 0.23 — Game Review 2.0
- Stockfish analysis per position with cache and cancellation.
- Evaluation graph linked to move navigation.
- Critical moments and tactical misses.
- Retry positions and compare alternate moves.
- Accuracy/quality formula clearly described and labelled approximate.

### 0.24 — Training Centre
- Licensed and validated multi-move puzzle set.
- Puzzle themes, rating progression, hints and explanations.
- Interactive lessons and endgame practice.
- Local progress and training recommendations.

### 0.25 — Opening and statistics
- Named, sourced opening database.
- Local game explorer and repertoire.
- Opening/phase/tactical statistics with sample sizes.
- PGN collection manager and bulk import/export.

### 0.26+ — Optional online architecture
- Separate backend specification and threat model.
- Accounts and friends only after data/privacy design.
- Server-authoritative rated games, clocks, reconnect and moderation.
- No online feature should be represented as live until a real backend exists.

## 7. Automated quality gates

The current regression suite should grow to cover:

### Rules
- Starting FEN, ordinary moves, illegal moves.
- Check, mate, stalemate and all draw types.
- Castling on both sides and after rights are lost.
- En passant availability and expiration.
- Promotion and all four promotion pieces.
- Repetition, fifty-move rule and insufficient material.
- PGN/FEN round-trip and custom starting positions.

### App state
- Clock tick and increment.
- Flag winner/draw adjudication and archive storage.
- Save/restore and archive replay.
- Bot undo while thinking and after a reply.
- New-game/discard confirmation.
- Stale worker responses after position changes.

### Variants
- Chess960 generation and castling rights.
- Crazyhouse capture/drop and illegal pawn drops.
- Three-check counter.
- Atomic king safety and explosions.
- King of the Hill victory.
- Antichess forced captures.
- Horde and Racing Kings terminal conditions.
- Promotion choices.

### Delivery/performance
- TypeScript/Vite production build.
- Engine asset size/hash checks.
- Service-worker root and sub-path deployment.
- Cache isolation and offline shell.
- Mobile layout, reduced-motion and keyboard accessibility.

## 8. Recommended engineering order

1. Finish P0 correctness and add tests before adding new screens.
2. Split the application state from the visual UI.
3. Centralise the Stockfish worker lifecycle and cache by FEN/settings.
4. Build the position editor and variation tree.
5. Replace the quick report with a clearly labelled, cached engine review.
6. Expand puzzles and lessons using validated licensed data.
7. Build a real opening explorer only after a dataset has been selected and its licence documented.
8. Build social/multiplayer only after a backend threat model and operational plan are ready.

The best next milestone is not an imitation of a large chess site. It is a smaller but dependable chess environment in which moves, clocks, engine results, archives and study data remain correct under ordinary and edge-case use.
