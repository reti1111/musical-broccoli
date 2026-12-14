# Third-party notices

## Stockfish / Stockfish.js 19.0.1

CHECKMATE ARENA distributes the **Stockfish 19 Lite single-threaded WebAssembly** engine from the pinned `@hum2a/stockfish-studio@0.1.0` npm package. Its bundled engine files are the unmodified Stockfish.js 19.0.1 Lite single-threaded release; the full-engine binaries are not installed.

- Upstream release: https://github.com/nmrugg/stockfish.js/releases/tag/v19.0.1
- Upstream Stockfish.js source and release: https://github.com/nmrugg/stockfish.js
- Original Stockfish engine: https://github.com/official-stockfish/Stockfish
- License: GNU General Public License, version 3 (GPL-3.0-only / GPL-3.0-or-later as stated by upstream distribution).
- The package's `LICENSE` and `NOTICE` files are copied alongside the browser engine into `public/stockfish/`.

The engine is a separate third-party component loaded in its own Web Worker and communicates with the app through the UCI protocol. CHECKMATE ARENA's own source code is not represented as Stockfish. The Stockfish computer-engine source and license must remain available with redistributed builds; consult the upstream release source and license before modifying or redistributing the engine.

The postinstall/build script copies these pinned assets into `public/stockfish/` and verifies the engine files by SHA-256:
- `stockfish-19-lite-single.js`
- `stockfish-19-lite-single.wasm`
- `Copying.txt`

Stockfish powers single-position analysis, move hints, and the computer opponent. All engine searches run locally in browser Web Workers after the assets have been downloaded. No position or game is sent to an application server.
