import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const config = readFileSync(new URL('../playwright.config.ts', import.meta.url), 'utf8');
const packageJson = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const mobileBoardSpec = readFileSync(new URL('../e2e/mobile-board.spec.ts', import.meta.url), 'utf8');

function selectedSpecs(projectName) {
  const projectStart = config.indexOf(`name: '${projectName}'`);
  assert.notEqual(projectStart, -1, `Missing Playwright project: ${projectName}`);
  const match = config.slice(projectStart).match(/testMatch:\s*\[([^\]]*)\]/);
  assert.ok(match, `Missing explicit testMatch for ${projectName}`);
  return [...match[1].matchAll(/'([^']+)'/g)].map((item) => item[1]);
}

test('required Coach and Puzzle Streak browser specs stay selected on desktop and mobile', () => {
  for (const project of ['chromium-desktop', 'chromium-mobile']) {
    const selected = selectedSpecs(project);
    assert.ok(selected.includes('coach-learning.spec.ts'), `${project} omitted coach-learning.spec.ts`);
    assert.ok(selected.includes('puzzle-streak.spec.ts'), `${project} omitted puzzle-streak.spec.ts`);
  }
});

test('offline service-worker source guard is part of the default Node test command', () => {
  assert.ok(
    packageJson.scripts.test.includes('scripts/offline-service-worker.test.mjs'),
    'npm test must execute scripts/offline-service-worker.test.mjs',
  );
});

test('Playwright remains an explicit, separately invoked browser test command', () => {
  assert.equal(packageJson.scripts['test:e2e'], 'playwright test');
});

test('CI browser acceptance runs against the built production preview, not the Vite dev server', () => {
  assert.match(
    config,
    /const webServerCommand = process\.env\.CI[\s\S]*?npm run preview/,
    'CI must serve the production build through Vite preview',
  );
  assert.match(
    config,
    /test -s dist\/index\.html \|\| npm run build/,
    'the CI preview server must build dist when the workflow job has no shared build artifact',
  );
  assert.match(
    config,
    /: 'npm run dev -- --host 127\.0\.0\.1 --port 4173 --strictPort'/,
    'local development should retain the Vite dev server',
  );
});

test('mobile long-task budget uses complete structured PerformanceObserver samples', () => {
  assert.match(mobileBoardSpec, /__veyraLongTaskObserver/, 'the test must retain its PerformanceObserver');
  assert.match(mobileBoardSpec, /takeRecords\(\)/, 'the test must drain pending observer entries before measuring');
  assert.match(
    mobileBoardSpec,
    /taskDiagnostics\.filter\(\(entry: any\) => entry\.duration > 250\)\.length/,
    'the 250ms budget must use the complete structured observer samples',
  );
  assert.doesNotMatch(
    mobileBoardSpec,
    /metrics\.longTasks\.filter\(\(duration\) => duration > 250\)/,
    'the threshold must not depend on the app observer snapshot timing',
  );
});
