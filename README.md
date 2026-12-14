# CHECKMATE ARENA

**Current version: 0.13.0**

CHECKMATE ARENA is a responsive chess web app built with React, TypeScript, Vite and chess.js.

## Current features

- Full-game local review: per-move comparison against the local engine, approximate move-quality labels, evaluation trend chart and a clearly marked local quality indicator

- Analysis board with iterative deepening, transposition table, quiescence search, Principal Variation Search, Late Move Reductions, killer/history move ordering and up to three candidate lines (local engine; not Stockfish)
- Position evaluation, principal variation display, search depth and node count

- Legal chess moves with click/tap and drag-and-drop
- Check, checkmate, stalemate, draw detection and pawn promotion
- Move history, undo, new game and board rotation
- Archived-game review: click any move to jump to that position; navigate to first, previous, next and final move, then return to the full game
- Local computer opponent powered by a improved local alpha-beta engine running in a Web Worker
- Three computer difficulty levels: Beginner, Intermediate and Strong
- Choose to play as White or Black against the computer
- Time controls: unlimited, 1+0, 3+2, 5+3, 10+0 and 15+10
- Pause/resume and flag-fall detection
- Import games from PGN and positions from FEN
- Export games as PGN and copy current FEN
- Automatic local save and manual restore from this device
- Local archive of the latest 20 completed games, with replay for review
- Tactical training with two interactive checkmate-in-one puzzles
- Mini lessons covering forks, pins and open files
- Curated opening guide for the Italian Game, London System and Sicilian Defense
- Three board themes: Forest, Classic and Ocean, saved locally
- Local engine move hints with highlighted source and destination squares (not Stockfish)
- Captured-piece trays and live material advantage display during games
- Keyboard shortcut H to request a move hint
- Local performance dashboard showing completed games and recorded computer-game results
- Responsive dark interface for desktop and mobile

## Controls and accessibility

- Optional move sound effects can be switched on or off from the game panel.
- Keyboard shortcuts: `N` starts a new game, `U` undoes a move, `F` flips the board, and `Space` pauses/resumes a timed game. Shortcuts are ignored while typing in form fields.

## Computer opponent

The built-in opponent searches legal positions in a Web Worker using alpha-beta negamax, iterative deepening, quiescence search, transposition-table bounds, Principal Variation Search, Late Move Reductions, killer moves, history heuristics and move ordering. This is a custom local engine, not Stockfish. Its playing strength is still limited compared with established tournament engines; deeper search does not make it equivalent to Stockfish.

## Install on mobile / offline mode\n\nCHECKMATE ARENA is also configured as an installable Progressive Web App (PWA). Open the deployed site in a supported browser and use the browser menu's **Install app** or **Add to Home Screen** option. No account or Google Play listing is required. The service worker caches the app shell and same-origin assets after they have been visited; the first visit still requires an internet connection.\n\n## Run locally

```bash
npm install
npm run dev
```

Create a production build with `npm run build`.

## Release notes (0.13.0)

Archived games now support move-by-move review. Selecting a move reconstructs the exact board position, with navigation controls and a return-to-game action. The review mode prevents accidental moves while studying a saved game. The app remains account-free for local play.

See [the Chess.com feature audit and roadmap](docs/CHESSCOM_AUDIT_AND_ROADMAP.md) for the product comparison and planned milestones.

## Engine notes (0.10.0)\n\nThe local search now includes PVS, LMR, killer/history heuristics and a deeper five-ply analysis request. This improves search efficiency and move ordering, but the reported depth is still shallow compared with modern chess engines. Scores are approximate evaluations, not centipawn-accurate Stockfish output.\n\n## Future milestones

- Stockfish WASM integration with license notices and deeper engine analysis
- Move-by-move review with blunder, mistake, inaccuracy and brilliant-move classifications
- Evaluation graph, move navigation and opening database

- Stockfish-powered analysis and best-move suggestions
- Opening explorer and curated daily puzzles
- Move-quality review and annotations
- Online friend matches, requiring a secure real-time backend and matchmaking service

Online multiplayer is not included in this client-only build. Any future Stockfish integration must preserve its applicable open-source license and source notices.


## Review report limitations

The full-game report uses the lightweight local search engine at a deliberately fast depth. Its move labels and quality score are approximate and are not the same formula or accuracy output as Chess.com Game Review. For stronger conclusions, integrate a separately licensed, properly attributed Stockfish WebAssembly distribution and provide its corresponding source/license notices.
