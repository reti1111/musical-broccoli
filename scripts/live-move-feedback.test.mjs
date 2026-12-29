import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateMoveLoss, scoreToCentipawns } from '../src/liveMoveFeedback.mjs';

test('centipawn scores remain unchanged',()=>{assert.equal(scoreToCentipawns('cp',125),125);assert.equal(scoreToCentipawns('cp',-75),-75);});
test('mate scores preserve sign and prioritize shorter mates',()=>{assert.equal(scoreToCentipawns('mate',1),29900);assert.equal(scoreToCentipawns('mate',-2),-29800);});
test('invalid engine scores are rejected',()=>{assert.equal(scoreToCentipawns('cp',NaN),null);assert.equal(scoreToCentipawns('unknown',1),null);});
test('move loss uses mover perspective and never becomes negative',()=>{assert.equal(calculateMoveLoss(40,-20),60);assert.equal(calculateMoveLoss(20,40),0);assert.equal(calculateMoveLoss(NaN,0),null);});

test('deep verification does not terminate the worker before the 15-ply recheck', async () => {
  const { readFileSync } = await import('node:fs');
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  const start = app.indexOf("if(!verification&&loss>=80)");
  assert.notEqual(start, -1, 'deep verification branch must exist');
  const end = app.indexOf("search(beforeFen,'before');return;", start);
  assert.ok(end > start, 'deep verification must restart the before-position search');
  const verificationBlock = app.slice(start, end);
  assert.ok(!verificationBlock.includes('completed=true'), 'worker must remain active during recheck');
  assert.ok(!verificationBlock.includes('finish()'), 'worker must not be terminated during recheck');
});

test('main board pieces have cross-platform font fallbacks and visible outlines', async () => {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  assert.ok(css.includes('Segoe UI Symbol'), 'Windows chess glyph fallback is required');
  assert.ok(css.includes('-webkit-text-stroke'), 'piece outlines must preserve contrast');
  assert.ok(css.includes('.board.piece-set-minimal .white-piece'), 'minimal white pieces must remain visible on light squares');
});
