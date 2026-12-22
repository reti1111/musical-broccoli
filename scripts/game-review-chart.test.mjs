import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluationToChartY } from '../src/moveFeedback.mjs';

test('evaluation graph maps both sides symmetrically inside the SVG viewport', () => {
  assert.equal(evaluationToChartY(0), 65);
  assert.equal(evaluationToChartY(800), 13);
  assert.equal(evaluationToChartY(-800), 117);
  assert.ok(evaluationToChartY(420) < 65);
  assert.ok(evaluationToChartY(-420) > 65);
});

test('extreme and invalid evaluations cannot push the graph outside its plot area', () => {
  assert.equal(evaluationToChartY(50000), 13);
  assert.equal(evaluationToChartY(-50000), 117);
  assert.equal(evaluationToChartY(Number.NaN), 65);
  for (const score of [-100000, -800, -1, 0, 1, 800, 100000]) {
    const y = evaluationToChartY(score);
    assert.ok(y >= 13 && y <= 117, 'out-of-bounds y coordinate for ' + score);
  }
});
