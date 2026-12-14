# CHECKMATE ARENA

CHECKMATE ARENA is a responsive, browser-based chess board built with React, TypeScript, Vite and chess.js.

## Current features

- Legal chess moves, check/checkmate, stalemate and draw detection
- Drag-and-drop and tap-to-move controls
- Legal-move hints, last-move highlighting and check highlighting
- Pawn promotion picker
- Move list and undo
- Board orientation toggle
- Optional chess clocks: untimed, 1+0, 3+2, 5+3, 10+0 and 15+10
- Clock pause/resume and increment support
- PGN import and PGN file export
- Automatic local save and restore in the same browser

## Run locally

```bash
npm install
npm run dev
```

Create a production build with:

```bash
npm run build
```

## Roadmap

1. Play against a computer opponent (engine running in a Web Worker)
2. Position evaluation, best-move hints and post-game review
3. Puzzle and training modes
4. Board themes, sound controls and accessibility polish
5. Online play and accounts, only after the local game experience is stable

## Notes

- The current game is local pass-and-play for two people on one device; online multiplayer is not implemented.
- Saved games stay in the browser's local storage. Clearing site data removes them.
- Chess engine integration is not included yet.
