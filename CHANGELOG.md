## 0.28.0 — Analysis integrity, Clubs and critical-moment review

- Add Veyra Clubs with public discovery, creation, open/approval membership, member administration, role changes and owner-only closure.
- Harden club access with row-level security, invoker-safe public RPCs, private helper functions, membership quotas and rollback-tested membership approval.
- Correct Analysis Studio mate-score perspective conversion for either side to move.
- Use the shared UCI info parser in Analysis Studio; reject bounded scores and malformed principal variations.
- Keep MultiPV candidates at one common deepest search depth and version the analysis cache namespace.
- Load Lichess Opening Explorer and Syzygy tablebase independently so either source can succeed when the other is unavailable.
- Add a Game Review critical-moment navigator for the largest verified evaluation swings and correct the visible Stockfish Dev → Lite fallback label.
- Add regression coverage for score perspective, mate perspective, UCI bound rejection, MultiPV depth consistency, independent position data sources and critical-moment navigation.
- Refresh the README and add a detailed 0.28 product/technical gap audit.
- Keep PR #17 in draft until the latest CI run and real browser preview checks pass.

## 0.26.0 — Stockfish Dev worker and verified NNUE fallback

- Add a dedicated module Worker for the pinned Stockfish Dev build `dev-20261121-1c6f497a`.
- Load only the matching `nn-bddd9d57eb87.nnue` network through a same-origin Cloudflare Pages Function and verify its SHA-256 prefix before engine startup.
- Automatically fall back to the existing Stockfish 19 Lite worker if cross-origin isolation, Dev startup, NNUE download, or NNUE verification fails.
- Preserve the existing analysis depth and MultiPV UCI controls across the engine adapter.
- Keep the existing home page and main menu unchanged.

## 0.25.9 — Cloudflare isolation and deployment preparation

- Add Cloudflare Pages COOP/COEP response headers for cross-origin-isolated WebAssembly.
- Add a manual GitHub Actions deployment workflow using repository secrets; existing GitHub Pages deployment remains untouched.
- Add Cloudflare setup documentation and automated readiness checks.
- Display the browser's live cross-origin isolation status in Analysis Studio.
- Keep Stockfish 19 Lite active until the Lichess sf_dev worker and matching NNUE are validated on the new host.

## 0.25.8 — Analysis board workspace and theme expansion

- Add a vertical evaluation rail beside the analysis board.
- Add a Stockfish-backed evaluation graph that samples game history and converts engine scores to White's perspective.
- Present the move list in paired move-number rows with direct position navigation.
- Add PGN import alongside the existing FEN import and PGN export.
- Add shortcuts for attack-map visibility, best-move arrows, candidate arrows, and opening/tablebase lookup.
- Expand app background palettes to Aurora, Violet, Ember, and Sandstone with visual swatches.
- Clear stale game evaluation graphs whenever the position or game changes.
- Keep Stockfish 19 Lite active while documenting the cross-origin isolation requirement for the linked Stockfish dev build.
- Preserve the main menu layout.

## 0.25.7 — Lichess-inspired Analysis Studio and background themes

- Add analysis-board keyboard navigation, mouse-wheel move browsing, board flipping, best-move playback, and a shortcut reference.
- Add right-click arrow annotations and Shift-click square circles, with a clear-annotations action.
- Add opponent attack-square highlighting and optional MultiPV candidate arrows.
- Integrate the Lichess Masters Opening Explorer and Syzygy tablebase lookup for positions with seven or fewer pieces.
- Add five app background palettes independent of the chessboard square theme; saved themes now apply before the first render.
- Preserve the existing home-page layout.
- Keep Stockfish 19 Lite as the active local engine. The supplied Stockfish development WASM build is not enabled on GitHub Pages because its pthread/proxy-to-pthread build requires a cross-origin-isolated deployment; do not label the current engine as Stockfish 20.

## 0.25.6 — Live move feedback and training integration

- Add opt-in live move feedback powered by Stockfish 19 Lite, comparing evaluations before and after a human move at matching search depth.
- In bot games, defer the move review until the bot has replied so feedback analysis does not compete with the bot's search.
- Do not assign a move label when the engine search is incomplete or below the minimum depth.
- Connect Puzzle Rush and Endgame Lab to the Training Hub, including direct shortcuts from its overview.
- Fix Puzzle Rush queue wraparound and use a Fisher–Yates shuffle for its puzzle order.
- Correct the promotion lesson's SAN check marker and add automated legality checks for endgame solutions.
- Preserve the existing home page design.

## 0.25.1 — Platform integrity and query efficiency

- Add indexes for the 11 remaining unindexed foreign-key columns across Fair Play, daily puzzles, games, private rooms and tactical duels.
- Consolidate the two equivalent permissive game-read policies into one policy while preserving player access and accepted-friend live spectating.
- Add regression coverage for the migration's index inventory and access conditions.
- Verify the 2026–2027 daily puzzle schedule contains all 730 dates with no gaps; tournament check-in and withdrawal schema is already present.
- Keep leaked-password protection as an outstanding Auth dashboard setting; no account-wide Auth configuration was changed by this release.

## 0.23.7 — External archive import\n\n- Chess.com and Lichess archive sync now imports up to 50 valid PGN games directly into the local Veyra archive.\n- Imported games retain their source, source game identifier, player color, and result where available.\n- Re-sync deduplicates games by provider + external game identifier.\n- Archive filters can isolate external-platform games; local archive capacity is raised to 1,000 entries.\n- Cloud identity and real-time matchmaking remain backend-dependent and are not represented as enabled.\n\n## 0.23.4 — Archive search and personal opening insights

- Add search across archived game result, date and PGN move text.
- Add result and game-mode filters with a one-click reset.
- Add individual PGN downloads and a combined PGN archive export for the latest 20 local games.
- Derive a personal opening summary from saved PGN move sequences and the app's curated opening guide; clearly label its local sample and avoid fabricated database statistics.
- Refine navigation labels to use clearer product language: Study Guide, Analysis Desk and Game Archive.
- Keep online broadcast, matchmaking and server features out of the client until a real service is implemented.

## 0.23.3 — Comprehensive settings control centre

- Rebuild Settings Center with ten searchable categories: general, board, game, sound, engine/analysis, coach, accessibility, shortcuts, privacy/data and diagnostics.
- Add live high-contrast and keyboard-focus preferences, plus configurable move-sound volume and expanded text scaling.
- Add separate settings backup and full app-owned local-data backup/restore; restore validates the CHECKMATE ARENA storage-key namespace and excludes session tokens.
- Add targeted study-data clearing, full local app-data clearing, storage estimate and a diagnostics export that excludes account tokens.
- Document fixed engine capabilities and explicitly identify cloud sync, push notifications and online services that are not available in this client-only release.
- Add product smoke coverage for settings categories, backup safeguards and new preference fields.

## 0.23.2 — Account verification and primary identity

- Preserve Chess.com one-time verification challenges across reloads for up to 24 hours and bind each challenge to its linked username.
- Clear pending challenges after verification, account switching or unlinking; keep the public-profile and ownership-verification states distinct.
- Add a responsive primary-account selector when both Lichess OAuth and Chess.com profile ownership are verified.
- Persist the selected primary provider locally and automatically fall back to the remaining verified account when the primary connection is removed.
- Add product smoke tests for challenge persistence, expiry, username binding and primary-account selection.
- Clarify that the primary account is a local CHECKMATE ARENA identity preference, not a merged login or cloud-synced account.

# Changelog

## 0.23.1 — Product integration smoke checks

- Extend the automated test command to include product-level smoke checks for all ten navigation routes.
- Verify Lichess PKCE/session-storage safeguards and the read-only Chess.com public API integration.
- Verify the pinned Stockfish asset integrity checks remain present in the release pipeline.
- Keep the existing 0.24 roadmap as the single source of truth for the next ten workstreams and external infrastructure blockers.


## 0.23.0 — Website-ready navigation and external accounts

- Add browser-style persistent page tabs with dedicated Home, Play, Variants, Academy, Openings, Coach, Analysis, Records, Accounts and Settings routes.
- Move the variants catalogue and game archive/performance summary into their own screens.
- Synchronize navigation with the URL hash and browser Back/Forward history; primary navigation no longer jumps down the home page.
- Add a dedicated Accounts Center with Lichess OAuth 2.0 Authorization Code + PKCE identity verification.
- Keep Lichess access credentials in session storage and provide a disconnect/revocation action.
- Add Chess.com public profile and rating lookup through the read-only PubAPI, with an optional one-time profile-name ownership check.
- Clearly distinguish a public Chess.com profile lookup from verified ownership and explain API cache delays and read-only limits.
- Add responsive Accounts Center styling and separate security explanations for both integrations.
- Add a GitHub Pages build-and-deploy workflow that runs the regression suite before publishing.
- Bump the app and offline service-worker cache to 0.23.0 and document deployment and account-linking limitations.

# Changelog

## 0.20.0 — PWA deployment and release metadata

- Resolve service-worker registration from Vite's configured base path instead of hard-coding the site root.
- Make the PWA manifest start URL, scope and icon relative to the manifest location so sub-path deployments work.
- Scope the service worker to its registered application path and avoid intercepting requests belonging to sibling applications.
- Replace the previous cache during activation only when it belongs to CHECKMATE ARENA; unrelated caches on the same origin are preserved.
- Version the app-shell cache so updated deployments refresh the offline shell.
- Bring package and README version metadata into agreement.
- Correct the documented Stockfish.js Lite release to 19.0.1, which matches the pinned worker size and SHA-256 verification values.


## 0.21.0 — Gameplay reliability and regression protection

- Archive games that end on the clock; preserve which side flagged so replaying the archive does not accidentally reopen a finished timed game.
- Make the game status and archive outcome account for insufficient material on a flag.
- In computer games, undo the complete player/bot turn so the human can retry the position.
- Add an explicit underpromotion chooser to variant games (queen, rook, bishop or knight).
- Stop analysis workers when the position/game is replaced; add startup errors, message errors and timeouts for hints, position analysis and full-game review.
- Limit position analysis to a bounded search time and reduce repeated UI updates from MultiPV output.
- Reduce clock state updates from ten times per second to four times per second while calculating elapsed time from timestamps.
- Ask before replacing an unfinished game with a new game, clock change, imported PGN/FEN, puzzle or archived game.
- Keep PGN object URLs alive briefly after the download click to avoid premature revocation.
- Add automated regression checks for core chess.js rules and run them in GitHub Actions before the production build.
- Add a detailed product gap audit and acceptance criteria for the next milestones.


## 0.22.0 — Academy, Analysis Studio and settings

- Add an original four-stage Turkish chess academy with 29 structured lessons and locally saved progress.
- Add a searchable lesson library with 63 topic themes across tactics, strategy, attacks, openings, endgames and master-game study, based on publicly visible learning categories.
- Add a curated repertoire of 25 important openings with ECO code, legal main line, plans for both sides, typical mistakes and an interactive legal chess board.
- Add a local rule-based Coach that builds short study plans from skill level, learning target and available time. It does not claim to be a human or live AI coach.
- Add Analysis Studio with a legal position editor, piece placement/removal, side-to-move, castling and en-passant controls, validated FEN, PGN export, local position notes and saved engine variations.
- Add configurable Stockfish Lite depth, move time and MultiPV in the analysis studio.
- Add a central settings centre for typography, themes, board input, coordinates, legal-move highlights, sound, animations, default clock/colour, engine preferences, coach options and local data controls.
- Connect academy, openings, analysis and settings pages to the main navigation.
- Improve typography with Inter and Manrope, scalable text, mobile layouts and reduced-motion support.
- Add legal SAN sequence regression checks for the curated opening repertoire.

## 0.28.1 — Study, repertoire, tactics and bot behavior

- Analysis Studio PGN export now attaches saved position notes as PGN comments and preserves saved study branches in portable Veyra PGN comment directives. Invalid saved branch moves stop export rather than being silently truncated. These branch directives are Veyra extensions, not standard PGN RAV.
- Game Review adds an archive-wide personal opening repertoire summary: longest catalogue-prefix match, frequency, complete-line count and first observed deviation. A deviation is descriptive, not an engine verdict.
- Game Review coach cards add a basic attacked/undefended-square scan and show the stored engine continuation. The scan is explicitly heuristic and does not claim to prove a material win.
- Bot play now requests MultiPV candidates and applies bounded style preferences (center, tactical, aggressive, defensive and endgame cues) only among candidates within 55 cp of the engine's top candidate. Profiles are still one Stockfish engine with settings, not independently trained or Elo-calibrated opponents.
- Tactics Arena adds legal multi-move knight-fork (Nc7+ Ke7 Nxa8) and absolute-pin (Rxe7+ Kd8) exercises to its rotating daily tactic set.
- Added regression tests for PGN note/branch export, repertoire grouping, bot style candidate selection and the knight-fork line.
- Endgame Lab now has live Syzygy-guided KBNK sparring: White moves are tablebase-checked and Black's strongest reply is automatic while the forced win remains. Richer teaching stages and live browser verification remain open. The 730 calendar puzzles remain primarily one-move mates.
- Live online, club and physical-device mobile acceptance tests remain deployment/manual verification gates.

- Endgame Lab's bishop-and-knight lesson now validates each White move against the Lichess Syzygy tablebase and automatically plays Black's strongest tablebase reply while White retains a forced win. If the move loses the tablebase win or the API is unavailable, the board remains at the prior position and explains the issue.

- Expanded the bot roster to 50 distinct profiles with additional style labels; style-aware candidate selection now includes specialized cues such as fianchetto, knight outposts, pawn storms, rook activity, queen exchanges and long castling. All profiles still share one Stockfish engine and their displayed ratings are not measured Elo.
- Added an absolute-pin queen-winning tactic (Rxe7+ followed by Kd8) to the multi-move Tactics Arena pool, with a legal-line regression test.


## 0.29.0 development — Analysis Studio safeguards and Game Review 5.0

- Harden shared touch drag input so a missing synthetic click after a drag cannot suppress the next touch gesture, including a tap on an empty square.
- Analysis Studio now discards a Cloud Eval response if its request was aborted after the response body arrived, and rejects a result whose FEN does not match the requested position.
- Game Review retry mode now asks the user to choose queen, rook, bishop or knight when a pawn reaches the last rank. The same promotion flow is supported by tap and drag input instead of silently forcing a queen.
- Added regression checks for stale Cloud Eval responses, touch click-suppression recovery and all four retry promotion choices.
- Latest verified CI for implementation commit `f31ecd81cd1f4752f8e5a07cc1c3b3781178bb4c`: **253/253 tests passed and the production build succeeded**.
- Physical Android/iOS testing, two-profile online acceptance, OAuth, live Lichess Board API and deployed Stockfish Dev/NNUE verification remain open; the acceptance plan documents a 30-minute device run.
