import test from 'node:test';
import assert from 'node:assert/strict';
import { verificationDepthForLoss } from '../src/moveFeedback.mjs';

test('large move losses receive a deeper verification search', () => {
  assert.equal(verificationDepthForLoss(109, 12), null);
  assert.equal(verificationDepthForLoss(110, 12), 15);
  assert.equal(verificationDepthForLoss(450, 8), 11);
});

test('verification depth is bounded and invalid inputs are ignored', () => {
  assert.equal(verificationDepthForLoss(300, 18), 20);
  assert.equal(verificationDepthForLoss(300, 20), null);
  assert.equal(verificationDepthForLoss(Number.NaN, 12), null);
  assert.equal(verificationDepthForLoss(300, Number.NaN), null);
});
