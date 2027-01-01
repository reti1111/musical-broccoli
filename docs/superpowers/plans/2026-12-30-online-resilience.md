# Online Resilience Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Prove move-versus-timeout concurrency and make Veyra online play safe and recoverable across browser network loss.

**Architecture:** Race the existing atomic game-row transitions from two independent pgbench sessions in isolated CI. In the client, guard move input with online state and re-fetch the authoritative game row on reconnect; never replay offline moves.

**Tech Stack:** PostgreSQL 16, pgbench, Supabase RPC contract fixtures, React, Playwright Chromium mobile emulation.

**Spec:** `docs/superpowers/specs/2026-12-30-online-resilience-design.md`

## Global Constraints
- Work only on `feature/lichess-board-play-and-board-themes`.
- No production Supabase writes, public deployment, or PR merge.
- Preserve existing Veyra navigation and main menu.
- Browser reconnect always trusts server FEN/PGN/clocks; do not queue offline moves.

## Review Focus
- Move wins the game-row lock; timeout must reject stale state.
- Timeout wins the game-row lock; terminal move must reject stale state.
- A failed/rejected race must not double-apply rating or append a move.
- Offline clicks must not invoke the submit-move endpoint.
- Reconnect must refresh FEN/PGN/clocks even if Realtime has disconnected.

---

### Task 1: True concurrent terminal race in isolated PostgreSQL

**Files:**
- Modify: `supabase/tests/online-move-integrity-fixture.sql`
- Create: `supabase/tests/online-terminal-move-race.sql`
- Create: `supabase/tests/online-terminal-timeout-race.sql`
- Modify: `supabase/tests/online-move-integrity-checks.sql`
- Modify: `.github/workflows/database-isolation.yml`

- [x] Add a rated pre-mate fixture game and two test-only race wrappers.
- [x] Add separate pgbench scripts for checkmate and timeout.
- [x] Launch four move and four timeout pgbench clients concurrently; fail on either process error.
- [x] Assert exactly one accepted request among eight concurrent terminal attempts, one rating side effect, consistent result/termination, and correct move-log count.
- [x] Run isolated database workflow and inspect logs.

### Task 2: Offline guard and reconnect resynchronization

**Files:**
- Modify: `src/OnlinePlay.tsx`
- Create: `e2e/online-reconnect.spec.ts`
- Modify: `playwright.config.ts`

- [x] Add the mobile acceptance test first and verify it fails before implementation.
- [x] Add online/offline state and a clear offline notice.
- [x] Disable square input and block move submission while offline.
- [x] On reconnect, immediately fetch the current game row; retain polling fallback.
- [x] Verify no offline submit request and a fresh server position after reconnect.

### Task 3: Physical-device acceptance guide and verification

**Files:**
- Create: `docs/testing/online-reconnect-physical-device.md`

- [x] Record two-device Guest match, airplane-mode interruption, app background/resume, Wi-Fi/mobile-data handoff, clock continuity, and post-reconnect move synchronization steps.
- [x] Run npm regression tests, production build, and all Playwright projects.
- [x] Confirm PR remains draft/unmerged and production Supabase is unchanged.
