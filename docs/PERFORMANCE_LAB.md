# Veyra Performance Lab

## Purpose and privacy

Performance Lab is an on-demand, local diagnostics page inside Settings → Gelişmiş ve tanılama. It does not run benchmarks on page load, upload telemetry, or persist benchmark results. The JSON report is downloaded only when the user presses the report button.

The lab uses synthetic PGNs for archive stress testing. It does not read, rewrite, or delete the user's real archive. The storage probe is read-only: it asks the browser for aggregate origin storage estimates, cache count, and IndexedDB API availability.

## Measurements

- Browser-provided logical CPU core and device-memory hints (coarse estimates, not physical readings).
- WebAssembly, Worker, SharedArrayBuffer, and cross-origin-isolation capability.
- Stockfish 19 Lite single-thread startup time through UCI readiness.
- First bestmove latency using a short depth-8 / 1.2-second probe.
- Stop response latency after a short `go infinite` run and a `stop` command.
- Main-thread long tasks (50 ms or more) during the Stockfish probe when the browser supports PerformanceObserver long-task entries.
- JavaScript heap snapshot when the browser exposes `performance.memory`.
- Full-page Navigation Timing values for DOMContentLoaded and load event.
- A synthetic 1,200-PGN archive pipeline benchmark using the same archive normalization/deduplication utility. The work yields between batches to keep the interface responsive.
- Read-only storage estimate, cache count, and IndexedDB availability.

## CPU measurement limits

Browsers do not expose a reliable per-tab CPU percentage API. Veyra therefore does not invent or display a CPU percentage. The compatibility baseline is one Stockfish thread and a 16 MB hash, while startup, search response, stop latency, and main-thread long tasks act as observable responsiveness proxies.

## Engine deployment requirements

- Single-threaded Stockfish Worker builds are the compatibility baseline for older browsers and devices.
- Multi-threaded WebAssembly builds require cross-origin isolation. The top-level response needs `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`; included resources must also satisfy the relevant CORP/COEP policy.
- If `crossOriginIsolated` or `SharedArrayBuffer` is unavailable, select the single-threaded engine rather than repeatedly attempting the threaded build.
- Test the deployed hosting headers and actual NNUE asset fetch, not only local development. A Worker starting successfully does not prove that the NNUE file loaded or that a search returned a legal bestmove.

## Limits

- `navigator.deviceMemory` is rounded/coarse and is not a physical RAM reading.
- `performance.memory` is non-standard and generally only available in some Chromium browsers. It does not include all WASM/native allocations.
- Navigation Timing measures the full document navigation, not the time to switch between Veyra's client-side pages.
- The PGN benchmark uses generated test games and is not a direct measurement of a user's particular archive contents.
- Storage estimates are origin-wide browser estimates, not a precise per-feature measurement.
- Results vary with thermal state, battery mode, browser tabs, and background load.
- The engine probe runs only after an explicit click, uses one thread and 16 MB Hash, then terminates its Worker.
- Chromium mobile emulation in CI is not a real Android device test. It checks responsive layout and browser interaction, not actual Android CPU, memory pressure, battery throttling or touch hardware.

## Acceptance plan

1. Run the browser suite in desktop Chromium and mobile viewport emulation on relevant pull requests.
2. Verify the deployed COOP/COEP headers and NNUE fetch path when testing a threaded build.
3. Run Performance Lab manually on a real Android phone using Chrome.
4. Run it on a low-memory desktop with 4 GB RAM and a low-core CPU.
5. Record browser version, OS/device model, logical cores, device-memory hint, Stockfish asset variant, startup, first bestmove, stop response, long-task count, heap values when exposed, and any fallback/error.
6. Repeat three times after a cold page load and compare medians. Do not gate a release on one measurement.
7. Confirm the tab remains responsive and that the Worker is terminated after completion or timeout.
8. Confirm the PGN test completes without changing the real archive and the storage probe does not write any test data.
9. Compare the same device before/after app changes. Do not compare unlike devices as if they were equivalent.

## Device test record template

Record these fields without collecting personal identifiers:

- Device class: Android / low-end desktop
- Browser and version:
- OS version:
- CPU / logical core hint:
- RAM / browser memory hint:
- Engine variant and whether cross-origin isolated:
- Run 1 / Run 2 / Run 3: startup ms, first move ms, stop response ms, long-task count
- Page DOMContentLoaded / load ms:
- PGN benchmark duration / retained records:
- Storage usage / quota estimate:
- JS heap before / after, if exposed:
- Visible freeze, crash, reload or fallback:
- Notes: battery mode, thermal state, number of open tabs

A physical-device test is complete only when the results are captured from that device. CI emulation is supporting evidence, not a substitute.
