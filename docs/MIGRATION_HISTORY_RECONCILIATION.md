# Supabase migration history reconciliation

Audit date: 2027-01-01  
Project: Veyra Chess Supabase project  
Branch audited: `feature/lichess-board-play-and-board-themes`  
Branch commit: `922ecddadf5a24a5def10047ec846dc9405a96de`

## Verified current state

The live Supabase migration ledger contains **51 applied records**. The audited GitHub branch contains **38 SQL migration files**.

| Classification | Count |
|---|---:|
| Exact version + name matches | 25 |
| Same migration name, different version prefix | 8 |
| Remote ledger records with no same-name local SQL file | 18 |
| Local SQL files with no same-name remote ledger record | 5 |
| **Total remote records** | **51** |
| **Total local SQL files** | **38** |

The 12 Swiss/tournament migration filename mappings documented in `MIGRATION_LEDGER_RECOVERY_2027-01-01.md` are now aligned. The remaining eight version drifts concern the following migrations:

| Remote version | Name | Local filename |
|---|---|---|
| 20261220103806 | create_friend_tactics_duels | 20261220100000_create_friend_tactics_duels.sql |
| 20261220105345 | add_friend_presence_tracking | 20261220120000_add_friend_presence_tracking.sql |
| 20261220105749 | create_private_game_rooms | 20261220133000_create_private_game_rooms.sql |
| 20261220110436 | add_live_game_social | 20261220150000_add_live_game_social.sql |
| 20261220110713 | harden_live_social_rls | 20261220153000_harden_live_social_rls.sql |
| 20261220130044 | anti_cheat_foundation | 20261220220000_anti_cheat_foundation.sql |
| 20261220131855 | veyra_engine_guard_engine_reviews | 20261220224000_veyra_engine_guard_engine_reviews.sql |
| 20261220133108 | veyra_platform_integrity_indexes_and_policy | 20261220225000_veyra_platform_integrity_indexes_and_policy.sql |

The 18 remote-only records are listed in full in `MIGRATION_LEDGER_RECOVERY_2027-01-01.md`. The five local-only files are also listed there. A same-name/version comparison is metadata-only; it does not prove SQL equivalence.

A read-only query against the linked database confirmed PostgreSQL **17.12**, with **730 rows** in `public.daily_puzzle_bank` and **730 rows** in `public.daily_puzzles`.

## Interpretation

This is a migration-history and source-reproducibility mismatch. It is **not** evidence that the currently running database is damaged. The live ledger stores migration version/name metadata, not original SQL text. The missing foundational SQL cannot be recreated byte-for-byte from ledger rows alone.

The previous version of this document described 13 exact matches and 20 timestamp drifts. Those counts predated the Swiss filename reconciliation and are superseded by the current 25 exact / 8 drift audit above.

## Recovery workflow

The repository includes `.github/workflows/schema-recovery.yml`, a manually triggered, read-only export and restore check. It exports:

- Application schema SQL.
- The two daily-puzzle seed tables.
- Remote migration version/name metadata.

It restores those exports into a temporary PostgreSQL 17 service and verifies the two puzzle tables each contain 730 rows. This is a **current-schema snapshot restore**, not a replay of the historical 51 migration files. It does not prove that the original migration chain can recreate the database from empty state.

The workflow requires the GitHub Actions repository secret `SUPABASE_DB_URL`. The secret is not available in this chat session and must not be pasted into chat. The workflow has not been dispatched from this session; no schema export or empty-database restore pass is claimed here.

## Required next steps

1. Obtain the missing historical SQL from a trusted backup or earlier source if available.
2. Run the existing schema-recovery workflow from GitHub Actions after the repository owner has configured `SUPABASE_DB_URL`.
3. Preserve the workflow's SQL export and puzzle data as a baseline snapshot; do not present it as recovered historical migration source.
4. Compare all repository migrations with the exported live schema: tables, columns, constraints, indexes, functions, triggers, RLS policies, grants and data separately.
5. Resolve the eight timestamp drifts only after proving the SQL is identical to the corresponding applied migration and confirming dependency order.
6. Determine whether each local-only migration is unapplied, superseded or represented by a differently named remote migration.
7. Prove a clean installation in a disposable PostgreSQL/Supabase environment before planning any production history repair.

## Safety boundary

No production schema, data, migration ledger, RLS policy or database setting was changed during this audit. Do not use `migration repair`, `apply_migration`, `db push`, reset or direct ledger edits as a shortcut. PR #17 remains a draft and has not been merged or deployed.
