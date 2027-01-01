import test from 'node:test';
import assert from 'node:assert/strict';
import { getBotEngineBudget } from '../src/botEngineBudget.mjs';

test('desktop bot budget preserves configured profile depth and search time', () => {
  assert.deepEqual(getBotEngineBudget({depth:14},{hardwareConcurrency:12,deviceMemory:16}), {
    depth:14,moveTimeMs:3080,timeoutMs:20000,constrained:false,veryConstrained:false
  });
});

test('low-memory Android budget caps depth, compute time and startup timeout', () => {
  const budget=getBotEngineBudget({depth:14},{hardwareConcurrency:8,deviceMemory:2});
  assert.equal(budget.depth,10);
  assert.equal(budget.moveTimeMs,1400);
  assert.equal(budget.timeoutMs,35000);
  assert.equal(budget.veryConstrained,true);
});

test('mid-range mobile budget uses a moderate engine cap', () => {
  const budget=getBotEngineBudget({depth:14},{hardwareConcurrency:4,deviceMemory:4});
  assert.equal(budget.depth,12);
  assert.equal(budget.moveTimeMs,2200);
  assert.equal(budget.timeoutMs,28000);
  assert.equal(budget.constrained,true);
});

test('missing hardware signals fall back to the safe desktop profile budget', () => {
  const budget=getBotEngineBudget({depth:8},{});
  assert.equal(budget.depth,8);
  assert.equal(budget.moveTimeMs,1760);
  assert.equal(budget.timeoutMs,20000);
});
