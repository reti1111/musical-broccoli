# Veyra Chess 0.28 — Product and technical gap audit

Audit date: 2026-12-28  
Reviewed branch: feature/lichess-board-play-and-board-themes  
Pull request: #17 (draft; not merged)

This audit distinguishes implemented code, automated verification and browser-level verification. A passing source test does not prove that an OAuth flow, remote API, engine worker or responsive layout has been exercised in a real browser.

## Executive summary

Veyra has grown beyond the original local chess prototype. The most substantial current systems are:
- local standard chess, clocks, bots and eight two-player variants;
- a Stockfish-backed Analysis Studio with engine configuration, MultiPV, variations, annotations, game graph, opening explorer, Cloud Eval and Syzygy;
- Stockfish Game Review with ACPL, candidate comparisons, tactical board annotations and retry;
- Supabase-backed guest online play, clubs and tournaments;
- academy, daily puzzles, personal mistake training and endgame lessons.

The main quality risks are now engine-result correctness, gaps between the UI claims and real runtime verification, and training-content depth. The next best work is not another large navigation area; it is correctness, real browser checks and better study material.

## 1. Analysis Studio audit

### Present
- Board move input, drag-and-drop, promotion, orientation, history navigation and position editor.
- Engine selector: automatic Stockfish Dev → Lite fallback, Lite single-thread, Lite multi-thread and ASM-JS.
- Engine depth, duration, MultiPV, thread and Hash settings.
- Evaluation bar, candidate arrows, user arrows/circles, shortcuts and automatic analysis.
- FEN/PGN import/export, local notes and saved variation branches.
- Clickable game graph.
- Lichess Cloud Eval, Masters/Lichess Opening Explorer, rated Lichess Opening Explorer and Syzygy tablebase for up to seven pieces.

### Correctness defects found and addressed in this change set
1. Mate-score conversion referenced an undefined side-to-move variable. The build caught it. Shared, typed score and mate perspective helpers now convert the UCI side-to-move score to White's perspective.
2. The Analysis Studio parsed UCI info lines separately from Game Review and accepted bound scores. It now uses the shared parser, which rejects lowerbound/upperbound records and malformed PV first moves.
3. Candidate ranks from different depths could remain in the same map. The candidate map now clears when a deeper iteration starts and only presents candidates from the current deepest iteration.
4. The analysis cache namespace was versioned so cached candidate records from the earlier parser are not reused.
5. Explorer and Syzygy requests used to be sequential. They now settle independently, so one failed endpoint does not hide a successful response from the other.
6. Switching the Explorer source aborts the previous request. A missing Lichess token is reported as an Explorer-specific failure while the independent tablebase request can still complete.

### Remaining Analysis Studio gaps
- PGN export serializes saved branches as standard RAV alternatives when their starting FEN can be anchored to the mainline or a parent branch. The importer now parses recursive external RAV alternatives, attaches nested branches to their parent move, validates SAN legality and preserves the mainline PGN/comments. Imported branch comments/NAG metadata are not yet represented as editable per-move study annotations.
- Analysis Studio now offers a direct handoff from the displayed position (including a historical position or variation preview) to a bot game. The full FEN and side to move are retained; the game history/repetition record is intentionally restarted from that FEN. Terminal positions are disabled, and the active Lichess live-game guard is respected.
- The graph samples up to about 80 positions with a short per-position search; it is a trend view, not a full-depth review of every ply.
- Cloud Eval and Opening Explorer require network access and are subject to upstream cache, rate-limit and availability behavior.
- Syzygy is standard-chess only and only covers positions within the tablebase piece limit.
- Stockfish analysis is standard chess. Variant positions do not have an equivalent variant-aware engine path.
- Real Stockfish Dev startup, NNUE streaming, COOP/COEP isolation and multi-thread behavior still require a deployed preview and browser verification.

## 2. Game Review audit

### Present
- Stockfish Dev → Lite managed worker, per-ply analysis, bounded deeper verification for significant swings and cache support.
- MultiPV 3 candidate comparisons.
- White/Black ACPL and estimated opening/middlegame/endgame summaries.
- Interactive pre-move board with separate played-move and best-move arrows.
- Fork, pin, skewer, check, capture and promotion motif annotations with target squares.
- Retry workflow with progressive hints.
- Move-quality labels with conservative Brilliant-sacrifice validation.

### Added in this change set
- Critical-moment navigator: up to eight largest evaluation losses of at least 80 cp, ordered by severity and linked to the corresponding pre-move position.
- The panel explicitly states that the threshold is a review aid, not proof that a move alone determined the game.
- Corrected the visible engine selector label to Stockfish 20 Dev → Stockfish 19 Lite fallback.
- Added the missing TypeScript declaration for tactical target squares.

### Remaining Game Review gaps
- Coach explanations remain rule-based and should not be presented as a full strategic natural-language explanation. The review now exposes same-depth MultiPV candidate lines (3 by default, optional 5), full returned candidate continuations, the strongest reply line and each alternative's centipawn difference from the top candidate.
- Phase classification is approximate and should remain labelled as such.
- ACPL is transparent and reproducible, but it is not a proprietary accuracy formula or a playing-strength rating.
- A guided autoplay controller, per-move NAG/comment import, and a stronger engine-backed strategic explanation layer remain useful follow-ups. Changing MultiPV invalidates partial-resume compatibility so reports cannot mix candidate counts.

## 3. Play and online audit

### Present
- Standard legal chess and clocks.
- Fifty bot presets using one Stockfish Lite engine with varied settings; these are not separate trained personalities or measured Elo opponents.
- Eight variants for local two-player play; variant bot support is not claimed.
- Supabase guest Arena, friend/private rooms, game history, reconnect state synchronization, draw/resign actions and tournament workflows.
- Lichess Board API server play with a fair-play navigation guard.
- Clubs with discovery, creation, open/approval membership, member management and role controls.

### Remaining play and online gaps
- A Vercel preview is not available until the repository is connected to the Vercel team and the deployment reaches READY.
- Real two-browser tests are still required for guest matchmaking, reconnect, clock synchronization, tournament pairing and club membership flows.
- Lichess OAuth and live Board API reconnect/completion need interactive browser verification.
- Google/GitHub/Discord identity linking depends on Supabase provider setup and must not be described as ready until configured and tested.
- Chess.com PubAPI is read-only; it cannot host Veyra-submitted live games.

## 4. Learning and content audit

### Present
- Original courses and searchable lessons.
- Opening repertoire and gambit library.
- 730 daily positions across the 2026–2027 calendar, all validated as legal mate-in-one solutions.
- Tactical arena, Puzzle Rush, personal mistake training, weekly training and four introductory endgame lessons.

### Confirmed content gaps
- The 730 daily puzzle bank currently has two main themes: queen mate and rook mate. Calendar coverage is broad, but tactical variety is not.
- Personal mistake training can add positions from the user's own Game Review, but it does not replace a curated multi-theme tactical curriculum.
- Endgame Lab includes queen mate, rook mate, promotion, king activity and a Syzygy-guided bishop-and-knight sparring mode. The KBNK mode validates each White move, automatically plays Black's strongest tablebase reply, highlights the bishop-colour mating corner and displays a live technique stage; additional staged positions and a full narrated course remain open.
- Veyra Coach is local rule-based guidance, not a configured generative AI service.

### Recommended content order
1. Add a tablebase-validated bishop-and-knight-versus-king course, emphasizing the correct bishop-colour corner and king/knight coordination.
2. Add a diverse multi-move tactical bank with motifs such as fork, pin, skewer, deflection, clearance, zwischenzug, back-rank mate and promotion tactics.
3. Validate every imported puzzle's legal solution line and source licence before bundling it.

## 5. Performance, reliability and documentation

### Present
- Engine workers have cancellation and bounded startup/search timeouts.
- Stockfish Dev uses a pinned build and matching NNUE checksum; Lite fallback remains available.
- Cache entries have a TTL and size bound.
- CI runs tests and the production build.
- Club RLS and RPC privilege checks were applied to the linked Supabase project.

### Remaining
- Complete manual browser verification for desktop and mobile.
- Confirm memory use and responsiveness for Lite multi-thread and ASM-JS on lower-end devices.
- Add performance budgets for initial JavaScript, engine startup and long Game Review runs.
- Keep the README aligned with the current release and accurately document which services require configuration.

## 6. ASHINA 8.8.8 archive review

The uploaded archive was reviewed as a reference, not transplanted wholesale. It contains browser-extension-specific engine/model assets, opening books, analysis/review UI and integration code. Several model assets are large enough to undermine Veyra's lightweight startup goal, and extension-specific fair-play avoidance components are not appropriate to carry into Veyra. No such avoidance code was copied. The safe design lessons were limited to analysis organization, engine lifecycle, book metadata and review workflow ideas.

## 7. Validation and release gates

- Automated regression coverage has been expanded for score perspective, mate perspective, UCI bound rejection, same-depth MultiPV, independent Explorer/Syzygy handling and critical-moment navigation.
- The last completed CI attempt exposed stale cache-key expectations and a missing helper export in the new tests. Those source/test mismatches were corrected; the latest head still requires a fresh completed CI run.
- The production build must pass before this PR can be considered ready.
- This PR remains draft and unmerged.
- Browser verification is still outstanding for engine runtime, OAuth, live online play, clubs and responsive layout.

## 8. Recommended next engineering order

1. Finish the current Analysis Studio/Game Review correctness patch and obtain a clean CI run.
2. Deploy a Vercel preview and run real browser acceptance tests.
3. Expand the live Syzygy-guided KBNK practice with more staged positions, guided checkpoints and move-by-move explanations.
4. Build the multi-theme multi-move tactical bank with legal-line validation.
5. Add PGN annotation/comment/NAG export and continue-from-position-vs-bot workflow.

## 9. Incremental coverage added after the 0.28 audit

### Added in the latest development commits
- Analysis Studio exports mainline PGN with position notes as PGN comments. Saved branches are now serialized as standard RAV alternatives when their start position can be anchored to the mainline or a parent branch. Portable Veyra comment directives remain for metadata round-tripping and for unanchored branches. Arbitrary external RAV-tree import and NAG export remain open.
- Game Review now summarizes archived opening repertoire by longest matching catalogue prefix, counts games per opening, distinguishes complete catalogue-line matches from early deviations, and reports the first observed divergence. It does not yet calculate engine-based opening novelty quality, score trend by repertoire, or color-specific user win rates.
- Game Review coach cards now show the saved engine continuation and a heuristic scan for attacked pieces that lack same-side defenders. This scan is explanatory only; it does not calculate exchange sequences or replace Stockfish.
- Bot moves now request up to three MultiPV candidates and apply a bounded style preference within a 55 cp window of the engine's best candidate. This produces modest style variation but does not create distinct trained personalities or measured Elo ratings.
- Tactics Arena now includes a legal multi-move knight-fork sequence (Nc7+, Ke7, Nxa8) and includes it in the existing rotating daily tactic selection.

### Still open
- Arbitrary external RAV-tree import, PGN NAG export and more complete branch/comment editing.
- Engine-backed repertoire quality, opening transposition grouping and color-specific performance.
- A large curated multi-theme, multi-move puzzle bank with source/license metadata and validated full solution trees. The 730 calendar bank remains mainly mate-in-one.
- Add more staged KBNK positions and a full guided lesson sequence; the current update adds a bishop-colour-derived target-corner overlay, a live stage label, and explanatory technique guidance. Verify the live tablebase API in deployed browsers.
- Real two-browser tests for Arena reconnect, clocks, club membership and Lichess live play.
- Actual mobile-device testing at small widths and low-memory devices; CSS/CI checks alone cannot certify physical-device behavior.

- The bot roster now contains 50 uniquely identified profiles. They share the same Stockfish engine; a bounded MultiPV selector adds modest style cues for a subset of profiles. Displayed ratings are catalogue difficulty labels, not independently measured Elo.
- Tactics Arena now includes multi-move fork and absolute-pin exercises plus a rook-file pin sequence, alongside the existing Legal trap and Opera Game sequences. Puzzle Rush consumes this expanded arena automatically. This is a small curated supplement, not yet the broad licensed multi-theme daily puzzle curriculum.


## 10. Latest implementation and validation gates (2026-12-29)

- Fixed the malformed readVeyraPgnVariations loop that caused the latest CI failure.
- Added recursive standard RAV import for external PGN files. Mainline SAN is validated with chess.js; top-level alternatives are stored against their starting FEN; nested alternatives retain parent branch IDs and parent move indices. Malformed parentheses and illegal SAN are rejected rather than silently discarded.
- Added Analysis Studio → bot arena handoff. The currently displayed FEN and side to move are transferred; terminal positions are disabled and the active Lichess live-game guard remains authoritative.
- Game Review now allows MultiPV 3 or 5. Each candidate's SAN continuation and centipawn difference from the best candidate are displayed. The MultiPV setting is part of the analysis cache key and partial reports cannot resume across different candidate counts.
- Added source-level responsive checks for mobile board layouts, touch input, analysis layout and engine workload controls. These checks are not physical Android acceptance tests.
- Added docs/BROWSER_ACCEPTANCE_0.28.md with two-profile Arena/Clubs/Lichess scenarios and Android viewport/performance checks.

### Still blocked / not claimed as passed

- Current Vercel team has no Git-linked project for this repository and there is no feature-branch preview deployment. Real Arena/Clubs/Lichess two-browser testing therefore remains blocked.
- The connected browser extension is unavailable in the current session. Two independent authenticated browser profiles and two independently authorized Lichess accounts are also required for full live acceptance.
- Physical Android interaction, memory, long-task and Stockfish fallback measurements have not been run.
- The first CI attempt on head f6666b1 failed because of the PGN helper syntax error; the fix and new regression tests are now committed. Wait for the workflow associated with the latest branch head before treating automated checks as green.

### Guided playback follow-up — Game Review 4.3
- Added a move-by-move autoplay controller to the interactive review board.
- Playback supports pause/resume, restart from the first reviewed ply, and three pacing options (600 ms, 1.2 s, 2 s).
- Manual move selection, graph navigation, PGN replacement and a new analysis run stop autoplay so the controller does not fight user navigation.
- Playback uses already-verified report positions; it does not launch extra engine searches or increase Stockfish CPU use.
- Source regression coverage verifies timer cleanup, end-of-report stop behavior and the visible controls. Browser interaction and accessibility acceptance remain pending.


## 2026-12-29 follow-up — touch recovery, Cloud Eval and Game Review 5.0

- Shared board input now clears stale touch click suppression on the next pointer gesture. This addresses a browser-event edge case at source level; it is not a substitute for Android hardware verification.
- Analysis Studio checks the Cloud Eval response FEN against the exact requested position and ignores a response after its AbortController has been cancelled.
- Game Review retry mode supports all four promotion pieces for both tap and drag.
- Regression suite on implementation commit `f31ecd81cd1f4752f8e5a07cc1c3b3781178bb4c`: **253 tests passed, zero failed**. TypeScript and production build passed in GitHub Actions run [52559086729](https://github.com/reti1111/musical-broccoli/actions/runs/52559086729).
- Remaining release gates: real physical-device interaction/performance; browser acceptance for Analysis Studio and Game Review; two-independent-profile Guest online match and reconnect; live Lichess Board API; Vercel preview; and Supabase migration-history reproducibility.


## 11. Training and study expansion (2026-12-29)

- Added a dedicated Tactics Lab separate from the daily mate-in-one calendar. It currently contains three legal multi-ply examples: a knight fork, an absolute pin and a rook-file tactic. The curated lines are checked with chess.js regression tests; this is a small high-quality starter set, not yet a large daily tactical bank.
- Added an interactive master-game study library with Morphy's Opera Game and Anderssen's Immortal Game. Each record includes replayable PGN, annotated checkpoints, local bookmark/note storage and PGN export. Game legality and final checkmate are covered by automated tests.
- Player Center now shows White/Black outcome splits and common opening tags/prefixes derived from the local PGN archive. It explicitly avoids inferring missing player color, outcome, engine accuracy or Elo.
- Added a separate king-and-pawn activity lesson to Endgame Lab. Existing KBNK sparring still depends on the external Syzygy tablebase; the new lesson is an introductory local exercise.
- Existing Opening Explorer coverage is retained: the Study Center's 25-line repertoire and Analysis Studio's live Masters/Lichess explorer. A broader statistics-rich opening explorer and larger annotated study catalog remain future work.
- Validation gate: the new tactical and master PGNs, TypeScript build, full regression suite and Playwright checks must all pass on the updated PR head. No physical-device or live external API acceptance is implied by source tests.


## 2027-01-02 follow-up — evaluation graph UCI score validation

- The Analysis Studio game-evaluation graph now uses the shared UCI info-line parser through `parseUciGraphEvaluation` rather than extracting `score cp` / `score mate` with a separate regular expression.
- UCI `lowerbound` and `upperbound` records are rejected by the shared parser and are no longer plotted as exact position evaluations.
- Regression coverage checks both bound types, exact centipawn scores for White and Black to move, mate-score conversion, and Analysis Studio integration.
- The focused isolated Node test harness passed. Full repository `npm test`, production build and Playwright CI for the latest PR head remain pending; no passing result is claimed for the new PR-head commits.
