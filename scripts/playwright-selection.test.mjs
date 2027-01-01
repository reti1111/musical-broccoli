import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const config = readFileSync(new URL('../playwright.config.ts', import.meta.url), 'utf8');
const packageJson = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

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
