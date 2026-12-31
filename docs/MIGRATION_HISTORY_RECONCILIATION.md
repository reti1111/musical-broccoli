# Supabase migration history reconciliation

Audit date: 2026-12-31
Project: Veyra Chess Supabase project
Branch audited: `feature/lichess-board-play-and-board-themes`

## Current verified state

The live Supabase migration history contains 51 records. The repository contains 38 SQL migration files.

- 13 files match a live record by both version and name.
- 18 live records have no same-name SQL file in the repository.
- 20 live records have a same-name repository file, but the timestamp/version differs.
- 5 repository files have no same-name live record.

The live history and local file list were read independently. This is a migration-history mismatch, not proof that the live database schema itself is damaged.

## Why this is not repaired by editing the history table

Changing migration version rows or renaming SQL files would only alter migration bookkeeping. It would not recreate the SQL that is absent from the repository. In particular, the initial backend migrations are missing from the branch, so a clean database cannot yet be proven to build from the checked-in files.

The isolated database CI uses explicit SQL fixtures for its matchmaking test setup. Passing those tests does not prove that `supabase db reset` can build the entire application schema from an empty project.

## Required recovery sequence

1. Recover the original SQL for the missing live migrations from a trusted backup, prior repository revision, or Supabase schema export.
2. Compare each recovered migration against the current live schema and the existing repository files.
3. Resolve timestamp drift only after proving the SQL content is the same migration and preserving dependency order.
4. Identify repository-only migrations and determine whether they are intentionally unapplied, superseded, or accidentally omitted from production.
5. Assemble a clean migration chain in a disposable PostgreSQL/Supabase test environment.
6. Run a full empty-database reset and compare the resulting tables, columns, constraints, indexes, functions, triggers, RLS policies, and grants against the live schema.
7. Only after the clean reset passes, plan any production migration-history repair. Do not mark migrations applied or modify production history merely to silence the mismatch.

## Safety status

No production migration, schema, data, or migration-history row was changed during this audit. A production repair is intentionally not attempted until the missing SQL has been recovered and the clean-install test passes.
