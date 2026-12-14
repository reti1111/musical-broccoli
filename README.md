# CHECKMATE ARENA

CHECKMATE ARENA is a responsive chess web app built with React, TypeScript, Vite and chess.js.

## Current features

- Legal chess moves with click/tap and drag-and-drop
- Check, checkmate, stalemate, draw detection and pawn promotion
- Move history, undo, new game and board rotation
- Time controls: unlimited, 1+0, 3+2, 5+3, 10+0 and 15+10
- Pause/resume and flag-fall detection
- Import games from PGN and positions from FEN
- Export games as PGN and copy current FEN
- Automatic local save and manual restore from this device
- Responsive dark interface for desktop and mobile

## Run locally

```bash
npm install
npm run dev
```

Create a production build with `npm run build`.

## Next milestones

- Local Stockfish engine for playing against the computer
- Analysis board with evaluation and best-move suggestions
- Opening explorer and daily puzzles
- Game review and move-quality annotations
- Online friend matches (requires a secure real-time backend)

The engine, analysis, puzzles and online multiplayer are not implemented yet. Any Stockfish integration must preserve its applicable open-source license and source notices.
