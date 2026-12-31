import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export function auditMigrationHistory(remoteEntries, localFilenames) {
  const local = localFilenames
    .map(filename => {
      const match = basename(filename).match(/^(\d{14})_(.+)\.sql$/);
      return match ? { version: match[1], name: match[2], filename: basename(filename) } : null;
    })
    .filter(Boolean);
  const byName = new Map(local.map(item => [item.name, item]));
  const byVersion = new Map(local.map(item => [item.version, item]));
  const exact = [];
  const versionDrift = [];
  const remoteOnly = [];
  const localOnly = [];
  const matchedLocal = new Set();

  for (const remote of remoteEntries) {
    const sameName = byName.get(remote.name);
    const sameVersion = byVersion.get(remote.version);
    if (sameName && sameName.version === remote.version) {
      exact.push({ remote, local: sameName });
      matchedLocal.add(sameName.filename);
    } else if (sameName) {
      versionDrift.push({ remote, local: sameName });
      matchedLocal.add(sameName.filename);
    } else {
      remoteOnly.push({ remote, possibleVersionMatch: sameVersion ?? null });
    }
  }
  for (const item of local) if (!matchedLocal.has(item.filename)) {
    const remote = remoteEntries.find(entry => entry.version === item.version);
    if (!remote) localOnly.push(item);
  }
  return { remoteCount: remoteEntries.length, localCount: local.length, exact, versionDrift, remoteOnly, localOnly };
}

function markdown(report) {
  const lines = [
    '# Supabase migration history audit',
    '',
    `- Remote records: ${report.remoteCount}`,
    `- Local SQL files: ${report.localCount}`,
    `- Exact version + name matches: ${report.exact.length}`,
    `- Same name, different version: ${report.versionDrift.length}`,
    `- Remote records without a local same-name file: ${report.remoteOnly.length}`,
    `- Local files without a remote same-version record: ${report.localOnly.length}`,
    '',
    '## Version drift',
    '| Remote version | Name | Local filename |',
    '|---|---|---|',
    ...report.versionDrift.map(item => `|${item.remote.version}|${item.remote.name}|${item.local.filename}|`),
    '',
    '## Remote-only records',
    '| Remote version | Name |',
    '|---|---|',
    ...report.remoteOnly.map(item => `|${item.remote.version}|${item.remote.name}|`),
    '',
    '## Local-only files',
    '| Local version | Name | Filename |',
    '|---|---|---|',
    ...report.localOnly.map(item => `|${item.version}|${item.name}|${item.filename}|`),
    '',
    'This report compares filenames and migration-history metadata only. It does not prove that SQL contents are equivalent.',
    '',
  ];
  return lines.join('\n');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const remotePath = process.argv[2];
  if (!remotePath) throw new Error('Usage: node scripts/migration-history-audit.mjs recovery/remote-migrations.tsv');
  const remoteEntries = readFileSync(remotePath, 'utf8').split(/\r?\n/).filter(Boolean).map(line => {
    const [version, name] = line.split('\t');
    if (!/^\d{14}$/.test(version ?? '') || !name) throw new Error('Invalid remote migration line: ' + line);
    return { version, name };
  });
  const migrationDir = join(process.cwd(), 'supabase', 'migrations');
  const report = auditMigrationHistory(remoteEntries, readdirSync(migrationDir).filter(name => name.endsWith('.sql')));
  const output = markdown(report);
  writeFileSync(join(process.cwd(), 'recovery', 'migration-history-report.md'), output);
  process.stdout.write(output);
}
