import test from 'node:test';
import assert from 'node:assert/strict';
import { derivePersonalOpeningStats } from '../src/personalOpeningExplorer.mjs';

const pgn = (opening, eco, result, moves) =>
  '[Event "Personal repertoire test"]\n' +
  (opening ? '[Opening "' + opening + '"]\n' : '') +
  (eco ? '[ECO "' + eco + '"]\n' : '') +
  '[Result "' + result + '"]\n\n' + moves + ' ' + result;

test('personal opening report separates user color and result without guessing missing metadata', () => {
  const entries = [
    { id: 1, color: 'w', outcome: 'win', pgn: pgn('Italian Game', 'C50', '1-0', '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5') },
    { id: 2, color: 'w', outcome: 'loss', pgn: pgn('Italian Game', 'C50', '0-1', '1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6') },
    { id: 3, color: 'b', outcome: 'win', pgn: pgn('Italian Game', 'C50', '0-1', '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5') },
    { id: 4, pgn: pgn('Italian Game', 'C50', '1-0', '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5') },
  ];
  const report = derivePersonalOpeningStats(entries);
  const italian = report.openings.find(item => item.eco === 'C50');
  assert.ok(italian);
  assert.equal(italian.games, 4);
  assert.equal(italian.whiteGames, 2);
  assert.equal(italian.blackGames, 1);
  assert.equal(italian.userGames, 3);
  assert.equal(italian.wins, 2);
  assert.equal(italian.losses, 1);
  assert.equal(italian.draws, 0);
  assert.equal(italian.whiteWins, 1);
  assert.equal(italian.whiteLosses, 1);
  assert.equal(italian.whiteDraws, 0);
  assert.equal(italian.blackWins, 1);
  assert.equal(italian.blackLosses, 0);
  assert.equal(italian.blackDraws, 0);
  assert.equal(italian.decisiveWinRate, 67);
});

test('personal opening analysis identifies transpositions reached by different move orders', () => {
  const entries = [
    { id: 1, color: 'w', outcome: 'draw', pgn: pgn('', '', '1/2-1/2', '1. Nf3 d5 2. g3 c5 3. Bg2 Nc6 4. O-O e5') },
    { id: 2, color: 'w', outcome: 'draw', pgn: pgn('', '', '1/2-1/2', '1. g3 d5 2. Bg2 c5 3. Nf3 Nc6 4. O-O e5') },
  ];
  const report = derivePersonalOpeningStats(entries);
  assert.ok(report.transpositionGroups >= 1);
  assert.equal(report.transposedGames, 2);
  const group = report.transpositionSummaries[0];
  assert.equal(group.games, 2);
  assert.equal(group.moveOrders, 2);
  assert.equal(group.whiteDraws, 2);
});

test('malformed, oversized and missing PGN entries are isolated and bounded', () => {
  const entries = [
    { id: 1, pgn: pgn('Italian Game', 'C50', '1-0', '1. e4 e5') },
    { id: 2, pgn: 'this is not valid pgn' },
    { id: 3, pgn: 'x'.repeat(80001) },
    { id: 4 },
  ];
  const report = derivePersonalOpeningStats(entries, 2);
  assert.equal(report.scannedGames, 2);
  assert.equal(report.parsedGames, 1);
  assert.equal(report.openings.length, 1);
});

test('opening weakness report includes repeated early Game Review mistakes from local archive IDs', () => {
  const entries = [
    { id: 1, color: 'w', outcome: 'win', pgn: pgn('Italian Game', 'C50', '1-0', '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5') },
    { id: 2, color: 'b', outcome: 'draw', pgn: pgn('Italian Game', 'C50', '1/2-1/2', '1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6') },
  ];
  const report = derivePersonalOpeningStats(entries, 500, new Map([['1', 2], ['2', 1]]));
  const italian = report.openings.find(item => item.eco === 'C50');
  assert.equal(italian?.earlyMistakes, 3);
  assert.equal(italian?.earlyMistakeGames, 2);
  assert.ok(report.weaknesses.some(item => item.eco === 'C50'));
});

test('weakness report requires at least three color-known decisive games', () =>{
  const entries = [
    { id: 1, color: 'w', outcome: 'loss', pgn: pgn('Sicilian Defense', 'B20', '0-1', '1. e4 c5 2. Nf3 d6') },
    { id: 2, color: 'w', outcome: 'loss', pgn: pgn('Sicilian Defense', 'B20', '0-1', '1. e4 c5 2. Nf3 Nc6') },
    { id: 3, color: 'w', outcome: 'win', pgn: pgn('Sicilian Defense', 'B20', '1-0', '1. e4 c5 2. Nf3 e6') },
    { id: 4, color: 'b', outcome: 'loss', pgn: pgn('French Defense', 'C00', '1-0', '1. e4 e6 2. d4 d5') },
  ];
  const report = derivePersonalOpeningStats(entries);
  assert.equal(report.weaknesses.length, 1);
  assert.equal(report.weaknesses[0].eco, 'B20');
  assert.equal(report.weaknesses[0].decisiveWinRate, 33);
});
