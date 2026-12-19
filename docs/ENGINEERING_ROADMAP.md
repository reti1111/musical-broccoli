# CHECKMATE ARENA — Engineering roadmap

This roadmap separates features that can be completed in the current static browser app from features that require a trusted backend or external registration. A feature is not considered complete merely because a screen or button exists.

## Delivery order

| Phase | Work | Acceptance criteria | Current state |
|---|---|---|---|
| 1. Reliability | Rules, clocks, promotion, archive, bot turn lifecycle, navigation, mobile and full-screen regression coverage | Automated tests pass; manual desktop and mobile smoke checklist passes; no console errors in core flows | Core rules have automated coverage; broader browser/device testing remains |
| 2. Architecture | Split the large app entry into game state, engine, persistence, routing and feature modules | Modules have explicit interfaces; no gameplay regression; tests remain green | Pending |
| 3. Computer opponents | Exercise every bot profile against legal positions; add style presets only where the engine can enforce them | No illegal move; deterministic fallback; measured strength bands are labelled as estimates | 50 Stockfish presets exist; calibration remains |
| 4. Game review | Run bounded Stockfish analysis over every ply and classify inaccuracies, mistakes, blunders and missed wins | Review is engine-backed, cancellable, reproducible and clearly distinguishes centipawn estimates from accuracy | Current full-game report is a lightweight local search, not full Stockfish review |
| 5. Tactics | Add a curated, licensed puzzle corpus, daily selection, themes and progress tracking | Source/license recorded; puzzle solutions verified; difficulty and theme metadata available | Small local starter set only |
| 6. Opening explorer | Add opening names/ECO and statistics from a documented data source | Source attribution, cache/rate-limit handling and legal move paths | Curated 25-opening guide exists; live explorer pending |
| 7. Academy | Expand interactive lessons and adaptive review | Lessons are original or properly licensed; progress survives refresh; every exercise has validated answers | 29 lessons and 63 topic themes exist |
| 8. Optional accounts | Finish Lichess OAuth client registration and test; keep Chess.com integration read-only unless its API permits more | No external passwords collected; token revocation and error states verified; privacy disclosures accurate | UI and flows exist; provider configuration and live verification remain |
| 9. Online play | Build authenticated game service, WebSocket transport, server-authoritative clocks/rules, reconnect and matchmaking | Two independent browsers complete a timed game; server rejects illegal moves; disconnect/reconnect tests pass | Not implemented; requires backend hosting |
| 10. Release quality | Accessibility, performance budgets, licensing, privacy, PWA and deployment checks | Release checklist passes on desktop and Android; dependency and asset licenses recorded; deployment URL verified | Partial; GitHub Pages is not yet confirmed deployed |

## Guardrails

- Do not copy ASHINA extension code, models, opening books or assets into this repository until provenance, license compatibility, security and mobile performance have been reviewed.
- Do not ship the 91 MB Maia3 ONNX model as a default mobile asset. Evaluate model size, runtime support, memory use and license separately.
- Do not describe the 50 Stockfish presets as 50 independent engines or as measured Elo ratings.
- Do not claim that online matchmaking, cloud synchronization, full Stockfish game review or verified external account linking works until the acceptance criteria above pass.
- Keep Chess.com profile access read-only unless an official supported API explicitly permits a requested action.
- Keep local play usable without registration. Accounts remain optional.

## Release blockers currently known

1. The latest standard CI run passed its regression and production build steps.
2. The GitHub Pages workflow also passed install, tests and build, but failed at **Configure GitHub Pages** because Pages is not enabled/configured for this repository. Enable GitHub Pages in repository Settings → Pages and select **GitHub Actions** as the build source, then rerun the deployment workflow.
3. The Lichess OAuth client identifier must be registered/configured with the provider before the live redirect can be considered verified.
4. No online-play backend exists yet.
