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

## Engine deployment requirements

- Single-threaded Stockfish Worker builds are the compatibility baseline for older browsers and devices.
- Multi-threaded WebAssembly builds require cross-origin isolation. The top-level response needs `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`; included resources must also satisfy the relevant CORP/COEP policy.
- If `crossOriginIsolated` or `SharedArrayBuffer` is unavailable, select the single-threaded engine rather than repeatedly attempting the threaded build.
- Test the deployed hosting headers and actual NNUE asset fetch, not only local development. A Worker starting successfully does not prove that the NNUE file loaded or that a search returned a legal bestmove.

## Limits

- `navigator.deviceMemory` is rounded/coarse and is not a physical RAM reading.
- `performance.memory` is non-standard and generally only available in some Chromium browsers. It does not include all WASM/native allocations.
- The legal-move benchmark is not an Elo or Stockfish strength test.
- Results vary with thermal state, battery mode, browser tabs, and background load.
- Run the engine probe only when the user chooses it. The probe intentionally uses one thread and 16 MB Hash, then terminates its worker.
- Chromium mobile emulation in CI is not a real Android device test. It checks responsive layout and browser interaction, not actual Android CPU, memory pressure, battery throttling or touch hardware.

## Acceptance plan

1. Run the browser suite in desktop Chromium and mobile viewport emulation on every relevant pull request.
2. Verify the deployed COOP/COEP headers and NNUE fetch path when testing a threaded build.
3. Run the Performance Lab manually on a real Android phone using Chrome.
4. Run it on a low-memory desktop with 4 GB RAM and a low-core CPU.
5. Record browser version, OS/device model, logical cores, device-memory hint, Stockfish asset variant, startup, first bestmove, stop response, heap values when exposed, and any fallback/error.
6. Repeat three times after a cold page load and compare medians. Do not gate a release on one measurement.
7. Confirm the tab remains responsive and that the worker is terminated after completion or timeout.
8. Compare the same device before/after app changes. Do not compare unlike devices as if they were equivalent.

## Device test record template

Record these fields without collecting personal identifiers:

- Device class: Android / low-end desktop
- Browser and version:
- OS version:
- CPU / logical core hint:
- RAM / browser memory hint:
- Engine variant and whether cross-origin isolated:
- Run 1 / Run 2 / Run 3: startup ms, first move ms, stop response ms
- JS heap before / after, if exposed:
- Visible freeze, crash, reload or fallback:
- Notes: battery mode, thermal state, number of open tabs

A physical-device test is complete only when the results are captured from that device. CI emulation is supporting evidence, not a substitute.
