# Supabase migration history reconciliation

Audit date: 2026-12-31
Project: Veyra Chess Supabase project
Branch audited: `feature/lichess-board-play-and-board-themes`

## Current verified state

The live Supabase migration history contains 51 records. The repository contains 38 SQL migration files. The comparison was repeated directly against the linked project and the current PR branch.

- 13 files match a live record by both version and name.
- 18 live records have no same-name SQL file in the repository.
- 20 live records have a same-name repository file, but the timestamp/version differs.
- 5 repository files have no same-name live record.
- The remote project is PostgreSQL 17.12.0.010 and currently contains 730 rows in `daily_puzzle_bank` and 730 rows in `daily_puzzles`.

The missing remote-only records are:

| Remote version | Migration name |
|---|---|
| 20261219222606 | veyra_chess_core_backend |
| 20261219222648 | veyra_atomic_matchmaking |
| 20261219222710 | veyra_atomic_move_commit |
| 20261219222721 | veyra_match_clock_support |
| 20261219222729 | veyra_timeout_adjudication |
| 20261219223212 | veyra_auth_profile_bootstrap |
| 20261220080709 | veyra_social_verification_custom_matches_and_ratings |
| 20261220080722 | veyra_social_rpc_permissions |
| 20261220081133 | veyra_rating_time_control_classification |
| 20261220083823 | veyra_messages_and_support |
| 20261220083836 | veyra_friend_message_read_policy |
| 20261220090755 | veyra_missing_foreign_key_indexes |
| 20261220092403 | veyra_authoritative_timeout_adjudication |
| 20261220092841 | veyra_online_resign_draw_controls |
| 20261220093103 | veyra_validate_clock_for_online_controls |
| 20261220123119 | daily_puzzle_calendar_2026_2027 |
| 20261220123701 | expand_daily_puzzle_bank_730 |
| 20261220124116 | daily_puzzle_unique_solutions |

The 20 same-name/different-version files and five repository-only files are recorded by the new `scripts/migration-history-audit.mjs` report generator. A check of the GitHub commit history for the original `20261219222606_veyra_chess_core_backend.sql` path returned no commits, so its original SQL is not recoverable from that path's history in this repository.

The 5 local-only filenames are:
- `20261220110000_add_tactics_duel_league_rewards.sql`
- `20261220174000_tournament_foreign_key_indexes.sql`
- `20261220200000_daily_puzzle_calendar.sql`
- `20261220203000_expand_daily_puzzle_bank.sql`
- `20261220223000_veyra_engine_guard_audits.sql`

The live history and local file list were read independently. This is a migration-history mismatch, not proof that the live database schema itself is damaged.

## Why this is not repaired by editing the history table

Changing migration version rows or renaming SQL files would only alter migration bookkeeping. It would not recreate the SQL that is absent from the repository. In particular, the initial backend migrations are missing from the branch, so a clean database cannot yet be proven to build from the checked-in files.

The isolated database CI uses explicit SQL fixtures for its matchmaking test setup. Passing those tests does not prove that `supabase db reset` can build the entire application schema from an empty project.

## Recovery tooling added

- `.github/workflows/schema-recovery.yml` is a manually triggered, read-only schema export plus empty-PostgreSQL restore workflow.
- It exports application schema SQL, the 730 daily-puzzle/calendar seed rows, and remote migration version/name metadata.
- It attempts to restore the schema and puzzle seed into an empty PostgreSQL 17 database and uploads the SQL/report evidence as a 14-day artifact.
- It does not change the live schema or the live migration history.
- The workflow requires a GitHub Actions repository secret named `SUPABASE_DB_URL`. That secret is not available to this chat session and must not be pasted into chat. The workflow has not been triggered, so no recovered schema dump or clean-restore pass is claimed.
- `scripts/migration-history-audit.mjs` and its regression test now compare local SQL filenames with the remote migration metadata.

## Required recovery sequence

1. Recover the original SQL for the missing live migrations from a trusted backup, prior repository revision, or Supabase schema export.
2. Compare each recovered migration against the current live schema and the existing repository files.
3. Resolve timestamp drift only after proving the SQL content is the same migration and preserving dependency order.
4. Identify repository-only migrations and determine whether they are intentionally unapplied, superseded, or accidentally omitted from production.
5. Assemble a clean migration chain in a disposable PostgreSQL/Supabase test environment.
6. Run a full empty-database reset and compare the resulting tables, columns, constraints, indexes, functions, triggers, RLS policies, and grants against the live schema.
7. Only after the clean reset passes, plan any production migration-history repair. Do not mark migrations applied or modify production history merely to silence the mismatch.

## Safety status

No production migration, schema, data, or migration-history row was changed during this audit. A production repair is intentionally not attempted until the missing SQL has been recovered and the clean-install test passes. The current isolated database workflow is still a targeted matchmaking fixture suite; it is not a full application-schema reset.
