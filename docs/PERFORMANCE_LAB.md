# Veyra Performance Lab

## Purpose

Performance Lab provides on-demand, local diagnostics for older desktop and mobile browsers. It does not upload telemetry or persist benchmark results.

## Measurements

- Browser-provided logical CPU core hint and device-memory hint.
- WebAssembly, Worker, SharedArrayBuffer, and cross-origin-isolation capability.
- Stockfish 19 Lite single-thread startup time through UCI readiness.
- First bestmove latency using a short depth-8 probe.
- Stop response latency after a short `go infinite` run and a `stop` command.
- JavaScript heap snapshot when the browser exposes `performance.memory`.
- A separate small chess.js legal-move microbenchmark.

## Limits

- `navigator.deviceMemory` is rounded/coarse and is not a physical RAM reading.
- `performance.memory` is non-standard and generally only available in some Chromium browsers. It does not include all WASM/native allocations.
- The legal-move benchmark is not an Elo or Stockfish strength test.
- Results vary with thermal state, battery mode, browser tabs, and background load.
- Run the engine probe only when the user chooses it. The probe intentionally uses one thread and 16 MB Hash, then terminates its worker.

## Acceptance plan

1. Run on a recent desktop Chromium browser.
2. Run on a low-memory Android phone.
3. Run on a 4 GB RAM / low-core desktop such as the project maintainer's test machine.
4. Record startup, first bestmove, stop response, and any fallback engine status.
5. Repeat three times and compare medians; do not gate a release on a single run.
6. Confirm the tab remains responsive and that the worker is terminated after completion or timeout.
