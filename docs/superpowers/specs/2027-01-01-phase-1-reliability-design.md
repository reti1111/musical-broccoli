# Phase 1 — Existing Feature Reliability and Test-Gap Closure

**Date:** 2027-01-01  
**Repository:** `reti1111/musical-broccoli`  
**Target branch:** `feature/lichess-board-play-and-board-themes`  
**PR:** #17 (draft; do not merge)

## Intent

Establish trustworthy evidence that the existing Veyra Chess features behave correctly across the automated regression suite and browser interactions. The goal is to close known test-selection gaps and identify tests that can pass without exercising the real behavior they claim to cover.

## Goals

- Ensure all intended Playwright acceptance specs are actually selected by the configured desktop/mobile projects.
- Strengthen the highest-risk reliability checks around Stockfish lifecycle and stale results, large PGN archive handling, offline persistence, and performance diagnostics.
- Keep test output explicit about what is automated, emulated, blocked, or requires physical-device execution.
- Preserve the existing application architecture and current test stack.

## Non-goals

- No new application feature or main-navigation change.
- No new test framework or dependency unless a verified gap cannot be covered by the existing stack.
- No production database schema changes, Supabase migration pushes/resets, or migration-ledger repair.
- No production deployment, PR merge, or promotion from draft.
- No device telemetry upload, fingerprinting, or background collection of personal device data.
- No claim that Chromium mobile emulation proves real Android hardware behavior.

## Constraints

- Use the existing Node.js built-in test runner and Playwright 1.66.1.
- Preserve the existing `npm test`, `npm run build`, and `npm run test:e2e` entry points.
- Keep Stockfish test workloads bounded; do not run unbounded depth searches in CI.
- Keep archive stress data synthetic and isolated from the user's real archive.
- Keep all diagnostic report generation user-triggered and local.
- Keep live rated play free of engine assistance.
- The PR remains draft and unmerged.

## Current-state findings

- `package.json` explicitly enumerates Node test files. The current list includes UCI handshake, engine resource profile, archive advanced, puzzle streak, and other domain tests; it does **not** include `scripts/offline-service-worker.test.mjs`, despite that file existing in the repository.
- `playwright.config.ts` uses explicit per-project `testMatch` arrays rather than automatically selecting every spec in `e2e/`.
- `coach-learning.spec.ts` and `puzzle-streak.spec.ts` were present but excluded from both configured projects. A first implementation change now adds both specs to the desktop and mobile project selections; execution is pending CI.
- `scripts/offline-service-worker.test.mjs` contains source-text assertions only and is not currently selected by `npm test`. It does not prove browser/runtime offline behavior.
- The current package script references `scripts/performance-profile.test.mjs`, not the previously described `performance-lab.test.mjs`. Any 1,200-record Performance Lab claim must be re-verified against the current branch before relying on it.

## Approaches considered

1. **Add a new test framework and broad integration harness.** Rejected: it increases install/runtime cost and duplicates the existing Node + Playwright stack.
2. **Only add the two omitted specs to Playwright matching.** Rejected as incomplete: it fixes a real selection gap but does not address false confidence from source-text assertions or distinguish emulation from physical-device evidence.
3. **Extend the existing Node and Playwright setup with targeted runtime checks and an explicit evidence matrix.** Recommended: lowest dependency cost, reuses the current architecture, and improves both test selection and the trustworthiness of results.

## Proposed design

### A. Test selection and coverage inventory

- Add the existing Coach learning and Puzzle Streak specs to the appropriate Playwright project(s).
- Add a small coverage inventory that maps each critical area to its unit/regression test, browser test, and any manual/physical acceptance requirement.
- Make the CI output/report clearly expose the number of selected desktop and mobile tests so an accidentally excluded spec is visible.

### B. Stockfish reliability

- Exercise the real worker protocol boundary with bounded fixtures: startup handshake, readiness timeout/error, fallback selection, stop/cancel, and late output after a position change.
- Assert that stale analysis from an old FEN cannot update the currently displayed position.
- Keep tests deterministic; do not rely on live external engine downloads or an unbounded engine search.

### C. Archive and offline reliability

- Exercise large synthetic PGN batches through the existing archive parsing/compaction paths without touching IndexedDB or local user data unless a test uses a disposable isolated database.
- Verify malformed PGN, nested variations/comments/NAGs, deduplication, and storage-limit behavior are reported rather than silently dropped or miscounted.
- Verify service-worker offline navigation and cache bounds with runtime/browser tests where feasible; retain source-level tests only as supplementary checks.

### D. Performance and device evidence

- Keep Performance Lab probes bounded and opt-in.
- Verify the generated report distinguishes measured values from estimates and never uploads automatically.
- Run desktop and mobile Chromium emulation in CI; maintain a separate physical Android checklist with explicit **not run / blocked / pass** status. Do not mark physical-device checks passed based on emulation.

## Acceptance criteria

- Both currently omitted Playwright specs are selected and executed by at least one intended project.
- The Playwright report lists selected tests per project and fails if a required spec is absent.
- Stockfish lifecycle tests cover successful readiness, startup failure/fallback, cancellation, and stale-output rejection.
- Large synthetic PGN and offline tests cover success and failure paths without modifying real user archive data.
- Performance diagnostics remain bounded, local, opt-in, and accurately label estimates.
- `npm test`, `npm run build`, and `npm run test:e2e` are run on the final change; their actual results are recorded.
- Physical Android and live two-profile tests remain separately marked as manual evidence until actually performed.

## Open implementation decisions

The exact test seams and fixtures will be chosen after inspecting the current worker, archive, and service-worker implementations. Any new dependency or production behavior change requires a separate proposal and approval.

## Safety and release gates

No production database operation, deployment, merge, or live rated-game engine assistance is part of this phase. Any failure found in existing code is fixed test-first, with a regression test observed failing before the minimal fix is written.
