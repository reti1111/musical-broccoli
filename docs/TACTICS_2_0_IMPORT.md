# Veyra Tactics 2.0 — Open puzzle import

## Source and licence

The importer targets the official Lichess open puzzle database. The official page currently lists 6,217,718 rated and tagged puzzles and identifies the export as CC0. The export is updated over time; record the source snapshot date in the generated release notes.

- Source: https://database.lichess.org/
- Dataset mirror/schema: https://huggingface.co/datasets/Lichess/chess-puzzles
- Licence: CC0-1.0

Keep the generated manifest's source, source URL, licence, puzzle ID, and source game URL. Preserve `DailyDate` when present (Unix milliseconds). Do not imply that Lichess endorses Veyra.

## Important move-order rule

The source FEN is the position **before the opponent's setup move**. The first UCI move in `Moves` is played automatically by the opponent. The player's puzzle position is the FEN **after applying that first move**. The remaining UCI moves are the validated solution line. The importer converts the full line to SAN and rejects illegal moves, invalid FENs, unsupported tactical tags, and lines that do not contain at least two player moves plus an opponent reply.

Lichess describes the player moves in a puzzle solution as “only moves”, with an exception for mate-in-one positions where multiple mating moves may be accepted. The release validator verifies the supplied solution line's legality and move order; it does not claim that every alternative legal move was exhaustively searched by a separate Veyra engine.

## Automated generation — preferred

The repository includes a GitHub Actions workflow:

`.github/workflows/build-tactics-pack.yml`

It downloads the official compressed database on a GitHub-hosted runner, streams it through the importer, requires exactly 1,200 puzzles, validates every source setup move and full UCI/SAN solution line, checks the rating/theme distribution, runs the project regression tests and production build, then commits the verified compact pack to the selected feature branch.

The workflow is triggered by relevant importer changes and can also be run manually from **GitHub → Actions → Build Veyra Tactics 2.0 pack → Run workflow**. It does not require downloading the 1.2 GB uncompressed CSV to the user's PC.

## Local/diagnostic import

If a developer already has the official `.csv.zst` file and Zstandard installed, it can be streamed without expanding the entire CSV to disk:

```bash
mkdir -p public/data
zstd -dc lichess_db_puzzle.csv.zst | node scripts/import-lichess-puzzles.mjs --limit=1200 > public/data/veyra-tactics-v1.json
node scripts/validate-tactics-pack.mjs public/data/veyra-tactics-v1.json --expected=1200
```

Optional filters:

- `--min-rating=700` / `--max-rating=2800`
- `--min-popularity=40`
- `--min-plays=20`
- `--pool-per-group=80`
- `--limit=1200` (hard cap 5000)

The importer keeps a bounded candidate pool per tactical-theme/rating-band group, then selects in rating-band rounds while rotating themes inside each band. This makes rating distribution the first balancing dimension and tactical themes the second. By default, it refuses to emit a short pack. Use `--allow-partial` only for diagnostics; partial output is not release-ready.

## Release validation

The strict validator requires:

1. Exactly 1,200 unique puzzle IDs and 1,200 unique board positions. Position deduplication uses the first four FEN fields (piece placement, side to move, castling rights and en-passant square), ignoring move counters.
2. CC0 provenance and source URLs.
3. A legal source FEN and legal opponent setup move, with the resulting FEN and side-to-move matching the stored puzzle position.
4. Every UCI move to be legal and to produce the stored SAN move, with alternating player moves and opponent replies.
5. At least two player moves and one opponent reply in each puzzle.
6. Five rating bands, each containing 16–24% of the pack.
7. At least 10 distinct tactical themes, with no single theme exceeding 20% of the collection.

Run `npm test` after importing. The pipeline tests cover quoted CSV fields, source move-order semantics, legal SAN reconstruction, illegal-line rejection, unsupported tags, quality scoring, daily metadata, and rating/theme balancing.

Do not claim every puzzle has a unique solution in all edge cases. Keep the full database out of the app bundle; ship only the compact curated JSON pack.
