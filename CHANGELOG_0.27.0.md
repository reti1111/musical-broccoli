# Veyra Chess 0.27.0 — Online servers, account links and board styles

## Added

- Reorganized the main navigation into Oyna, Öğren, Analiz, Topluluk and Hesap groups.
- Added a dedicated Hesap bağlantıları page to the main navigation and home menu.
- Added four original board palettes: Turnuva, Karbon, Buz and Gül. Existing palettes remain available.
- Expanded the piece appearance selector to six glyph treatments: Classic, Minimal, Neo, Merida, Pixel and Alpha. These are font/glyph treatments, not bundled third-party SVG artwork.
- Added a server selector to Çevrim içi satranç:
  - **Veyra Arena:** existing anonymous guest matchmaking on Veyra's own Supabase-backed server. No registered Veyra account, email or password is required. Supabase still creates a temporary anonymous technical session.
  - **Lichess server:** a connected Lichess account can create a seek and play the resulting game on Lichess through the official Board API.
- Lichess OAuth now requests the `board:play` permission. Existing connections may need to be re-authorized with the new permission.
- Lichess Board API mode includes live event/game NDJSON streams, legal move selection, promotion choice, clocks, resignation and a link to the Lichess game.
- While a Lichess game is active, Veyra blocks navigation to its own analysis/help pages across tabs and can reconnect to the active game after a page refresh. The account page remains accessible for reauthorization. This is a fair-play safeguard, not a complete anti-cheat system.
- Analysis Studio now offers Lichess Cloud Eval for cached positions, with cloud principal variations that can be previewed on the analysis board.
- Opening Explorer can switch between the Masters database and rated Lichess games (Blitz/Rapid/Classical, rating bands 1600–2500), using the linked Lichess token for the latter.
- Added optional Google, GitHub and Discord identity linking to the Veyra account. These are Veyra sign-in identities, not chess-server integrations.
- External Lichess and Chess.com game imports are routed into the Veyra local archive with provider IDs used for duplicate checks.

## Important platform limits

- Lichess Board API quick pairing supports Rapid, Classical and Correspondence time controls. This first UI exposes 10+0 and 15+10 Rapid only.
- Lichess prohibits engine assistance and outside help during normal-account Board API games. The Lichess play view deliberately contains no engine, hint, move recommendation or auto-move controls.
- Chess.com PubAPI is read-only. It can provide public profile/game data, but it does not let Veyra submit moves or play games on Chess.com's servers.
- Google, GitHub and Discord identity linking requires each provider to be configured under Supabase Authentication → Providers. Supabase manual identity linking (currently beta) must also be enabled. The final remaining sign-in identity cannot be unlinked.
- The four added board palettes are original Veyra palettes, not copied Chess.com assets. Piece presets are Unicode glyph/font styles; fully bespoke local SVG piece artwork is a separate future task.
- The menu is inspired by common chess-portal navigation patterns, but does not reuse Chess.com logos, exact UI artwork, sound effects, piece designs or proprietary palette assets.

## Verification status

- Source changes are committed on branch `feature/lichess-board-play-and-board-themes`.
- Lichess Cloud Eval is a cache lookup, not a replacement for local Stockfish. A 404 means the position is not cached.
- Lichess rated-game Opening Explorer requires a valid linked Lichess token; Masters remains available without a linked account.
- GitHub Actions regression tests and the production build pass on the current feature branch. Browser-based OAuth callbacks, a real Lichess live game, and Supabase social-provider configuration still require interactive verification.
- Social provider readiness depends on the Supabase dashboard configuration described above.

## Validation additions
- Added focused regression coverage for Lichess Board API authorization, seek/event stream ordering, legal move submission, reconnect persistence and fair-play navigation guards.
- Repository CI now runs the regression suite and production build on pull requests and pushes to `main`.
