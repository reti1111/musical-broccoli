# Veyra Tactics 2.0 — Open puzzle import

## Source and licence

The importer targets the official Lichess open puzzle database. Lichess publishes database exports under CC0-1.0. The source records include a puzzle ID, FEN, UCI move sequence, rating, rating deviation, popularity, play count, themes, game URL, and opening tags.

- Source: https://database.lichess.org/
- Dataset schema and snapshot information: https://huggingface.co/datasets/Lichess/chess-puzzles
- Licence: CC0-1.0

Keep the generated manifest's source, source URL, licence, puzzle ID, and source game URL. Do not imply that Lichess endorses Veyra.

## Important move-order rule

The source FEN is the position **before the opponent's setup move**. The first UCI move in `Moves` is played automatically by the opponent. The player's puzzle position is the FEN **after applying that first move**. The remaining UCI moves are the validated solution line. The importer converts the line to SAN and rejects illegal moves, invalid FENs, unsupported tactical tags, and lines that do not contain at least two player moves plus an opponent reply.

## Generate a balanced offline pack

Download the official `lichess_db_puzzle.csv.zst` from the database page, then stream it through Zstandard without expanding the whole source file to disk:

```bash
mkdir -p public/data
zstd -dc lichess_db_puzzle.csv.zst | node scripts/import-lichess-puzzles.mjs --limit=1200 > public/data/veyra-tactics-v1.json
```

Optional filters:

- `--min-rating=700` / `--max-rating=2800`
- `--min-popularity=40`
- `--min-plays=20`
- `--pool-per-group=80`
- `--limit=1200` (hard cap 5000)

The importer retains only a bounded candidate pool per tactical-theme/rating-band group, then round-robins across groups. This avoids shipping millions of puzzles to the browser and reduces domination by a single theme or rating band.

## Verification and release gates

Run `npm test` after importing. The pipeline tests cover quoted CSV fields, source move-order semantics, legal SAN reconstruction, illegal-line rejection, unsupported tags, quality scoring, and balanced deterministic selection.

Before shipping a generated pack:

1. Check `stats.exported`, `stats.rejectionReasons`, and the theme/rating distribution.
2. Validate the complete pack again in CI.
3. Keep the original source ID and licence metadata in every release artifact.
4. Do not claim every puzzle has a unique solution in all edge cases. Lichess documents that mate-in-one puzzles can have multiple mating moves.
5. Keep the full dataset out of the app bundle. Ship only the compact curated JSON pack or fetch a pack on demand.
