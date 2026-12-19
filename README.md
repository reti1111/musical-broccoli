# VEYRA CHESS

**Current version: 0.23.6**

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
- Full-game review using the app's lightweight local search engine, with approximate move-quality labels and an evaluation trend. This report is not Stockfish analysis and is not an official accuracy score.
- Position analysis using Stockfish 19 Lite, with up to three candidate lines, evaluation, depth, node count and principal variations.
- Stockfish-powered move hints for local study and computer-play modes.
- Two checkmate-in-one puzzles, short lessons on forks, pins and open files, and a curated opening guide.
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
- Curated 25-opening repertoire with ECO labels, legal main lines, strategic plans and an interactive chess board.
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
- The Veyra Platform Bridge uses the selected primary provider to retrieve up to eight recent public games from the Lichess game export API or Chess.com PubAPI archives. Games can be opened on the source platform or copied as PGN for import into Veyra Analysis. Chess.com requests use a JSONP fallback where browser CORS blocks normal JSON requests.
- The primary-account selector appears when both providers are connected and Chess.com ownership is verified. The selected provider becomes the source for the Platform Bridge; it does not replace Veyra's own future player identity.
- No Chess.com password, Lichess password, or Chess.com session is requested. A public Chess.com profile lookup alone is not treated as proof of ownership.
- External account metadata is stored locally in this browser. The bridge reads public game archives on demand; it does not yet create a VEYRA CHESS cloud account, automatically import games into the archive, synchronize ratings, or enable online matchmaking on those platforms.

## Computer opponents and strength labels

The 50 bot profiles are presets that configure the same Stockfish Lite engine with different Skill Level and search-time settings. Their displayed rating bands are approximate difficulty labels, not measured Elo ratings and not separate trained chess personalities. The engine validates moves; the app checks the returned UCI move with chess.js before applying it.

## Engine and analysis limitations

- Stockfish is used for standard-chess computer moves, hints and single-position analysis.
- The full-game review report uses a separate, deliberately fast local search engine. Its centipawn loss estimates and labels are approximate; use the dedicated Stockfish analysis board for deeper position analysis.
- Variant modes are local two-player games in this release; Stockfish bot play is for standard chess.
- The Lite Stockfish build is single-threaded. Search depth and elapsed time depend on the device.
- Local games and archives are stored in the browser on the current device. There is no VEYRA CHESS cloud account, cloud sync or online matchmaking in this client-only release. Linked Lichess and Chess.com profiles are read-only integrations, with the Lichess identity authorized separately.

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
