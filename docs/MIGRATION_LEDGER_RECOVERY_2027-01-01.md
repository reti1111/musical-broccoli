# Supabase migration-ledger recovery — 2027-01-01

## Scope and safety

This is a read-only reconciliation of the linked Supabase project `musical-broccoli` (Postgres 17.12) against the feature branch. No SQL was applied to the hosted database, no migration history rows were edited, and no project branch was created.

The remote `supabase_migrations.schema_migrations` ledger contains **51 applied rows**. The feature branch contains **38 SQL migration files**.

## Swiss migration filenames restored

Twelve Swiss/tournament SQL files were renamed to the exact version/name recorded by the remote ledger. The SQL contents were copied unchanged; only the filename version prefix changed. The prior filenames were removed after each new filename was created.

| Remote applied filename | Previous repository filename |
|---|---|
| `20261220120307_create_swiss_tournament_system.sql` | `20261220160000_create_swiss_tournament_system.sql` |
| `20261220120600_atomic_tournament_registration.sql` | `20261220161000_atomic_tournament_registration.sql` |
| `20261220121245_tournament_championship_archive.sql` | `20261220173000_tournament_championship_archive.sql` |
| `20261220121910_veyra_swiss_engine_2.sql` | `20261220190000_veyra_swiss_engine_2.sql` |
| `20261220124908_tournament_checkin_and_withdrawals.sql` | `20261220210000_tournament_checkin_and_withdrawals.sql` |
| `20261220125024_allow_tournament_checkin_reopen.sql` | `20261220211000_allow_tournament_checkin_reopen.sql` |
| `20261220125101_atomic_tournament_checkin_start.sql` | `20261220212000_atomic_tournament_checkin_start.sql` |
| `20261220125254_close_tournament_registration_on_checkin.sql` | `20261220213000_close_tournament_registration_on_checkin.sql` |
| `20261220130404_tournament_advanced_tiebreakers.sql` | `20261220221000_tournament_advanced_tiebreakers.sql` |
| `20261220133505_veyra_active_tournament_withdrawal.sql` | `20261220235000_veyra_active_tournament_withdrawal.sql` |
| `20261220135237_veyra_swiss_no_repeat_and_withdrawal_reasons.sql` | `20261220240000_veyra_swiss_no_repeat_and_withdrawal_reasons.sql` |
| `20261220140656_veyra_tournament_adjudication_audit.sql` | `20261220243000_veyra_tournament_adjudication_audit.sql` |

The duplicate old filename for `atomic_tournament_checkin_start` was removed after the restored filename had been created. A product smoke test still referenced the previous filenames; those source assertions have been updated to the restored names.

## Remaining ledger drift

After the Swiss filename restoration:

- **25/51** remote rows have an exact version prefix in the repository.
- **33/51** remote migration names have a corresponding repository SQL file.
- **18 remote migrations have no matching SQL source file in the branch.**
- **8 name-matched files still have a version-prefix mismatch.**
- **5 repository SQL files have no same-name row in the remote applied ledger.**

### Remote migrations with no matching source file

```text
20261219222606_veyra_chess_core_backend
20261219222648_veyra_atomic_matchmaking
20261219222710_veyra_atomic_move_commit
20261219222721_veyra_match_clock_support
20261219222729_veyra_timeout_adjudication
20261219223212_veyra_auth_profile_bootstrap
20261220080709_veyra_social_verification_custom_matches_and_ratings
20261220080722_veyra_social_rpc_permissions
20261220081133_veyra_rating_time_control_classification
20261220083823_veyra_messages_and_support
20261220083836_veyra_friend_message_read_policy
20261220090755_veyra_missing_foreign_key_indexes
20261220092403_veyra_authoritative_timeout_adjudication
20261220092841_veyra_online_resign_draw_controls
20261220093103_veyra_validate_clock_for_online_controls
20261220123119_daily_puzzle_calendar_2026_2027
20261220123701_expand_daily_puzzle_bank_730
20261220124116_daily_puzzle_unique_solutions
```

### Name-matched files that still need version-prefix reconciliation

```text
remote 20261220103806_create_friend_tactics_duels
local  20261220100000_create_friend_tactics_duels.sql
remote 20261220105345_add_friend_presence_tracking
local  20261220120000_add_friend_presence_tracking.sql
remote 20261220105749_create_private_game_rooms
local  20261220133000_create_private_game_rooms.sql
remote 20261220110436_add_live_game_social
local  20261220150000_add_live_game_social.sql
remote 20261220110713_harden_live_social_rls
local  20261220153000_harden_live_social_rls.sql
remote 20261220130044_anti_cheat_foundation
local  20261220220000_anti_cheat_foundation.sql
remote 20261220131855_veyra_engine_guard_engine_reviews
local  20261220224000_veyra_engine_guard_engine_reviews.sql
remote 20261220133108_veyra_platform_integrity_indexes_and_policy
local  20261220225000_veyra_platform_integrity_indexes_and_policy.sql
```

### Repository-only files (not present under the same name in the remote ledger)

```text
20261220110000_add_tactics_duel_league_rewards.sql
20261220174000_tournament_foreign_key_indexes.sql
20261220200000_daily_puzzle_calendar.sql
20261220203000_expand_daily_puzzle_bank.sql
20261220223000_veyra_engine_guard_audits.sql
```

Do not assume repository-only files are disposable: their objects or data may have been incorporated into a differently named remote migration. Compare their SQL effects with the live schema before removing or reassigning them.

## What can and cannot be recovered from the remote ledger

The Supabase migration ledger stores migration **version and name metadata**, not the original SQL text. GitHub history and code search did not contain the missing foundational migration source files. Therefore, the missing SQL cannot be reconstructed byte-for-byte from the ledger alone.

The Swiss SQL sources are present in the repository and their filenames are now aligned with the 12 corresponding remote records. This restores the Swiss portion's filename/version mapping, but it does **not** make the entire migration history reproducible from an empty database.

## Safe next recovery sequence

The repository already contains a manual, read-only recovery workflow: `.github/workflows/schema-recovery.yml`. It exports the current application schema, the two daily-puzzle data tables and the remote migration ledger; restores the export into an ephemeral PostgreSQL 17 database; verifies the 730 puzzle rows; and runs `scripts/migration-history-audit.mjs`.

To run it, the repository owner must add `SUPABASE_DB_URL` under GitHub **Settings → Secrets and variables → Actions**, then open **Actions → Supabase schema recovery snapshot → Run workflow** and select this feature branch. The connection string must be stored as a GitHub secret and must not be pasted into chat. This workflow reads from the linked Supabase project and restores only into its temporary CI database; it does not alter the hosted project. I cannot dispatch it from this session because the available GitHub connection exposes repository reads and file writes, but not workflow-dispatch actions.

1. Run the existing schema-recovery workflow above, or export a schema-only snapshot from the linked remote project using the Supabase CLI, for example `supabase db dump --remote --schema public`, or use the current declarative-schema export workflow if the installed CLI supports it.
2. Keep that export as a **baseline snapshot**, not as a claim that it reproduces the historical SQL sequence. Preserve data migrations separately; schema dumps do not recover inserted puzzle-bank data or other DML.
3. Compare the snapshot against every repository migration and the five repository-only files. Reconcile table definitions, functions, triggers, indexes, RLS policies, grants, publications and data separately.
4. Build a disposable empty PostgreSQL test database and prove the proposed baseline + remaining migrations install cleanly. Do not test by resetting or altering the live Supabase project.
5. Only after the clean-install test passes should the team decide whether to keep a squashed baseline or reconstruct the original migration sequence from another source.

## Release gate

**Migration recovery is partial, not complete.** The 12 Swiss filename mappings are restored. The 18 missing SQL sources, 8 remaining timestamp mismatches, 5 repository-only files, full empty-database replay and data-migration verification are still open.

Do not run `supabase migration repair`, `apply_migration`, `db push`, a reset, or any other production schema/history mutation as a shortcut. No such production mutation was performed in this audit.
