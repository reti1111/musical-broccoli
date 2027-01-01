import test from 'node:test';
import assert from 'node:assert/strict';
import { fingerprintArchiveGame, dedupeArchiveEntries } from '../src/archiveIdentity.mjs';
import {
  buildArchivePgnExport, buildSmartCollections, compareArchiveGames,
  extractArchiveMetadata, filterArchiveEntries, validateArchivePgn,
} from '../src/archiveAdvanced.mjs';

const pgn = (event, extra, movetext) => '[Event "' + event + '"]\n' + extra + '\n[Result "1-0"]\n\n' + movetext + ' 1-0';

test('canonical fingerprints ignore PGN header order and harmless whitespace', () => {
  const first = '[Event "A"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 Nc6 1-0';
  const second = '[Site "Veyra"]\n[Result "1-0"]\n[Event "B"]\n\n1. e4   e5 2. Nf3 Nc6 1-0';
  assert.equal(fingerprintArchiveGame(first), fingerprintArchiveGame(second));
});

test('archive dedupe keeps one mainline and retains the richer PGN with comments', () => {
  const shortPgn = '[Event "Short"]\n[Result "1-0"]\n\n1. e4 e5 1-0';
  const richPgn = '[Event "Rich"]\n[Result "1-0"]\n\n1. e4 {central control} e5 $1 1-0';
  const result = dedupeArchiveEntries([
    { id: 2, pgn: shortPgn, result: 'Win', date: '02.01.2027', moves: 2 },
    { id: 1, pgn: richPgn, result: 'Win', date: '01.01.2027', moves: 2 },
  ]);
  assert.equal(result.length, 1);
  assert.equal(result[0].pgn, richPgn);
});

test('metadata extracts opponent, opening, date and time control from PGN tags', () => {
  const entry = {
    id: 1, color: 'w', result: 'Win', date: '02.01.2027', moves: 8,
    pgn: '[White "VeyraUser"]\n[Black "Opponent"]\n[ECO "C50"]\n[Opening "Italian Game"]\n[Date "2027.01.02"]\n[TimeControl "180+2"]\n[Result "1-0"]\n\n1. e4 e5 1-0',
  };
  const meta = extractArchiveMetadata(entry);
  assert.equal(meta.opponent, 'Opponent');
  assert.equal(meta.eco, 'C50');
  assert.equal(meta.opening, 'Italian Game');
  assert.equal(meta.dateIso, '2027-01-02');
  assert.equal(meta.timeControl, '180+2');
});

test('PGN integrity inspection counts comments, NAGs and nested RAV without rewriting source', () => {
  const source = '[Event "Integrity"]\n[Result "1-0"]\n\n1. e4 {main note} e5 $1 (1... c5 $2 (2. Nf3 d6)) 2. Nf3 1-0';
  const report = validateArchivePgn(source);
  assert.equal(report.valid, true);
  assert.equal(report.braceComments, 1);
  assert.equal(report.nags, 2);
  assert.equal(report.ravs, 2);
  assert.equal(report.maxRavDepth, 2);
  assert.equal(buildArchivePgnExport([{ pgn: source }]), source + '\n');
});

test('archive PGN export keeps nested variations, comments and NAG text byte-for-byte inside each game', () => {
  const source = '[Event "Preserve"]\n\n1. d4 {note} d5 $1 (1... Nf6 (1... e6)) *';
  assert.equal(buildArchivePgnExport([{ pgn: source }]), source + '\n');
});

test('advanced filters cover opponent, date range, time control, opening and smart collection', () => {
  const entries = [
    { id: 1, pgn: '[White "Me"]\n[Black "Ada"]\n[Opening "Italian Game"]\n[ECO "C50"]\n[Date "2027.01.01"]\n[TimeControl "180+2"]\n[Result "1-0"]\n\n1. e4 e5 1-0', result: 'Win', date: '01.01.2027', moves: 2, outcome: 'win', color: 'w', mode: 'computer' },
    { id: 2, pgn: '[White "Me"]\n[Black "Bora"]\n[Opening "French Defense"]\n[ECO "C00"]\n[Date "2026.12.01"]\n[TimeControl "600"]\n[Result "0-1"]\n\n1. e4 e6 0-1', result: 'Loss', date: '01.12.2026', moves: 2, outcome: 'loss', color: 'w', mode: 'external' },
  ];
  const rows = entries.map(entry => ({ entry, metadata: extractArchiveMetadata(entry) }));
  const filtered = filterArchiveEntries(rows, { opponent: 'ada', dateFrom: '2027-01-01', dateTo: '2027-01-31', timeControl: '180+2', opening: 'italian', collection: 'wins' }, new Set());
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].entry.id, 1);
  const collections = buildSmartCollections(rows, new Set([entries[0].pgn]));
  assert.equal(collections.find(item => item.id === 'wins').count, 1);
  assert.equal(collections.find(item => item.id === 'unreviewed').count, 1);
});

test('same-opening comparison finds the first divergent ply', () => {
  const first = '[Event "A"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 1-0';
  const second = '[Event "B"]\n[Result "0-1"]\n\n1. e4 e5 2. Nf3 Nf6 3. Bc4 0-1';
  const result = compareArchiveGames(first, second);
  assert.equal(result.commonPlies, 3);
  assert.deepEqual(result.firstDivergence, { ply: 4, first: 'Nc6', second: 'Nf6' });
});
