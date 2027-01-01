# Veyra Chess — browser automation and Vercel preview setup

## Automated browser coverage

The Playwright suite runs in GitHub Actions on pull requests targeting `main`:
- Desktop Chromium: Analysis Studio square-click move, HTML drag-and-drop move and compact viewport bounds.
- Mobile Chromium emulation (Pixel 7 profile): touch-to-move, CDP touch drag and portrait viewport bounds.
- Game Review 5.0: PGN import, Stockfish report generation, retry mode, all four promotion choices, underpromotion by tap and drag.
- Failure artifacts: screenshots, video, trace and HTML report (7-day retention).

These are real browser-engine tests in CI, but Pixel 7 is a device emulation profile, not a physical phone. They do not certify native Android/iOS performance.

Run locally:
```bash
npm install
npx playwright install chromium
npm run test:e2e
```

## Test a deployed URL

`playwright.config.ts` accepts `BASE_URL` or `PLAYWRIGHT_BASE_URL`. When one is set, Playwright does not start the local Vite server and instead tests that URL.

The `.github/workflows/vercel-preview-e2e.yml` workflow listens for Vercel's `vercel.deployment.success` repository dispatch event and tests the exact deployed commit and URL. GitHub only runs repository-dispatch workflows that exist on the default branch, so this hook becomes active after the workflow file is merged to `main`. If the Vercel preview is protected, configure the GitHub Actions secret `VERCEL_AUTOMATION_BYPASS_SECRET` with the project's Vercel automation bypass secret; never commit that value.

## Enable Vercel Git integration

The Vercel team currently has no project linked to `reti1111/musical-broccoli`. Project creation through the connected Vercel account was rejected because the Vercel GitHub App is not installed or does not have repository access.

1. Open the Vercel dashboard and choose **Add New → Project**.
2. Connect the GitHub account that owns `reti1111/musical-broccoli`.
3. If the repository is missing, choose **Configure GitHub App / Adjust GitHub App Permissions** and grant Vercel access to this repository.
4. Import `reti1111/musical-broccoli` into the **VEYRA** team as `veyra-chess`.
5. Keep the root directory at the repository root. Use the Vite framework preset, build command `npm run build`, output directory `dist`, and no custom base path.
6. Leave production deployment targeting `main`. PR/feature branch builds should be Preview deployments.

After the project is linked, every push to the feature branch should create a Vercel Preview URL. The connected Vercel GitHub App also reports the deployment URL/status on the pull request.

Official guide: https://vercel.com/docs/git/vercel-for-github

## Physical-device acceptance

After the preview exists, open its HTTPS URL on a real Android phone and, if available, a real iPhone/iPad. Record device model, OS version and browser version. Run the 30-minute protocol in `docs/BROWSER_ACCEPTANCE_0.28.md`. Do not mark physical touch, rotation, memory or battery performance as passed based on Playwright emulation.
