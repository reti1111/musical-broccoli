import test from 'node:test';
import assert from 'node:assert/strict';
import { verificationDepthForLoss } from '../src/moveFeedback.mjs';

test('significant move losses receive a deeper verification search', () => {
  assert.equal(verificationDepthForLoss(79, 12), null);
  assert.equal(verificationDepthForLoss(80, 12), 15);
  assert.equal(verificationDepthForLoss(450, 8), 11);
});
test('verification depth is bounded and invalid inputs are ignored', () => {
  assert.equal(verificationDepthForLoss(300, 18), 20);
  assert.equal(verificationDepthForLoss(300, 20), null);
  assert.equal(verificationDepthForLoss(Number.NaN, 12), null);
  assert.equal(verificationDepthForLoss(300, Number.NaN), null);
});


test('Game Review uses the shared Stockfish Dev-to-Lite worker instead of bypassing engine fallback', async () => {
  const { readFileSync } = await import('node:fs');
  const source = readFileSync(new URL('../src/GameReview.tsx', import.meta.url), 'utf8');
  assert.ok(source.includes("new Worker(new URL('./stockfish-engine.worker.ts',import.meta.url),{type:'module'})"));
  assert.ok(source.includes("worker.postMessage('veyra-engine auto');worker.postMessage('uci')"));
  assert.ok(!source.includes("new Worker(ENGINE_URL)"));
  assert.match(source, /Stockfish 20 Dev, gerekirse Stockfish 19 Lite/);
});
