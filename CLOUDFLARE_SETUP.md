# VEYRA CHESS — Cloudflare Pages setup

The GitHub Pages deployment remains the production site until the Cloudflare deployment has been verified.

## One-time account setup

1. In Cloudflare, create an Account API token with **Cloudflare Pages: Edit** permission.
2. Copy the Cloudflare account ID from the account overview.
3. In this GitHub repository, open **Settings → Secrets and variables → Actions**.
4. Add these repository secrets:
   - `CLOUDFLARE_API_TOKEN`
   - `CLOUDFLARE_ACCOUNT_ID`
5. Open **Actions → Deploy VEYRA CHESS to Cloudflare Pages → Run workflow**.

The workflow creates the Pages project named `veyra-chess` if needed, runs the regression suite, builds the app at the domain root, and deploys it to the `main` production branch.

If the project name is already taken in Cloudflare, change `veyra-chess` consistently in `.github/workflows/deploy-cloudflare.yml` before the first deployment.

## Why these headers exist

The generated `public/_headers` file sets:

- `Cross-Origin-Opener-Policy: same-origin`
- `Cross-Origin-Embedder-Policy: require-corp`
- `Origin-Agent-Cluster: ?1`

These headers are required for the cross-origin-isolated browser environment used by threaded WebAssembly engines. The Cloudflare Pages build copies `public/_headers` into `dist/_headers`.

## Safety and rollout

- Do not delete or disable the existing GitHub Pages workflow.
- Do not change the public production link until the Cloudflare deployment, OAuth redirects, Supabase online flows, and engine worker have been checked in a real browser.
- Stockfish 19 Lite remains the active fallback until the Stockfish Dev worker and its matching NNUE network are integrated and verified.
- Never put Cloudflare tokens in source files, workflow YAML, or chat messages. Use repository secrets only.
