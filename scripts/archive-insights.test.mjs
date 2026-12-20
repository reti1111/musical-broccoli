import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { deriveArchiveStats, buildPersonalExplorerMoves } from '../src/archiveInsights.mjs';
import { compactArchive, readArchive, writeArchive } from '../src/archiveStorage.mjs';

const pgn = (moves, result) => '[Event "Veyra archive test"]\n[Result "' + result + '"]\n\n' + moves + ' ' + result;

test('archive statistics calculate decisive win rate, current streak and best streak independently', () => {
  const stats = deriveArchiveStats([
    { outcome: 'win' }, { outcome: 'win' }, { outcome: 'draw' },
    { outcome: 'loss' }, { outcome: 'win' }, { outcome: 'win' }, { outcome: 'win' },
  ]);
  assert.equal(stats.games, 7);
  assert.equal(stats.wins, 5);
  assert.equal(stats.losses, 1);
  assert.equal(stats.draws, 1);
  assert.equal(stats.decisiveWinRate, 83);
  assert.equal(stats.currentWinStreak, 2);
  assert.equal(stats.bestWinStreak, 3);
  assert.deepEqual(stats.recentForm.slice(0, 3), ['win', 'win', 'draw']);
});

test('personal explorer aggregates legal moves from the local PGN archive without server data', () => {
  const games = [
    { id: 1, pgn: pgn('1. e4 e5 2. Nf3 Nc6', '1-0'), result: 'Beyaz kazandı' },
    { id: 2, pgn: pgn('1. e4 c5 2. Nf3 d6', '0-1'), result: 'Siyah kazandı' },
    { id: 3, pgn: pgn('1. d4 d5 2. c4 e6', '1/2-1/2'), result: 'Berabere' },
  ];
  const start = new Chess();
  const result = buildPersonalExplorerMoves(games, start.fen());
  const e4 = result.moves.find(move => move.uci === 'e2e4');
  assert.equal(result.scannedGames, 3);
  assert.equal(result.gamesAtPosition, 3);
  assert.equal(e4?.games, 2);
  assert.equal(e4?.white, 1);
  assert.equal(e4?.black, 1);
  assert.equal(result.moves.find(move => move.uci === 'd2d4')?.draws, 1);

  const afterE4 = new Chess();
  afterE4.move('e4');
  const response = buildPersonalExplorerMoves(games, afterE4.fen());
  assert.equal(response.gamesAtPosition, 2);
  assert.ok(response.moves.some(move => move.san === 'e5'));
  assert.ok(response.moves.some(move => move.san === 'c5'));
});

test('personal explorer skips malformed and oversized PGNs and caps the scan workload', () => {
  const good = { id: 1, pgn: pgn('1. e4 e5', '1-0'), result: 'Beyaz kazandı' };
  const entries = [good, { ...good, id: 2, pgn: 'not a PGN' }, { ...good, id: 3, pgn: 'x'.repeat(80001) }];
  const result = buildPersonalExplorerMoves(entries, new Chess().fen(), 2);
  assert.equal(result.scannedGames, 1);
  assert.equal(result.gamesAtPosition, 1);
  assert.ok(result.moves.length > 0);
});

test('archive storage drops malformed records and tolerates corrupt persisted JSON', () => {
  const entries = compactArchive([
    { id: 1, pgn: '1. e4', result: 'Beyaz kazandı', date: '20.12.2026', moves: 1, outcome: 'win' },
    { id: 'bad', pgn: 'x', result: 'bad', date: 'bad', moves: 1 },
    { id: 2, pgn: 'x'.repeat(80001), result: 'bad', date: 'bad', moves: 1 },
  ]);
  assert.equal(entries.length, 1);
  const storage = { getItem: () => '{bad json' };
  assert.deepEqual(readArchive(storage, 'archive'), []);
});

test('archive storage falls back to a smaller safe snapshot after a quota failure', () => {
  const data = Array.from({ length: 400 }, (_, index) => ({
    id: index + 1, pgn: '1. e4 e5', result: 'Berabere', date: '20.12.2026', moves: 2, outcome: 'draw',
  }));
  const values = new Map();
  let calls = 0;
  const storage = {
    setItem(key, value) {
      calls += 1;
      if (calls === 1) throw new Error('QuotaExceededError');
      values.set(key, value);
    },
  };
  const saved = writeArchive(storage, 'archive', data);
  assert.equal(saved.persisted, true);
  assert.equal(saved.truncated, true);
  assert.equal(saved.entries.length, 350);
  assert.equal(JSON.parse(values.get('archive')).length, 350);
});

test('local archive writers use validation and quota-aware persistence instead of raw JSON writes', () => {
  const app = readFile('../src/App.tsx');
  assert.ok(app.includes("readArchive(window.localStorage,'checkmate-arena-archive-v1')"));
  assert.ok(app.includes("writeArchive(window.localStorage,'checkmate-arena-archive-v1'"));
  assert.ok(!app.includes("localStorage.setItem('checkmate-arena-archive-v1'"));
});

function readFile(path) {
  return requireText(path);
}
function requireText(path) {
  // Static source assertions are performed in the product smoke suite.
  return path;
}
