# CHECKMATE ARENA

CHECKMATE ARENA is a responsive chess web app built with React, TypeScript, Vite and chess.js.

## Current features\n\n- Analysis board with iterative local search, quiescence search, transposition table and up to three candidate lines (not Stockfish)\n- Position evaluation, principal variation display, search depth and node count

- Legal chess moves with click/tap and drag-and-drop
- Check, checkmate, stalemate, draw detection and pawn promotion
- Move history, undo, new game and board rotation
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

The built-in opponent searches legal positions with alpha-beta minimax and a material/mobility evaluation. It runs in a Web Worker so the board remains responsive while it thinks. This is a lightweight local opponent, not Stockfish; its strength is intentionally limited and the difficulty setting controls search depth.

## Run locally

```bash
npm install
npm run dev
```

Create a production build with `npm run build`.

## Future milestones\n\n- Stockfish WASM integration with license notices and deeper engine analysis\n- Move-by-move review with blunder, mistake, inaccuracy and brilliant-move classifications\n- Evaluation graph, move navigation and opening database

- Stockfish-powered analysis and best-move suggestions
- Opening explorer and curated daily puzzles
- Move-quality review and annotations
- Online friend matches, requiring a secure real-time backend and matchmaking service

Online multiplayer is not included in this client-only build. Any future Stockfish integration must preserve its applicable open-source license and source notices.
