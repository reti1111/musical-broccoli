# Veyra Chess — Smart Personal Training (Phase 1)

## Scope

This phase extends the existing Personal Mistake Trainer. It does not replace the existing daily puzzle, weekly challenge, or game-review flows.

The current source of personal positions remains the local Game Review mistake archive:
- Only saved positions with a legal recorded Stockfish best move are eligible.
- Existing mistake records are local to the browser and are limited by the current review archive.
- The scheduler does not infer a player's official Elo, strength, or a full tactical motif from a SAN string.
- The first phase is guest-friendly and local-only. It does not require login or change the database schema.

## Scheduling model

The scheduler uses a small, deterministic Leitner-style box model:

| Outcome | Next interval |
| --- | --- |
| Incorrect answer | 10 minutes (learning retry) |
| Correct answer, box 1 | 1 day |
| Correct answer, box 2 | 3 days |
| Correct answer, box 3 | 7 days |
| Correct answer, box 4 | 14 days |
| Correct answer, box 5 | 30 days |

A correct answer advances the card by one box, up to box 5. An incorrect answer returns it to box 0 and increments the lapse count. The next review queue includes new cards and cards whose due time has arrived. It prioritizes overdue cards, then categories with more recorded mistakes, then the larger recorded centipawn loss.

This is a transparent starter schedule, not a claim that Veyra has implemented FSRS or scientifically calibrated personal intervals. Intervals should be evaluated against real user review outcomes before being tuned.

## Local data and resilience

The scheduler uses the versioned localStorage key `veyra:spaced-repetition:v1`, with a versioned envelope and bounded card count. It validates parsed values, ignores malformed records, and catches storage access/write errors. If browser storage is disabled or full, the training interaction remains usable for the current session, but progress may not persist.

The scheduler intentionally stores only a puzzle key and review metadata. It does not duplicate PGNs, FENs, names, or account identifiers.

Browser storage is origin-specific and may be unavailable under browser privacy settings. See:
- https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage
- https://developer.mozilla.org/en-US/docs/Web/API/Web_Storage_API/Using_the_Web_Storage_API
- https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria

## Acceptance checks

1. A new valid personal puzzle appears in the due queue immediately.
2. A correct answer advances its box and schedules the next interval.
3. An incorrect legal answer records a lapse and schedules a short retry.
4. A card whose due time is in the future is not offered in the due queue.
5. Invalid JSON, unsupported schema versions, invalid fields, and oversized payloads do not crash the trainer.
6. The existing daily goal, streak, archive filters, legal move validation, and Game Review storage continue to work.
7. The feature remains available without an account and does not introduce a new dependency.

## Follow-up work

- Evaluate the interval model with opt-in, privacy-preserving aggregate outcomes before changing intervals.
- Add more granular tactical themes only when the source position or a validated classifier supports them.
- Consider account sync only after the guest-local flow is stable and explicit data ownership/deletion rules are defined.
- Add import/export for personal training progress if users need to move between devices.
