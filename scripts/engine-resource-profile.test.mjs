import test from 'node:test';
import assert from 'node:assert/strict';
import { getEngineResourceProfile } from '../src/engineResourceProfile.mjs';

test('caps analysis resources for a four-thread, four-gigabyte-class browser', () => {
  assert.deepEqual(getEngineResourceProfile({ hardwareConcurrency: 4, deviceMemory: 4 }), {
    tier: 'constrained',
    threads: 1,
    hashMb: 16,
    defaultDepth: 10,
    defaultSeconds: 4,
    defaultMultiPv: 1,
  });
});

test('uses the strictest signal when CPU or memory is very constrained', () => {
  const lowCpu = getEngineResourceProfile({ hardwareConcurrency: 2, deviceMemory: 8 });
  const lowMemory = getEngineResourceProfile({ hardwareConcurrency: 8, deviceMemory: 2 });
  for (const profile of [lowCpu, lowMemory]) {
    assert.equal(profile.tier, 'very-constrained');
    assert.equal(profile.threads, 1);
    assert.equal(profile.hashMb, 16);
    assert.equal(profile.defaultDepth, 8);
    assert.equal(profile.defaultMultiPv, 1);
  }
});

test('keeps normal defaults for a capable desktop', () => {
  const profile = getEngineResourceProfile({ hardwareConcurrency: 12, deviceMemory: 16 });
  assert.equal(profile.tier, 'standard');
  assert.equal(profile.threads, 4);
  assert.equal(profile.hashMb, 64);
  assert.equal(profile.defaultDepth, 16);
  assert.equal(profile.defaultMultiPv, 3);
});

test('uses conservative CPU defaults when browser memory hints are unavailable', () => {
  const profile = getEngineResourceProfile({ hardwareConcurrency: 4 });
  assert.equal(profile.tier, 'constrained');
  assert.equal(profile.threads, 1);
  assert.equal(profile.hashMb, 16);
});
