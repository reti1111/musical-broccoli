# Veyra Chess 0.27.2 — Stockfish 20 Dev identification

## Clarified
- The existing automatic engine mode already loads Lichess `sf_dev` build `dev-20261121-1c6f497a`, based on the Stockfish 20 development cycle, with its matching `nn-bddd9d57eb87.nnue` network.
- Analysis Studio now labels this engine explicitly as **Stockfish 20 Dev** and identifies the exact build date/hash. It is a development build, not a claim that a final stable Stockfish 20 release has shipped.
- The automatic fallback remains Stockfish 19 Lite; existing Lite single-thread, Lite multi-thread and ASM-JS choices are unchanged.

## Validation
- Added a regression assertion for the visible model label and pinned development build identifier.
- Browser-level performance and engine-start verification still depend on a deployed preview with COOP/COEP headers.

---

# Veyra Chess 0.27.1 — Expanded Stockfish engine choices

## Added
- Analysis Studio now offers four selectable engine modes: automatic Stockfish Dev with Lite fallback, Stockfish 19 Lite single-threaded, Stockfish 19 Lite multi-threaded, and Stockfish 19 ASM-JS compatibility.
- The Lite multi-threaded and ASM-JS assets are fetched from the pinned Stockfish.js v19.0.2 release during asset preparation, not added to the initial application bundle.
- Added analysis-local thread-count and Hash memory controls. Multi-thread options are disabled when the browser cannot provide cross-origin isolation.
- Thread and Hash settings are included in analysis cache keys and automatic-analysis refresh dependencies.

## Compatibility and performance
- The multi-threaded Lite build uses the existing COOP/COEP isolation headers. If isolation is unavailable, the worker safely falls back to the single-threaded Lite engine.
- ASM-JS is a compatibility fallback for environments where WebAssembly support is unavailable or unreliable; it is slower and is not the recommended default.
- The approximately 94 MB Stockfish 19 Full build is intentionally not bundled or downloaded automatically to avoid imposing a large download on every user. The default remains automatic Dev/Lite selection.

## Validation
- The previous CI run exposed two stale source assertions after cache-key and worker-loader refactors. Both assertions have been updated.
- A fresh full regression run and TypeScript production build are still required for the latest commit.
- Real browser checks of the multi-threaded engine and ASM-JS mode remain outstanding.

---

# Veyra Chess 0.27.1 — Analysis Studio and preview engine reliability

## Added
- Lichess-style vertical evaluation rail beside the analysis board.
- Clickable evaluation graph that jumps to the nearest sampled game position.
- J/K, Home/End, 0/$, Z and Shift+Space analysis shortcuts.
- Native desktop drag-and-drop moves on the analysis board, including promotion choice.
- Analysis-only engine selector: automatic Stockfish Dev with Lite fallback, or Stockfish 19 Lite directly.
- Engine depth, duration, MultiPV, evaluation bar and engine-arrow preferences are now controlled inside Analysis Studio, not the global Settings page.
- Vercel preview configuration with COOP/COEP headers and a pinned NNUE proxy, so Stockfish Dev can be tested without relying on Cloudflare Pages.

## Fixed
- Analysis and graph workers no longer time out before the Stockfish Dev initialization / NNUE fallback window has elapsed.
- Engine selection is included in analysis cache keys and automatic-analysis refresh behavior.
- Analysis board width remains stable when the evaluation rail is hidden.

## Verification
- Automated regression tests and production build are running on the feature branch.
- Vercel preview still needs deployment and browser verification; no live Lichess OAuth or match is claimed as tested.

---


## Added

- Reorganized the main navigation into Oyna, Öğren, Analiz, Topluluk and Hesap groups.
- Added a dedicated Hesap bağlantıları page to the main navigation and home menu.
- Added four original board palettes: Turnuva, Karbon, Buz and Gül. Existing palettes remain available.
- Expanded the piece appearance selector to six glyph treatments: Classic, Minimal, Neo, Merida, Pixel and Alpha. These are font/glyph treatments, not bundled third-party SVG artwork.
- Added a server selector to Çevrim içi satranç:
  - **Veyra Arena:** existing anonymous guest matchmaking on Veyra's own Supabase-backed server. No registered Veyra account, email or password is required. Supabase still creates a temporary anonymous technical session.
  - **Lichess server:** a connected Lichess account can create a seek and play the resulting game on Lichess through the official Board API.
- Lichess OAuth now requests the `board:play` permission. Existing connections may need to be re-authorized with the new permission.
- Lichess Board API mode includes live event/game NDJSON streams, legal move selection, promotion choice, clocks, resignation and a link to the Lichess game.
- While a Lichess game is active, Veyra blocks navigation to its own analysis/help pages across tabs and can reconnect to the active game after a page refresh. The account page remains accessible for reauthorization. This is a fair-play safeguard, not a complete anti-cheat system.
- Analysis Studio now offers Lichess Cloud Eval for cached positions, with cloud principal variations that can be previewed on the analysis board.
- Opening Explorer can switch between the Masters database and rated Lichess games (Blitz/Rapid/Classical, rating bands 1600–2500), using the linked Lichess token for the latter.
- Added optional Google, GitHub and Discord identity linking to the Veyra account. These are Veyra sign-in identities, not chess-server integrations.
- External Lichess and Chess.com game imports are routed into the Veyra local archive with provider IDs used for duplicate checks.

## Important platform limits

- Lichess Board API quick pairing supports Rapid, Classical and Correspondence time controls. This first UI exposes 10+0 and 15+10 Rapid only.
- Lichess prohibits engine assistance and outside help during normal-account Board API games. The Lichess play view deliberately contains no engine, hint, move recommendation or auto-move controls.
- Chess.com PubAPI is read-only. It can provide public profile/game data, but it does not let Veyra submit moves or play games on Chess.com's servers.
- Google, GitHub and Discord identity linking requires each provider to be configured under Supabase Authentication → Providers. Supabase manual identity linking (currently beta) must also be enabled. The final remaining sign-in identity cannot be unlinked.
- The four added board palettes are original Veyra palettes, not copied Chess.com assets. Piece presets are Unicode glyph/font styles; fully bespoke local SVG piece artwork is a separate future task.
- The menu is inspired by common chess-portal navigation patterns, but does not reuse Chess.com logos, exact UI artwork, sound effects, piece designs or proprietary palette assets.

## Verification status

- Source changes are committed on branch `feature/lichess-board-play-and-board-themes`.
- Lichess Cloud Eval is a cache lookup, not a replacement for local Stockfish. A 404 means the position is not cached.
- Lichess rated-game Opening Explorer requires a valid linked Lichess token; Masters remains available without a linked account.
- GitHub Actions regression tests and the production build pass on the current feature branch. Browser-based OAuth callbacks, a real Lichess live game, and Supabase social-provider configuration still require interactive verification.
- Social provider readiness depends on the Supabase dashboard configuration described above.

## Validation additions
- Added focused regression coverage for Lichess Board API authorization, seek/event stream ordering, legal move submission, reconnect persistence and fair-play navigation guards.
- Repository CI now runs the regression suite and production build on pull requests and pushes to `main`.

## 0.27.2 — Analysis correctness and UI consistency
- Centralized move-loss calculation for Game Review: the post-move UCI score is converted back to the mover's perspective before centipawn loss is calculated.
- Added regression coverage for positive/negative scores, zero-loss positions, mate-scale clamping and invalid engine values.
- Corrected the Analysis Studio footer to display the package release version (0.27.2).
- Automated CI verifies the Analysis Studio release label; browser-level engine runtime verification remains a separate deployment check.
- Game Review now uses the same managed Stockfish 20 Dev → Stockfish 19 Lite fallback worker as Analysis Studio instead of bypassing it with a separate Lite-only worker. The analysis depth and move-review flow remain unchanged.
- Added a regression check to prevent Game Review from silently reverting to a direct Lite-only worker.
- Tightened Brilliant classification: a pawn offer by itself no longer qualifies; the played move must be the engine's top move, preserve evaluation within 15 cp, and the opponent's principal variation must actually accept a non-pawn piece sacrifice.
- Game Review now runs Stockfish MultiPV 3 for each analyzed position, stores up to three same-depth candidate moves with their side-to-move scores and SAN principal variations, and displays them in a dedicated comparison panel.
- MultiPV UCI parsing is rank-aware: only rank 1 updates the primary evaluation used for move-loss classification, preventing alternative lines from corrupting the played-move score comparison.
- Bumped the Game Review analysis cache namespace so reports created before candidate-line support are recomputed rather than rendered without the new data.
- Updated regression tests for the shared Dev-to-Lite worker and added UCI MultiPV parser / candidate comparison coverage.


# Veyra Chess 0.28.0 — Clubs and Game Review tactical verification

## Clubs
- Added a dedicated Clubs page under the existing Community navigation group without changing the primary menu structure.
- Players can create clubs, choose open or approval-based membership, discover and search clubs, request membership, inspect members, and approve or decline requests as owner/admin.
- Added server-side membership limits, row-level policies, invoker-safe public RPCs, and isolated private helper functions. Anonymous users can only act as themselves; browser clients cannot bypass club membership rules.
- Guest memberships remain tied to the current anonymous Supabase identity; the UI warns that clearing browser data can lose access until a permanent identity is linked.

## Game Review 2.2
- Extended tactical motif detection with conservative slider-ray pin and skewer recognition.
- Pin/skewer labels require a legal engine candidate move and two enemy targets on an unobstructed ray; blocked lines are rejected.
- Kept mate, check, promotion, fork and ordinary capture categories distinct. A capture alone is not presented as a material win.
- Added regression cases for pins, skewers and blocked rays.

# Veyra Chess 0.28.0 — Analysis Studio and Game Review 2.3

## Analysis Studio corrections
- Engine analysis, candidate PV replay, evaluation perspective, saved variations, notes and copied FEN now use the displayed board position, including historical move navigation and variation previews.
- Historical positions and side variations can be analyzed directly instead of silently using the live game position.
- Engine candidates are cleared when the displayed FEN changes, preventing arrows and PVs from a previous position from remaining on the board.
- Opening Explorer, Syzygy and Cloud Eval requests are cancelled when the selected position changes, preventing stale network responses from appearing on a different position.
- The FEN helper now copies the displayed position rather than always copying the live game FEN.

## Game Review 2.3
- The interactive review board now displays the position before the selected move. Gold arrows show Stockfish's best move; blue arrows show the move actually played.
- Tactical target squares for forks, pins, skewers, checks, captures and promotions are returned by the motif detector and highlighted on the board.
- Replaced the heuristic percentage presented as a quality score with actual average centipawn loss (ACPL), reported overall and separately for White and Black.
- Added per-phase ACPL summaries for opening, middlegame and endgame. Phase classification is an estimate based on remaining material and ply.
- The evaluation graph is now clickable and keyboard navigable, selecting the corresponding move and updating the analysis board.
- Ordinary captures are explicitly not marked as forcing tactical motifs unless a separate forcing pattern is found.

## Club security hardening
- Removed direct INSERT, UPDATE and DELETE privileges on club tables from browser roles. All club mutations now pass through narrow RPC endpoints.
- Kept public RPCs SECURITY INVOKER; private helpers perform only narrowly scoped writes after checking auth.uid().
- Added transaction-scoped advisory locks for user and club quota checks to prevent concurrent requests from exceeding the 5-created-club, 20-membership and 200-active-member limits.
- Added rollback-only database smoke checks after applying the RPC-only migration.

## Coach and daily puzzle reliability
- Veyra Coach now uses the shared Stockfish Dev → Lite fallback worker and the shared bounded-score UCI parser, instead of bypassing the engine manager with a separate Lite-only worker.
- Removed speech input/output controls; the coach remains text-first. The interface explicitly discloses that its chat replies are local rule-based guidance, not a connected generative AI service.
- Today's daily puzzle metadata is now loaded from the Supabase calendar snapshot and matched to the local answer record by puzzle ID, preventing the UI from silently showing a different puzzle than the server validates.

- Follow-up club hardening moves pg_catalog ahead of public in every privileged helper search path, revokes direct execution of advisory-lock helpers, and serializes admin changes, leave and closure with the same per-club lock.


# Veyra 0.28.1 — Analysis integrity and critical-moment navigation

## Analysis Studio
- Replaced the duplicated UCI parser with the shared rank-aware parser; bounded `lowerbound` / `upperbound` scores and malformed PV lines are ignored.
- Candidate lines now come only from the same deepest completed MultiPV iteration; a new deeper iteration clears lower-depth candidates so the UI never mixes depths.
- Fixed mate-score perspective conversion for White and Black to move; centipawn and mate signs now use shared tested conversion helpers.
- Bumped the Analysis Studio cache namespace so reports created by the older candidate parser are not reused.
- Opening Explorer and Syzygy requests now settle independently. A missing explorer response no longer prevents a valid tablebase result from appearing, and vice versa.

## Game Review
- Fixed the TypeScript contract for tactical target squares used by the review board.
- Corrected the engine selector label to Stockfish 20 Dev → Stockfish 19 Lite fallback.
- Added a critical-moment navigator showing up to eight largest verified evaluation losses (≥80 cp), ordered by severity and linked to the corresponding pre-move board position. The panel explicitly labels this threshold as a review aid, not a definitive game-outcome judgment.

## Validation
- Added tests for score perspective, mate perspective, UCI bound rejection, MultiPV depth consistency, independent explorer/tablebase handling and critical-moment navigation.
- Build and full CI status are pending on the latest feature-branch head.
