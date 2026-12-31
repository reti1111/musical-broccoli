import test from 'node:test';
import assert from 'node:assert/strict';
import { auditMigrationHistory } from './migration-history-audit.mjs';

test('migration history audit distinguishes exact matches, version drift and missing files', () => {
  const report = auditMigrationHistory([
    { version: '20260101000000', name: 'core_schema' },
    { version: '20260102000000', name: 'social_features' },
    { version: '20260103000000', name: 'missing_backend' },
  ], [
    '20260101000000_core_schema.sql',
    '20260102000001_social_features.sql',
    '20260104000000_local_experiment.sql',
  ]);
  assert.equal(report.remoteCount, 3);
  assert.equal(report.localCount, 3);
  assert.equal(report.exact.length, 1);
  assert.equal(report.versionDrift.length, 1);
  assert.equal(report.remoteOnly.length, 1);
  assert.equal(report.localOnly.length, 1);
  assert.equal(report.versionDrift[0].local.filename, '20260102000001_social_features.sql');
});


test('migration history audit does not treat same-version different-name files as matches', () => {
  const report = auditMigrationHistory(
    [{ version: '20260101000000', name: 'remote_name' }],
    ['20260101000000_local_name.sql'],
  );
  assert.equal(report.exact.length, 0);
  assert.equal(report.remoteOnly.length, 1);
  assert.equal(report.localOnly.length, 1);
});
