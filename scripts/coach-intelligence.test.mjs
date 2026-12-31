import test from 'node:test';
import assert from 'node:assert/strict';
import { formatArchiveReport, formatPositionReport, inspectCoachPosition } from '../src/coachIntelligence.mjs';

test('coach position inspection reports the standard starting position accurately', () => {
  const result = inspectCoachPosition('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
  assert.equal(result.turn, 'w');
  assert.equal(result.legalMoveCount, 20);
  assert.equal(result.materialBalance, 0);
  assert.equal(result.inCheck, false);
  assert.equal(result.whiteCanCastle, true);
  assert.equal(result.blackCanCastle, true);
});

test('coach distinguishes checkmate and stalemate', () => {
  const mate = inspectCoachPosition('7k/6Q1/6K1/8/8/8/8/8 b - - 0 1');
  const stale = inspectCoachPosition('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
  assert.equal(mate.checkmate, true);
  assert.equal(mate.legalMoveCount, 0);
  assert.equal(stale.stalemate, true);
  assert.equal(stale.checkmate, false);
});

test('coach material report labels its arithmetic as material-only, not engine evaluation', () => {
  const report = formatPositionReport('7k/8/8/8/8/8/8/3Q3K w - - 0 1');
  assert.match(report, /Beyaz yaklaşık 9 piyon puanı önde/);
  assert.match(report, /konumsal motor değerlendirmesi değildir/);
});

test('coach report can include the latest Stockfish principal variation', () => {
  const report = formatPositionReport('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', [
    { rank: 1, depth: 14, score: 25, san: ['e4', 'e5', 'Nf3'], uci: ['e2e4', 'e7e5', 'g1f3'] },
  ]);
  assert.match(report, /e4 e5 Nf3/);
});

test('coach archive summary is explicit when no saved games exist', () => {
  assert.match(formatArchiveReport({ count: 0, wins: 0, losses: 0, draws: 0, avgMoves: 0, topOpenings: [] }), /Henüz incelenebilir/);
});

test('coach archive summary calculates a rounded win percentage and labels its source', () => {
  const report = formatArchiveReport({ count: 4, wins: 2, losses: 1, draws: 1, avgMoves: 32, topOpenings: [['e4 e5 Nf3 Nc6', 2]] });
  assert.match(report, /%50/);
  assert.match(report, /kayıtlı PGN arşivinden/);
});

test('coach gives a safe correction when the typed FEN is incomplete', () => {
  assert.match(formatPositionReport('not a valid fen'), /FEN geçersiz veya eksik/);
});

test('coach explains up to three ranked engine candidates with depth and score context', () => {
  const { formatEngineCandidates } = await import('../src/coachIntelligence.mjs');
  const report = formatEngineCandidates([
    { rank: 1, depth: 16, score: 32, san: ['e4', 'e5'], uci: ['e2e4', 'e7e5'] },
    { rank: 2, depth: 16, score: 18, san: ['d4', 'd5'], uci: ['d2d4', 'd7d5'] },
    { rank: 3, depth: 15, score: 5, san: ['Nf3', 'd5'], uci: ['g1f3', 'd7d5'] },
    { rank: 4, depth: 14, score: 0, san: ['c4'], uci: ['c2c4'] },
  ]);
  assert.match(report, /1\\. e4 e5/);
  assert.match(report, /derinlik 16/);
  assert.match(report, /ham motor puanı \\+0\\.32/);
  assert.doesNotMatch(report, /c4/);
});
