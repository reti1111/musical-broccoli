import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('Stockfish Dev is isolated in a dedicated module worker', () => {
  const studio = read('src/AnalysisStudio.tsx');
  const worker = read('src/stockfish-engine.worker.ts');
  assert.ok(studio.includes("new Worker(new URL('./stockfish-engine.worker.ts', import.meta.url), { type: 'module' })"));
  assert.ok(worker.includes("import.meta.env.BASE_URL + 'stockfish/sf_dev.js'"));
  assert.ok(worker.includes('crossOriginIsolated'));
});

test('Stockfish Dev only starts after its exact matching NNUE is fetched and checksum-verified', () => {
  const worker = read('src/stockfish-engine.worker.ts');
  assert.ok(worker.includes("nn-bddd9d57eb87.nnue"));
  assert.ok(worker.includes("checksum !== 'bddd9d57eb87'"));
  assert.ok(worker.includes('engine.setNnueBuffer(new Uint8Array(network), 0)'));
  assert.ok(worker.includes('engine.getRecommendedNnue(0)'));
});

test('Stockfish Dev initialization failures fall back to the existing Stockfish 19 Lite worker', () => {
  const worker = read('src/stockfish-engine.worker.ts');
  assert.ok(worker.includes('startLiteFallback'));
  assert.ok(worker.includes("stockfish/stockfish-19-lite-single.js"));
  assert.ok(worker.includes('pending.splice(0)'));
  assert.ok(worker.includes('25000'));
});

test('the NNUE Pages Function only proxies the pinned network and returns same-origin resources', () => {
  const route = read('functions/api/stockfish-nnue/[filename].ts');
  assert.ok(route.includes("filename !== 'nn-bddd9d57eb87.nnue'"));
  assert.ok(route.includes('tests.stockfishchess.org/api/nn/'));
  assert.ok(route.includes("'Cross-Origin-Resource-Policy': 'same-origin'"));
  assert.ok(route.includes("'Cache-Control': 'public, max-age=31536000, immutable'"));
});

test('Stockfish development package is pinned to the build that matches the NNUE', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.dependencies['@lichess-org/stockfish-web'], '0.6.1');
});
