# Third-party notices

## Stockfish / Stockfish.js 19.0.2

CHECKMATE ARENA distributes the **Stockfish 19 Lite single-threaded WebAssembly** engine from the pinned Stockfish.js 19.0.2 release. Only the Lite single-threaded JS/WASM pair and GPL notice are downloaded; the full-engine binaries are not installed.

- Upstream release: https://github.com/nmrugg/stockfish.js/releases/tag/v19.0.2
- Upstream Stockfish.js source and release: https://github.com/nmrugg/stockfish.js
- Original Stockfish engine: https://github.com/official-stockfish/Stockfish
- License: GNU General Public License, version 3 (GPL-3.0-only / GPL-3.0-or-later as stated by upstream distribution).
- The upstream `Copying.txt` GPL license text is downloaded alongside the browser engine into `public/stockfish/Copying.txt`.

The engine is a separate third-party component loaded in its own Web Worker and communicates with the app through the UCI protocol. CHECKMATE ARENA's own source code is not represented as Stockfish. The Stockfish computer-engine source and license must remain available with redistributed builds; consult the upstream release source and license before modifying or redistributing the engine.

The build prepares these pinned release assets in `public/stockfish/`:
- `stockfish-19-lite-single.js`
- `stockfish-19-lite-single.wasm`
- `Copying.txt`

Stockfish powers single-position analysis, move hints, and the computer opponent. All engine searches run locally in browser Web Workers after the assets have been downloaded. No position or game is sent to an application server.
