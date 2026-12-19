# Changelog

## 0.20.0 — PWA deployment and release metadata

- Resolve service-worker registration from Vite's configured base path instead of hard-coding the site root.
- Make the PWA manifest start URL, scope and icon relative to the manifest location so sub-path deployments work.
- Scope the service worker to its registered application path and avoid intercepting requests belonging to sibling applications.
- Replace the previous cache during activation only when it belongs to CHECKMATE ARENA; unrelated caches on the same origin are preserved.
- Version the app-shell cache so updated deployments refresh the offline shell.
- Bring package and README version metadata into agreement.
- Correct the documented Stockfish.js Lite release to 19.0.1, which matches the pinned worker size and SHA-256 verification values.
