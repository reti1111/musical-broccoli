# Mobile performance CI diagnosis — 2027-01-01

## Decision

The intermittent mobile Long Task failure was caused primarily by the browser acceptance suite measuring the Vite development server rather than the production build. The application bundle itself did not require a speculative runtime optimization: the same 4× CPU-throttled board scenario stayed below the 250 ms Long Task budget when served by Vite preview.

No application runtime source, production database, migration, or deployment was changed in this task.

## Evidence

### Before: development server

The previous Playwright `webServer` command was `npm run dev`. The failed run trace showed Vite's HMR client and React development runtime loading during the measured board navigation.

Two retries from the earlier diagnostic run recorded these long-task durations:

- Attempt 1: 337 ms, 272 ms, 293 ms.
- Attempt 2: 370 ms, 283 ms, 299 ms.

The Long Tasks API attribution for these entries reported only `containerType: window`, with empty container name and ID. It did not identify a JavaScript function or React component. Therefore, no specific component is claimed as the source.

### After: production preview

CI now serves the built `dist` output through `npm run preview`. If a workflow job does not already have `dist/index.html`, the Playwright web server command builds it first. Local non-CI runs continue to use `npm run dev`.

Observed production-preview samples:

| Run | Board ready | Input-to-commit | Long Task durations | Over 250 ms |
|---|---:|---:|---|---:|
| Initial production comparison | 620 ms | 36.3 ms | 51, 78 ms | 0 |
| Full regression run | 873 ms | 51.6 ms | 66, 69, 111, 52 ms | 0 |
| Observer-drain regression run | 795 ms | 44.1 ms | 62, 70, 102 ms | 0 |

The full production-preview regression run passed 73/73 browser tests.

### Three independent runs on one commit

Commit: `318a482ebf6610e313baa33d3b5075d4f0650efc`

All three matrix jobs ran on separate GitHub Actions runners and passed:

| Repeat | Board ready | Input-to-commit | Long Task durations | Over 250 ms |
|---:|---:|---:|---|---:|
| 1 | 836 ms | 72.7 ms | 69, 65, 99, 78 ms | 0 |
| 2 | 808 ms | 71.3 ms | 63, 66, 113, 69 ms | 0 |
| 3 | 678 ms | 59.0 ms | 53, 56, 89, 62 ms | 0 |

The 250 ms budget was not changed.

## Test-harness corrections

1. CI browser tests use the production preview; local developer runs retain the Vite dev server.
2. The advanced archive browser test no longer imports the Vite-only `/src/archiveDatabase.mjs` URL. It seeds the production IndexedDB schema, verifies 1,205 games in the UI, completes Fool's Mate, then verifies the archive grows to 1,206 through the real application save path.
3. The mobile Long Task probe retains structured samples: `duration`, `startTime`, `name`, and available `attribution`.
4. The probe drains pending `PerformanceObserver` records with `takeRecords()` before evaluating the budget. The threshold assertion uses those structured samples rather than the application's separately scheduled observer snapshot.
5. A dedicated workflow runs the 4× CPU mobile budget three times on independent runners for each push to this diagnostic branch.

## Interpretation and limits

- The production-preview evidence supports the conclusion that the intermittent CI failure was a development-server measurement artifact, not a demonstrated production main-thread stall above 250 ms.
- The maximum observed Long Task across the three independent production runs was 113 ms.
- The Long Tasks API exposed only window-level attribution in these Chromium runs. It did not provide function-level source attribution.
- The board input-to-commit measurement uses programmatic square clicks. Real touch interactions remain covered by separate Playwright drag/tap tests.
- 4× CPU throttling is a repeatable Chromium CI simulation, not a physical Android-device benchmark. Physical-device acceptance remains a separate task.

## Changed files

- `playwright.config.ts` — production preview in CI, dev server locally.
- `e2e/mobile-board.spec.ts` — structured observer samples, pending-record drain, threshold assertion.
- `e2e/archive-advanced.spec.ts` — production-compatible IndexedDB integration test.
- `scripts/playwright-selection.test.mjs` — guards for production preview and complete Long Task sampling.
- `.github/workflows/mobile-performance-repeatability.yml` — three independent mobile performance runners.

No application UI, main navigation, Stockfish runtime, database schema, production data, or deployment was changed.

## Rollback

Revert the diagnostic branch commits in reverse order. The changes are limited to Playwright configuration/tests, Node test guards, this report, and the repeatability workflow. No production rollback is required.

## Next step

Keep the production-preview CI configuration and repeatability matrix. The next separate performance task should be a physical Android acceptance run; do not claim that this Chromium CI result replaces device testing.
