# Veyra Chess — Reliability and Product Roadmap Execution Plan

**Date:** 2027-01-01  
**Repository:** `reti1111/musical-broccoli`  
**Working branch:** `feature/lichess-board-play-and-board-themes`  
**PR:** #17 — keep draft and unmerged

## Execution policy

This plan authorizes work through the four requested phases, executed sequentially. A phase is not considered complete until its code changes, automated checks, and evidence record are available. Findings that require production database changes, deployment, secrets, or physical-device access remain blocked pending the appropriate explicit approval or user-provided test environment.

Preserve the current main navigation. New capabilities belong inside existing sections and should be lazy-loaded. Keep local chess usable on low-end hardware; initialize Stockfish only when needed. Do not collect device-identifying or performance telemetry without explicit opt-in. Do not provide engine assistance during live rated games.

## Tool roles

- **Graphify:** map symbols, callers, sibling implementations, and likely test impact. Its currently indexed snapshot is `main` at `35ea1145093de7626166e30faf1dc2995ed921af`, not this feature branch; graph results are partial evidence and must be checked against the branch source.
- **Coding Agent:** generate task plans and verification checklists; its output is planning support, not a code change or test result.
- **GitHub:** inspect and commit source/docs on the working branch; keep PR #17 draft.
- **Firecrawl:** use the completed 100-resource research as product discovery input. Do not repeat broad scraping without a concrete unanswered question.
- **Superpowers:** no callable Superpowers integration was verified in this session. Use its design → plan → test-first workflow without claiming the plugin was invoked.

## Phase 1 — Reliability and test-gap closure (first; in progress)

### Verified branch observations

- `playwright.config.ts` uses explicit per-project `testMatch` arrays.
- `coach-learning.spec.ts` and `puzzle-streak.spec.ts` are not selected by either current project.
- `package.json` explicitly enumerates Node test files; current branch already includes tests for UCI handshake, archive handling, offline service-worker source assertions, performance, and puzzle streak.
- `scripts/offline-service-worker.test.mjs` currently checks source strings. This is not proof of runtime offline behavior.
- `scripts/stockfish-uci-handshake.test.mjs` covers ordered `uciok` then `readyok` and reset, but does not alone establish worker fallback, cancellation, timeout, or stale-output correctness.
- `docs/BROWSER_ACCEPTANCE_0.28.md` explicitly distinguishes planned acceptance from executed evidence.

### Work sequence

1. Inspect the two omitted browser specs and assign each to the correct desktop/mobile project. Add a test-selection guard so required specs cannot silently disappear from the configured run.
2. Inspect Stockfish worker entry points and all consumers. Add deterministic, bounded tests for startup timeout/failure, fallback, stop/cancel, worker error, and stale results after FEN/engine changes. Fix defects only after a regression test demonstrates them.
3. Inspect archive import/compaction paths. Add synthetic large-PGN tests for malformed records, nested RAV/comments/NAGs, deduplication, and storage-limit/error reporting. Never use or mutate a real user archive in stress tests.
4. Replace source-only offline confidence with browser/runtime tests where feasible: app-shell navigation while offline, cache bounds, stale cache cleanup, and non-cacheable API/cross-origin requests.
5. Verify Performance Lab remains bounded, local, opt-in, and accurately labels estimates versus measurements.
6. Maintain an evidence matrix separating Node tests, desktop browser tests, mobile emulation, two-profile online acceptance, and physical Android acceptance.
7. Run `npm test`, `npm run build`, and `npm run test:e2e` on the final phase commit; record exact commit and actual outcomes. Do not infer hardware success from emulation.

### Phase 1 acceptance gate

- Required browser specs are selected and visible in CI output.
- Stockfish lifecycle and stale-output paths have regression coverage.
- Large synthetic PGN and runtime offline paths have success/error coverage.
- Performance diagnostics remain local, bounded, and opt-in.
- Current-head Node tests, production build, and Playwright run are recorded with exact results.
- Physical Android and two-profile acceptance remain explicitly blocked/not-run until actually performed.

## Phase 2 — Tactics Academy: 1,200 verified puzzles (blocked until Phase 1 passes)

1. Identify an appropriate source dataset and verify its redistribution/license terms before importing any records.
2. Build a reproducible curation pipeline that emits exactly 1,200 unique records with source attribution.
3. Validate every record: FEN parses, side to move is correct, solution SAN/UCI is legal, each expected reply is legal, terminal/result conditions are correct, and the final position satisfies the intended puzzle objective.
4. Classify theme and difficulty only when supported by source metadata or deterministic validation; do not fabricate ratings.
5. Add integrity tests for count, uniqueness, legal continuations, missing metadata, duplicate positions, and broken lines.
6. Integrate with the existing tactics board and progression without changing the main navigation; lazy-load the collection.
7. Add daily/review scheduling only after correctness and storage behavior are verified.

**Gate:** exactly 1,200 validated puzzles, license/source manifest, repeatable build, automated integrity suite, and browser interaction acceptance.

## Phase 3 — Endgame Academy: staged bishop + knight mate (blocked until Phase 2 passes)

1. Establish a verified KBNK reference position set and tablebase-backed best-move/defense oracle.
2. Design stages: recognize the mating corner, coordinate king and pieces, restrict the defending king, drive it to the correct corner, execute the final mate.
3. Validate both sides to move and representative defensive choices, including attempts to escape toward the wrong corner.
4. Make the learner's move legal and tablebase-aware; distinguish a theoretical win from a move that preserves the forced win.
5. Add hints progressively; do not reveal the full solution prematurely.
6. Test restart, undo, board orientation, mobile input, and completion criteria.

**Gate:** all teaching positions and accepted moves validated against the oracle; no false-positive completion; desktop and mobile browser acceptance recorded.

## Phase 4 — Analysis and Archive workflow (blocked until Phase 3 passes)

1. Audit current PGN parser/exporter and variation model before extending it.
2. Preserve nested RAV parentage, ply indices, comments, NAGs, headers, and custom starting FEN through import → edit → export → re-import.
3. Build an explicit analysis-to-bot handoff contract for the displayed position and side to move; block terminal positions and live rated-game engine assistance.
4. Add regression tests for historical positions, side variations, malformed PGN, and round-trip fidelity.
5. Add archive-to-personal-study recommendations only when source game data supports them; clearly label heuristics versus engine conclusions.

**Gate:** round-trip PGN fidelity, correct position handoff, no stale engine results, and browser acceptance.

## Cross-phase release rules

- No PR merge or production deployment without a separate explicit user approval.
- No production Supabase migration, reset, `db push`, or migration-ledger repair in this roadmap.
- No secrets in source, reports, screenshots, or logs.
- No new heavy dependency without a measured need and an explicit proposal.
- Do not claim tests ran unless the corresponding execution result exists.
- Record every blocked manual test as blocked, not passed.
