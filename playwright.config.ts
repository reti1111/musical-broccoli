import { defineConfig, devices } from '@playwright/test';

const externalBaseURL = process.env.PLAYWRIGHT_BASE_URL ?? process.env.BASE_URL;
const baseURL = externalBaseURL ?? 'http://127.0.0.1:4173';
const webServerCommand = process.env.CI
  ? 'test -s dist/index.html || npm run build || exit $?; npm run preview -- --host 127.0.0.1 --port 4173 --strictPort'
  : 'npm run dev -- --host 127.0.0.1 --port 4173 --strictPort';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? [['list'], ['html', { outputFolder: 'playwright-report', open: 'never' }]] : 'list',
  timeout: 45_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    extraHTTPHeaders: process.env.VERCEL_AUTOMATION_BYPASS_SECRET
      ? { 'x-vercel-protection-bypass': process.env.VERCEL_AUTOMATION_BYPASS_SECRET }
      : undefined,
  },
  projects: [
    {
      name: 'chromium-desktop',
      testMatch: ['analysis-studio.spec.ts', 'personal-opening-explorer.spec.ts', 'archive-advanced.spec.ts', 'game-review.spec.ts', 'training-study.spec.ts', 'coach-stockfish.spec.ts', 'coach-learning.spec.ts', 'puzzle-streak.spec.ts', 'local-play-regression.spec.ts', 'offline.spec.ts'],
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'chromium-mobile',
      testMatch: ['mobile-board.spec.ts', 'training-study.spec.ts', 'coach-learning.spec.ts', 'puzzle-streak.spec.ts', 'archive-advanced.spec.ts', 'online-reconnect.spec.ts', 'online-queue-reconnect.spec.ts', 'online-clock-sync.spec.ts', 'lichess-reconnect.spec.ts'],
      use: { ...devices['Pixel 7'] },
    },
  ],
  ...(externalBaseURL ? {} : {
    webServer: {
      command: webServerCommand,
      url: baseURL,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  }),
});
