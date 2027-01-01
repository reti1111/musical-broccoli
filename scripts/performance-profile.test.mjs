import test from 'node:test';
import assert from 'node:assert/strict';
import { getHeapSnapshot, getPerformanceCapabilities } from '../src/performanceProfile.mjs';

test('performance profile identifies a low-memory, low-core device conservatively', () => {
  const profile = getPerformanceCapabilities(
    { hardwareConcurrency: 2, deviceMemory: 2, connection: { effectiveType: '3g', saveData: true } },
    { crossOriginIsolated: false, sharedArrayBuffer: false, webAssembly: true, worker: true },
  );
  assert.equal(profile.tier, 'very-constrained');
  assert.equal(profile.logicalCores, 2);
  assert.equal(profile.deviceMemoryGb, 2);
  assert.equal(profile.effectiveConnectionType, '3g');
  assert.equal(profile.saveData, true);
  assert.equal(profile.crossOriginIsolated, false);
});

test('unknown browser hints stay unknown instead of inventing hardware facts', () => {
  const profile = getPerformanceCapabilities({}, {});
  assert.equal(profile.logicalCores, null);
  assert.equal(profile.deviceMemoryGb, null);
  assert.equal(profile.tier, 'standard');
  assert.equal(profile.usedHeapBytes, null);
});

test('heap snapshot is optional and validates numeric values', () => {
  assert.equal(getHeapSnapshot({}), null);
  assert.deepEqual(getHeapSnapshot({ memory: { usedJSHeapSize: 10, totalJSHeapSize: 20, jsHeapSizeLimit: 30 } }), {
    usedJSHeapSize: 10, totalJSHeapSize: 20, jsHeapSizeLimit: 30,
  });
  assert.equal(getHeapSnapshot({ memory: { usedJSHeapSize: -1, totalJSHeapSize: 20, jsHeapSizeLimit: 30 } }), null);
});
