import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('Performance Lab is reachable from advanced settings without a new main navigation item', () => {
  const settings = read('src/SettingsCenter.tsx');
  assert.ok(settings.includes("const PerformanceLab = lazy(() => import('./PerformanceLab'))"));
  assert.ok(settings.includes('<Suspense fallback={<div className="settings-info-note">Performance Lab hazırlanıyor…</div>}><PerformanceLab /></Suspense>'));
});

test('Stockfish diagnostic probe is explicitly limited to one thread and 16 MB hash', () => {
  const lab = read('src/PerformanceLab.tsx');
  assert.ok(lab.includes("setoption name Threads value 1"));
  assert.ok(lab.includes("setoption name Hash value 16"));
  assert.ok(lab.includes('go depth 8 movetime 1200'));
  assert.ok(lab.includes('workerRef.current?.terminate()'));
});

test('Performance Lab measures startup, first move, stop response and main-thread long tasks without claiming CPU percent', () => {
  const lab = read('src/PerformanceLab.tsx');
  for (const field of ['startupMs','firstMoveMs','stopResponseMs','mainThreadLongTasks']) assert.ok(lab.includes(field));
  assert.ok(lab.includes("observe({ type: 'longtask', buffered: false })"));
  assert.ok(lab.includes('CPU yüzdesi değildir'));
});

test('large PGN probe uses synthetic records and never writes into the user archive', () => {
  const lab = read('src/PerformanceLab.tsx');
  assert.ok(lab.includes('for (let index = 0; index < 1200; index += 1)'));
  assert.ok(lab.includes('compactArchive(entries, 5000, 25_000_000)'));
  assert.ok(lab.includes('Sentetik veri · gerçek arşivine dokunulmadı'));
  assert.ok(!lab.includes('createArchiveRepository'));
});

test('offline storage probe is read-only and report export is user-triggered/local', () => {
  const lab = read('src/PerformanceLab.tsx');
  assert.ok(lab.includes('navigator.storage?.estimate?.()'));
  assert.ok(lab.includes('await caches.keys()'));
  assert.ok(lab.includes("anchor.download = 'veyra-performance-report.json'"));
  assert.ok(lab.includes('not uploaded by Veyra'));
});
