# VEYRA CHESS

**Current development release: 0.28.0**  
**Stack:** React 19 · TypeScript · Vite 7 · chess.js · chessops · Supabase

Veyra Chess is a local-first chess application with browser-based play, computer opponents, an interactive analysis studio, engine-backed game review, training tools, and optional online/community services. Standard local chess, study and analysis remain usable without creating a Veyra account. Online features use Supabase sessions; guest play creates a temporary anonymous technical identity.

## Current feature map

### Play
- Standard chess with legal move validation, check, checkmate, stalemate, draw rules and promotion.
- Click/tap and desktop drag-and-drop, move history, undo, board rotation, full-screen play and configurable clocks.
- Fifty named bot presets. They share Stockfish 19 Lite with different skill/time settings; displayed rating bands are approximate difficulty labels, not measured Elo or fifty independent chess personalities.
- Eight local two-player variants: Chess960, Crazyhouse, King of the Hill, Three-check, Atomic, Antichess, Horde and Racing Kings. Stockfish bot support is for standard chess, not these variants.
- Local archive, PGN import/export, FEN copy, replay and personal statistics.

### Analysis Studio
- Lichess-inspired analysis board with legal move input, native desktop drag-and-drop, promotion, board annotations, move navigation and keyboard shortcuts.
- Engine selection and settings live inside Analysis Studio, not the global Settings page.
- Automatic Stockfish 20 Dev (dev-20261121-1c6f497a, a pinned development build) with Stockfish 19 Lite fallback; optional Lite single-thread, Lite multi-thread and ASM-JS compatibility modes.
- Depth, move time, MultiPV, threads, Hash memory, evaluation bar, engine arrows and automatic analysis controls.
- Same-depth MultiPV candidate lines, replayable variations, saved study branches and position-specific notes.
- PGN/FEN import/export and a position editor.
- Clickable game evaluation graph. Historical positions and saved-variation positions can be analyzed without silently switching back to the live board.
- Lichess Cloud Eval for cached positions, Masters/Lichess Opening Explorer, and Syzygy tablebase lookups for standard positions with seven or fewer pieces.
- Explorer and tablebase requests are independent: a failure in one data source does not hide a successful result from the other.

### Game Review
- Dedicated Stockfish review using the same managed Stockfish 20 Dev → Stockfish 19 Lite fallback worker.
- Three same-depth candidate lines (MultiPV 3), best-move and played-move board arrows, tactical target-square highlights, and interactive evaluation graph.
- ACPL (average centipawn loss) overall and separately for White and Black; phase summaries are explicitly approximate.
- Move classifications, conservative Brilliant-sacrifice validation, fork/pin/skewer/check/promotion recognition, guided retry and a critical-moment navigator for the largest verified evaluation swings.
- Review engine strength and interface controls are inside Game Review. Analysis settings remain inside Analysis Studio.
- The report is engine-generated. Tactical explanations are rule-based summaries, not a claim that a generative AI coach has evaluated every strategic nuance.

### Learning and training
- Four original Turkish learning paths, 57 lessons, 63 searchable topic themes, opening repertoire and 25 gambit studies.
- Daily puzzle calendar for 2026–2027: 730 legal, validated mate-in-one positions. The current bank has two main themes (queen mate and rook mate); it is not yet a broad multi-move tactical database.
- Tactical arena with fork, pin and rook-file pin exercises, plus a separate interactive multi-move Tactics Lab with legal SAN-line validation, Puzzle Rush, weekly training and personal mistake puzzles generated from completed Game Reviews.
- Interactive master-game study library with replay controls, annotated critical moments, local bookmarks, per-game notes and PGN export; the initial collection includes Morphy's Opera Game and Anderssen's Immortal Game.
- Player Center performance expansion: separate White/Black results and the most frequent opening tags/prefixes derived from local PGNs. Missing metadata is not inferred; these are archive summaries, not engine accuracy or Elo estimates.
- Study Center includes a dedicated master-game tab; the existing 25-opening repertoire, personal notes/favorites and Analysis Studio's Masters/Lichess Explorer remain in place.
- The Endgame Lab includes introductory lessons and a Syzygy-guided bishop-and-knight-versus-king sparring mode. The KBNK board highlights the nearest correct-colour mating corner, identifies the current technique stage and explains the king-driving plan. It remains an interactive practice aid, not a full narrated course with every theoretical position.
- Veyra Coach provides local rule-based chess guidance. It is text-only and does not claim to be connected to a generative AI service.

### Online and community
- Veyra Arena guest matchmaking and live unrated games through Supabase-backed services.
- Friend/private rooms, online game history, draw offers, resignations, reconnect/resynchronization, spectator and social features.
- Optional Lichess Board API play through a linked Lichess account. Lichess live games enforce a fair-play navigation guard; engine assistance and hints are not exposed during those games.
- Chess.com PubAPI is read-only; it cannot host Veyra-submitted live moves.
- Clubs: discover and create public clubs, open or approval-based membership, member lists, approval/decline, admin assignment, leave and owner-only closure. Server-side limits and row-level security are enforced by Supabase.
- Tournaments and community pages are integrated into the existing navigation.

### Settings, accessibility and mobile
- Searchable settings for board and piece appearance, clocks, premoves, auto-queen, sound, accessibility, analysis preferences, privacy, backup/restore and diagnostics.
- Responsive desktop/mobile layout and installable PWA shell.
- Local preferences and local game archive remain on the current browser/device unless a specific online service stores the relevant data.

## Engine and performance notes
- The default analysis path attempts the pinned Stockfish Dev build only when cross-origin isolation is available and its matching NNUE network passes checksum verification; otherwise it falls back to Stockfish 19 Lite.
- The Dev build is a development snapshot, not a claim that a final stable Stockfish 20 release is installed.
- The full approximately 94 MB Stockfish Full build is intentionally not downloaded automatically. Lite multi-threading needs COOP/COEP cross-origin isolation; otherwise the worker falls back to single-thread Lite.
- Analysis and Game Review are CPU-intensive. Depth, duration, thread count, Hash size and device capability affect speed and responsiveness.
- Analysis Studio and Game Review select conservative initial thread, Hash, depth, duration and MultiPV settings from browser hardware hints; users can raise them manually. Browser memory hints are approximate, not a physical RAM reading.
- Engine score and mate signs are converted to White's perspective in the Analysis Studio; Game Review move-loss calculations use the mover's perspective. UCI lowerbound/upperbound scores are not accepted as final candidate evaluations.

## Data, privacy and security
- Local games, notes, saved analysis branches and imported archives are stored in browser storage on the current device.
- Online features use Supabase Auth and server functions. Guest access uses an anonymous Supabase session; clearing browser data can remove access to that temporary identity.
- Club tables use row-level security. Authenticated clients receive only RLS-filtered club table access; the anonymous role has no direct club-table privileges. Public RPCs run as invoker and narrow private helpers enforce membership and quota checks.
- Lichess OAuth tokens are held in session storage for the current tab. Reauthorization may be needed when the requested API scopes change.
- No Chess.com or Lichess password is requested by Veyra.

## Build, tests and deployment

~~~bash
npm install
npm test
npm run build
npm run dev
~~~

GitHub Actions runs the regression suite and production build. The production GitHub Pages workflow is tied to pushes to main; feature-branch work is not live on the production site until reviewed and merged. The current 0.28 development work is tracked in [PR #17](https://github.com/reti1111/musical-broccoli/pull/17), which remains draft until preview and interactive checks are complete.

A Vercel preview still requires the repository to be connected to the Vercel team. Until that is configured and a deployment reaches READY, no preview URL or browser-level engine runtime test is claimed. Automated tests and a successful build do not replace manual browser checks of OAuth, live Lichess games, mobile layout and cross-origin isolation.

## Known gaps and next priorities
1. Complete preview deployment and browser verification for Stockfish Dev/NNUE, Clubs, Lichess OAuth and live Board API reconnection.
2. Expand the daily puzzle bank beyond mate-in-one and add a genuinely multi-move tactical solver with diverse themes.
3. Expand the KBNK lesson with additional staged positions and a guided move-by-move course; the current correct-corner overlay and stage guidance are an initial teaching layer.
4. Add arbitrary external RAV-tree import, richer PGN NAG/annotation export and a dedicated analysis-to-bot continuation workflow.
5. Keep improving tactical explanations with engine-validated variations rather than pattern-only labels.

See [the 0.28 product gap audit](docs/PRODUCT_GAP_AUDIT_0.28.md), [the research-backed roadmap](docs/ROADMAP_RESEARCH_2027-01-01.md), [Tactics 2.0 import guide](docs/TACTICS_2_0_IMPORT.md), [Human Opponents research](docs/HUMAN_OPPONENTS_RESEARCH.md), and [Performance Lab guide](docs/PERFORMANCE_LAB.md) for engineering details and release gates.

## Third-party engine licenses
Stockfish and chessops are GPL-licensed components. Preserve the relevant license texts and notices in THIRD_PARTY_NOTICES.md and the bundled engine asset directory when redistributing Veyra Chess.


## 0.29 training expansion (development branch)

- Added a separate multi-move tactical curriculum for knight forks, absolute pins and rook-file tactics. The player enters the expected legal move; the opponent's published defensive reply is applied from the curated line. Every line is checked by automated chess.js tests.
- Added an interactive study library for two historical master games, including replay navigation, annotated checkpoints, local saved-game bookmarks, personal notes and PGN export. The PGNs are validated by regression tests before release.
- Expanded Player Center with color-split results and archive-derived opening frequency. Statistics are explicitly limited to the local PGN archive and never presented as engine accuracy or a measured rating.
- Added an additional king-and-pawn endgame lesson. Existing 25-opening study repertoire, live Analysis Studio Masters/Lichess Explorer, local study notes and KBNK tablebase-guided sparring are preserved.
- This is still a draft feature increment. Automated CI and browser-level interaction must pass before the PR can be considered ready; the Vercel preview and physical-device checks remain separate release gates.
