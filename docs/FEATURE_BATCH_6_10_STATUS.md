# Veyra Chess — Feature Batch 6–10 Status

Date: 2027-01-01
Branch: `feature/lichess-board-play-and-board-themes`
Status: implementation work in progress; no merge or deployment performed.

## 6. Veyra Clubs

Existing implementation audited:
- Discover clubs and search by name/description.
- Create clubs with open or approval-based membership.
- Join, leave, approve/decline requests, assign admins, and close a club.
- Server-side RPC writes, RLS-protected tables, serialized quota checks, hardened helper functions.
- Guest sessions can browse and join the supported guest flow; durable moderation depends on the authenticated server session.

Release caveat:
- Club migrations exist in the repository and isolated database CI can test them. The hosted project's migration ledger is known to be inconsistent with the checked-in migration set. Do not assume the live project has the same schema and do not push migrations until the recovery workflow is reviewed.

## 7. Veyra TV

Added:
- Official Lichess TV iframe embedded in Veyra.
- Curated Bullet, Blitz, Rapid, Classical, and Chess960 channel selector.
- Validated channel keys and responsive board container.
- Existing YouTube no-cookie embed and external tournament/broadcast links remain available.

Scope:
- Lichess supplies the live board and games. Veyra is an integrated viewing hub, not an independent broadcaster and does not claim broadcast rights.

## 8. Veyra Offline

Improved:
- Corrected service-worker cache namespace cleanup, including legacy cache names.
- Added a 100-entry cache bound and an 8 MB declared-response size ceiling.
- Cache only same-origin static assets and app navigation; avoid caching arbitrary API GET responses.
- Offline navigation falls back to the cached app entry point.
- Added a Playwright desktop acceptance test that first loads the play route online and then verifies the cached route offline.
- Existing IndexedDB-first archive remains the persistent local archive; localStorage fallback remains available.

Scope:
- Online matchmaking, club membership, remote broadcasts, and server-backed features still require connectivity. Offline mode is for the cached app shell, local play, and already stored local study/archive data.

## 9. Fair Play

Existing protection audited and documented:
- Server-authoritative move validation, participant/turn checks, and request-rate limiting.
- Private player reports, game-scoped duplicate protection, and bounded report details.
- Completed-game PGN/move-log/result/final-position audit.
- User-triggered Stockfish comparison after the game ends; explicitly marked preliminary and not an automatic verdict.
- Added a visible privacy boundary in Settings and `docs/FAIR_PLAY_PRIVACY.md`.

Privacy boundary:
- No device fingerprinting, keystroke logging, screen capture, clipboard capture, camera/microphone, or location collection is part of the Fair Play implementation.
- Game-related integrity events and user-submitted reports are stored server-side.
- Any future telemetry must be separately documented and opt-in.

## 10. Performance Lab

Now reachable through Settings → Gelişmiş ve tanılama, without adding a new top-level menu item.

Measurements:
- Stockfish 19 Lite single-thread startup, first bestmove, and stop response.
- Fixed one-thread / 16 MB hash diagnostic configuration.
- Main-thread long tasks when supported; no invented CPU percentage.
- Full-page Navigation Timing.
- Synthetic 1,200-PGN normalization/deduplication benchmark, yielding between batches and never writing to the real archive.
- Read-only storage estimate, cache count, and IndexedDB availability.
- Local JSON performance report, downloaded only after user action.

## Verification and remaining gates

- Existing and newly added unit tests are included in `npm test`.
- Playwright desktop/mobile browser checks are configured in CI; the new offline test runs in desktop Chromium.
- CI result for the latest commit must be checked before calling this batch green.
- A real Android Chrome test and the low-end Windows PC test remain manual acceptance gates.
- The hosted Supabase migration ledger must be reconciled before any production schema changes.
- PR #17 remains draft and unmerged. No deployment has been performed.
