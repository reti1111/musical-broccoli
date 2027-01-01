# Veyra Fair Play — integrity and privacy boundaries

## Existing protection surface

- The server validates each submitted move against the authoritative game position and checks that the caller is a participant and it is their turn.
- Move-request rate limiting is server-side. The current database function counts requests in 10-second buckets and applies a temporary 30-second block after the configured threshold.
- Security events are restricted to game-related request classes: malformed move request, move-request flood, foreign-game move, turn violation, illegal move, and a player-submitted report.
- A player can report the opponent from their own online game. The database prevents duplicate reports by the same reporter for the same game; report details are limited to 500 characters.
- A completed-game record audit replays the stored PGN and compares the move log, result, and final position. This is a record-integrity check, not proof of engine use.
- Stockfish comparison is explicitly initiated by the user after a game has completed. It is a preliminary review signal, not an automatic verdict.

## Privacy boundary

The Fair Play client/server code does not collect device fingerprints, keystrokes, screen contents, clipboard contents, camera, microphone, or location. The anti-cheat event schema is tied to a user and optional game ID, with a constrained event type and a bounded evidence object. Reports are user-submitted and linked to a game.

The normal online game system already stores game moves, PGN, and clock state to operate and review games. Fair Play checks use this game record; they do not require a separate always-on device-monitoring agent.

Performance reports are local downloads only. They must not be uploaded automatically. Any future telemetry must be separately documented, minimized, and opt-in.

## Decision and sanctions

- A single high-accuracy game, high top-1 engine match rate, short think time, or one report must never be treated as proof.
- The browser Stockfish report is untrusted client-provided evidence and must remain marked as preliminary unless independently reproduced server-side.
- No automatic permanent ban is permitted from a client-side engine score or one anomaly.
- Any account-level sanction requires reviewable evidence, an authorized reviewer, a recorded reason, and an appeal path before public rollout.
- Reports must remain private. The UI should discourage public accusations and should never expose reporter identity to the reported player.
- Guest users may use game-level protection and report flows only where the server can authenticate the game participant; guest reports are not a substitute for verified account enforcement.

## Known release gate

The repository has a migration-history mismatch between the hosted database ledger and the checked-in migration files. Do not apply, reset, repair, or push the hosted database schema as part of this feature batch until the schema recovery artifact is reviewed and the clean-install path is confirmed. Isolated database CI is useful evidence but does not prove that the production project has every anti-cheat migration applied.

## Acceptance checklist

1. Invalid moves, wrong-turn attempts, foreign-game attempts, and request floods are rejected server-side.
2. A normal legal game does not create a violation event.
3. A player can submit at most one report per game; the UI confirms that a report is not an automatic sanction.
4. PGN integrity audit is only available after the game completes and is labelled as a record check.
5. Stockfish review is user-triggered after game completion and cannot directly create a sanction.
6. No device fingerprinting, keylogging, screen capture, microphone/camera access, or location collection is introduced.
7. Reports and security evidence are not public; client roles cannot read or mutate protected anti-cheat tables directly.
8. The settings page explains the data boundary and the preliminary nature of engine comparisons.
9. Retention periods, authorized reviewer workflow, and appeals are specified before enabling real moderation sanctions at scale.
