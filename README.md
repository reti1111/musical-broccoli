# VEYRA CHESS

**Current version: 0.25.5**

VEYRA CHESS is a responsive chess web app built with React, TypeScript, Vite, chess.js and chessops. Standard games, variant games, computer play and analysis run locally in the browser. No account is required for local use.

## Current features

### Play
- Legal standard chess with check, checkmate, stalemate, draw detection and pawn promotion.
- Click/tap and drag-and-drop moves, move history, undo, board rotation and full-screen play.
- Local two-player games and computer games with 50 selectable bot profiles.
- Stockfish 19 Lite single-threaded WebAssembly in a dedicated Worker for standard-chess computer moves.
- Time controls: unlimited, 1+0, 3+2, 5+3, 10+0 and 15+10, with pause/resume and flag-fall handling.
- Eight local two-player variants: Chess960, Crazyhouse, King of the Hill, Three-check, Atomic, Antichess, Horde and Racing Kings.

### Review and study
- PGN import/export and FEN import/copy.
- Local save/restore and an archive of the latest 20 completed games.
- Move-by-move archive review with first/previous/next/last navigation.
- Quick in-game review using the lightweight local search engine, with approximate move-quality labels and an evaluation trend. This is a fast preview, not the dedicated Stockfish report.
- Dedicated Game Review analyzes every played position with Stockfish 19 Lite, compares the played move with the engine's best move, shows principal variations and a move-by-move evaluation graph, and offers guided move retries. Long reviews can be cancelled and resumed from the last completed ply when the PGN and depth are unchanged.
- Position analysis using Stockfish 19 Lite, with up to three candidate lines, evaluation, depth, node count and principal variations. Analysis Studio also supports optional automatic re-analysis after a position or engine-setting change.
- Stockfish-powered move hints for local study and computer-play modes.
- A 730-day 2026–2027 daily mate-in-one calendar with validated unique positions, local progress and streak tracking; a multi-move tactical arena with guided opponent replies; personal mistake puzzles generated from completed Stockfish reviews; and tactical duel features for signed-in players.
- Three board themes, optional move sounds, captured-piece trays and local performance summaries.

### Accessibility and mobile
- Responsive desktop and mobile layout.
- Keyboard shortcuts: N starts a new game, U undoes a move, F flips the board, H requests a hint and Space pauses/resumes a timed game. Shortcuts are ignored while typing in form fields.
- Installable PWA with an offline app shell after the first successful online visit.
- The service worker follows Vite's configured base path and only removes older Veyra Chess caches; unrelated origin caches are left untouched.

### Reliability and regression checks
- Clock-fall results are saved in the local archive and retain their finished state when replayed.
- Computer-game undo reverses the last complete human/bot turn.
- Variant pawn promotion offers queen, rook, bishop and knight.
- Analysis workers have cancellation, error handling and bounded timeouts.
- The automated core-rules suite runs with `npm test`; GitHub Actions runs it before the production build.
- Destructive game changes request confirmation when an unfinished game contains moves.

### Academy, Analysis Studio and settings
- Four original Turkish learning paths with 29 lessons and locally stored completion progress.
- Searchable lesson library with 63 topic themes inspired by the publicly listed learning categories of major chess-learning platforms; lesson explanations are original.
- Curated 25-opening repertoire with ECO labels, legal main lines, strategic plans and an interactive chess board. The Opening Explorer can query Lichess Masters game statistics for a FEN and compare them with a clearly labelled personal-archive sample.
- A transparent, offline rule-based Coach with study-plan generation.
- Position editor, FEN validation, Stockfish analysis settings, saved variations and local position notes.
- Expanded settings control centre with searchable categories for typography, board and pieces, gameplay and clocks, sound volume, Stockfish, Coach, accessibility, keyboard shortcuts, privacy, complete local backup/restore and diagnostics. Preferences are stored locally; supported settings apply immediately.

### Navigation, archive and variants (0.23.0)
- Browser-history-aware page routes keep the game, variants, learning, analysis, records, linked accounts and settings in separate screens.
- The variants catalogue and the archive/performance dashboard each have their own page rather than relying on anchors within the home page.

### External account connections (0.23.2)
- Lichess account linking uses the public OAuth 2.0 Authorization Code + PKCE flow and checks the authenticated account through the official account endpoint.
- Lichess access tokens are kept in the current browser tab's session storage; unlinking requests token revocation.
- Chess.com profiles and public ratings are read through the official read-only PubAPI.
- Chess.com account ownership can be checked with a one-time code in the public profile name field; the pending code is saved for up to 24 hours and tied to the exact linked username so a page refresh does not lose the verification flow.
- The verification screen distinguishes a public profile from verified ownership, explains the PubAPI cache delay (up to 12 hours), and clears the pending challenge after success or unlinking.
- When both Lichess and Chess.com ownership are verified, choose either provider as the VEYRA CHESS primary identity. The choice is stored locally and does not merge external accounts or sync games.
- The primary-account selector appears when both providers are connected and Chess.com ownership is verified. It controls Veyra's local profile priority; it does not merge the external accounts.
- Veyra Platform Bridge automatically checks both linked Lichess and ownership-verified Chess.com archives when the Accounts screen is opened, then rechecks at 12-hour intervals while that screen is open. Requests are sequential and limited to 50 recent PGN games per provider per sync.
- Imported games are saved into the local Veyra archive, tagged with their source provider, and deduplicated by the external game ID. The archive remains on this browser/device; this is not cloud synchronization.
- Chess.com requests use a JSONP fallback where browser CORS blocks normal JSON requests. Lichess requests respect sequential access and report rate-limit errors for retry.
- No Chess.com password, Lichess password, or Chess.com session is requested. A public Chess.com profile lookup alone is not treated as proof of ownership.

## Computer opponents and strength labels

The 50 bot profiles are presets that configure the same Stockfish Lite engine with different Skill Level and search-time settings. Their displayed rating bands are approximate difficulty labels, not measured Elo ratings and not separate trained chess personalities. The engine validates moves; the app checks the returned UCI move with chess.js before applying it.

## Engine and analysis limitations

- Stockfish is used for standard-chess computer moves, hints and single-position analysis.
- The full-game review report uses a separate, deliberately fast local search engine. Its centipawn loss estimates and labels are approximate; use the dedicated Stockfish analysis board for deeper position analysis.
- Variant modes are local two-player games in this release; Stockfish bot play is for standard chess.
- The Lite Stockfish build is single-threaded. Search depth and elapsed time depend on the device.
- Local games and imported external archives are stored in the browser on the current device. There is no VEYRA CHESS cloud account, cross-device sync or Veyra online matchmaking in this client-only release. Chess.com PubAPI is read-only; the bridge cannot submit moves to Chess.com. Lichess offers separate Board API capabilities, but those require appropriate OAuth scopes, a secure server-side integration and strict fair-play compliance; no engine assistance is integrated into external Lichess games.

## Publish VEYRA CHESS as a website

A GitHub Actions workflow in `.github/workflows/deploy.yml` builds and publishes the production site to GitHub Pages whenever changes are pushed to `main`. It runs the regression tests before deployment and builds with the repository sub-path `/musical-broccoli/`.

One-time GitHub setup:
1. Open this repository's **Settings → Pages**.
2. Under **Build and deployment**, set **Source** to **GitHub Actions**.
3. Open **Actions** and check the **Build and deploy VEYRA CHESS** workflow.

The expected project-site address is:

`https://reti1111.github.io/musical-broccoli/`

The address becomes live only after GitHub Pages is enabled and the deployment workflow succeeds. For a custom domain or a different host, configure the Vite base path to match the deployment path.

## Install / run in StackBlitz or locally

Install dependencies and start the Vite development server:

~~~bash
npm install
npm run dev
~~~

Run the chess-rule, academy-data, navigation, account-flow and engine-integrity smoke suites with:

~~~bash
npm test
~~~

Create a production build:

~~~bash
npm run build
~~~

The production build prepares the pinned Stockfish Lite assets and verifies their expected sizes and SHA-256 hashes before Vite creates the output. For a non-root deployment, configure Vite's base path; the service worker and web app manifest resolve their resources relative to that path.

## Stockfish and third-party licenses

The bundled Stockfish.js Lite engine and chessops are GPL-licensed components. Their applicable license and source notices are documented in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Keep these notices and the included engine license files with redistributed builds.

## Product scope

Online friend matches, matchmaking, ranked play, clubs and tournaments require a secure backend, server-side move validation, account/session handling and moderation. They are not simulated in this client-only build. The interface is an original chess product and does not use Chess.com's private code, trademarks or proprietary artwork.


### Game archive improvements (0.23.4)
- Search the latest 20 local archived games by result, date or PGN move text.
- Filter by win/loss/draw and computer/local mode.
- Export one game or the full local archive as PGN for portability.
- Show a personal opening summary by matching archived PGN move prefixes against the curated opening guide; it does not claim master-game statistics.

## Next development cycle (0.24)

The verified workstreams, release gates, external-service prerequisites, and ASHINA 8.8.8 archive review are documented in [docs/ROADMAP_0.24.md](docs/ROADMAP_0.24.md). The roadmap distinguishes browser-only work from online-play and cloud features that require a backend.

## Detailed product review

See [docs/PRODUCT_GAP_AUDIT_0.21.md](docs/PRODUCT_GAP_AUDIT_0.21.md) for the current feature inventory, verified gaps, optimization priorities, release acceptance criteria and the research references used for comparison.


### Automatic external archive sync (0.24.0)
- Sync both connected providers independently; Chess.com is included only after profile ownership verification.
- Automatically check on entry to the Accounts page, retry when the page becomes visible, and recheck every 12 hours while the page remains open.
- Store per-account sync timestamps locally and deduplicate imported games by provider plus external game ID.
- Import up to 50 recent PGNs per provider in a sequential request flow; users can still trigger a manual sync.
- Automatic checks do not run while the browser is closed and do not provide cloud backup.

### Online play — infrastructure prerequisite
Real-time Veyra matches need a backend for identity, matchmaking, server-authoritative legal moves, clocks, reconnection and abuse controls. GitHub Pages is static hosting and cannot provide that server. Chess.com PubAPI does not permit submitting moves, so a Veyra match cannot directly use Chess.com players or games. The Lichess Board API is a separate integration with its own authorization and fair-play restrictions. Online matchmaking is not advertised as available until the backend is configured and tested with two independent browsers.


### Additional competitive and training systems (0.25.5)
- Daily puzzle progress can be stored locally and, where the account-backed daily-puzzle service is enabled, recorded against the signed-in profile.
- The tactical arena includes multi-move combinations with automatic opponent replies; the current curated set is intentionally small and is not presented as a large master-puzzle database.
- Personal mistake training converts validated best-move positions from the user's own completed Stockfish reviews into replayable exercises.
- The player centre includes account profiles, rating categories, friend messaging, leaderboards, a personal archive explorer, and a board-vision exercise.
- Competitive modules include friend challenges, tactical duels, weekly training/league features, live match viewing, and Swiss-style tournament workflows. Pairing and tournament claims remain bounded by the server implementation and documented acceptance tests.

### Veyra Online Arena (0.25.0)
- Optional Veyra-only email/password account flow for online play; local chess, bots and study remain available without an account.
- New account profiles are provisioned by a database trigger after Auth user creation.
- Browser client uses the Supabase publishable key only; the service-role key remains server-side in the Edge Function environment.
- Online page supports rated/unrated matchmaking, five time controls, server-validated standard-chess moves, and realtime game-row updates.
- Matchmaking and move submission are routed through the authenticated `veyra-game-api` Edge Function. Queue polling is used as a fallback to discover a newly-created match.
- Live clocks are rendered from server-persisted clock values and the latest move timestamp; server-side timeout adjudication and end-to-end two-player validation remain release gates.
- Online play is an early implementation and must not be described as production-ready until two separate accounts/devices pass matchmaking, legal move, reconnect, clock and game-completion tests.


## Single HTML export and Android APK

The `Package VEYRA CHESS (HTML + Android APK)` GitHub Actions workflow creates downloadable build artifacts. It runs automatically when packaging configuration changes are merged to `main`, and can also be started manually from **Actions**.

- **Single HTML:** application JavaScript and CSS are inlined into one `index.html`. The Stockfish WebAssembly files and the bundled review worker are fetched from the published VEYRA CHESS site, so this export requires an internet connection for engine features and is not a fully offline, self-contained file.
- **Android APK:** Capacitor wraps the same production web build in an Android application. The workflow generates the Android project and uploads an installable debug APK as an Actions artifact. A Play Store release or trusted public distribution still requires a separately configured signing key; no signing secrets are stored in this repository.

Download both files from the successful workflow run's **Artifacts** section:
- `veyra-chess-single-html`
- `veyra-chess-android-apk`

Local commands:
```bash
npm run build:single-html
npm run build
npx cap add android
npx cap sync android
```
