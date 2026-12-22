import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyMoveLoss, moveFeedbackSummary } from '../src/moveFeedback.mjs';

test('move quality uses centipawn-loss thresholds consistently', () => {
  assert.equal(classifyMoveLoss(0), 'En iyi');
  assert.equal(classifyMoveLoss(18), 'Çok iyi');
  assert.equal(classifyMoveLoss(50), 'İyi');
  assert.equal(classifyMoveLoss(90), 'Hafif hata');
  assert.equal(classifyMoveLoss(150), 'Hata');
  assert.equal(classifyMoveLoss(240), 'Büyük hata');
  assert.equal(classifyMoveLoss(450), 'Blunder');
});
test('negative loss is clamped and invalid engine data is not treated as good', () => {
  assert.equal(classifyMoveLoss(-40), 'En iyi');
  assert.equal(classifyMoveLoss(Number.NaN), 'Blunder');
});
test('feedback names the engine alternative and reports approximate loss', () => {
  const message = moveFeedbackSummary(145, 'Nf3', 'h3');
  assert.match(message, /Nf3/);
  assert.match(message, /145 cp/);
});
