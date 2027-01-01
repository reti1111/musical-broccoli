import test from 'node:test';
import assert from 'node:assert/strict';
import { formatArchiveReport, formatCoachScore, formatEngineCandidates, formatPositionReport, inspectCoachPosition, scanTacticalPressure, selectDeepestCandidates } from '../src/coachIntelligence.mjs';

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
  const report = formatEngineCandidates([
    { rank: 1, depth: 16, score: 32, san: ['e4', 'e5'], uci: ['e2e4', 'e7e5'] },
    { rank: 2, depth: 16, score: 18, san: ['d4', 'd5'], uci: ['d2d4', 'd7d5'] },
    { rank: 3, depth: 15, score: 5, san: ['Nf3', 'd5'], uci: ['g1f3', 'd7d5'] },
    { rank: 4, depth: 14, score: 0, san: ['c4'], uci: ['c2c4'] },
  ]);
  assert.ok(report.includes('1. e4 e5'));
  assert.match(report, /derinlik 16/);
  assert.ok(report.includes('Beyaz açısından +0.32'));
  assert.equal(report.includes('Nf3'), false);
  assert.equal(report.includes('c4'), false);
  assert.deepEqual(selectDeepestCandidates([
    { rank: 1, depth: 14, score: 20, san: ['e4'], uci: ['e2e4'] },
    { rank: 2, depth: 13, score: 10, san: ['d4'], uci: ['d2d4'] },
    { rank: 3, depth: 14, score: 5, san: ['Nf3'], uci: ['g1f3'] },
  ]).map(candidate => candidate.rank), [1, 3]);
});

test('coach tactical scan distinguishes attacked and defended pieces without calling the scan an engine verdict', () => {
  const pressured = scanTacticalPressure('q6k/8/8/8/8/8/R7/K7 w - - 0 1');
  const rook = pressured.find(piece => piece.square === 'a2');
  assert.ok(rook);
  assert.equal(rook.piece, 'kale');
  assert.equal(rook.attackers.length, 1);
  assert.equal(rook.defenders.length, 1);
  assert.equal(rook.outnumbered, false);
});

test('position report explains tactical pressure and its heuristic limitation', () => {
  const report = formatPositionReport('q6k/8/8/8/8/8/R7/K7 w - - 0 1');
  assert.match(report, /Taktiksel baskı taraması/);
  assert.match(report, /geometriktir/);
  assert.match(report, /Stockfish varyantıyla doğrula/);
});

test('coach tactical scan flags an undefended attacked piece as a candidate for calculation', () => {
  const pressured = scanTacticalPressure('4r2k/8/8/8/4Q3/8/8/K7 w - - 0 1');
  const queen = pressured.find(piece => piece.square === 'e4');
  assert.ok(queen);
  assert.equal(queen.piece, 'vezir');
  assert.equal(queen.attackers.length, 1);
  assert.equal(queen.defenders.length, 0);
  assert.equal(queen.outnumbered, true);
});

test('coach engine scores are normalized to White perspective for either side to move', () => {
  assert.equal(formatCoachScore(32, undefined, 'w'), 'Beyaz açısından +0.32');
  assert.equal(formatCoachScore(32, undefined, 'b'), 'Beyaz açısından -0.32');
  assert.equal(formatCoachScore(30000, 2, 'b'), 'Beyaz açısından mat -2');
  const report = formatEngineCandidates([
    { rank: 1, depth: 12, score: 32, san: ['e4'], uci: ['e2e4'] },
  ], 'b');
  assert.match(report, /Beyaz açısından -0.32/);
  assert.match(report, /Bütün puanlar Beyaz perspektifine çevrilmiştir/);
});

test('position report passes the searched side-to-move into engine score formatting', () => {
  const report = formatPositionReport('7k/8/8/8/8/8/8/K7 b - - 0 1', [
    { rank: 1, depth: 12, score: 32, san: ['Kh7'], uci: ['h8h7'] },
    { rank: 2, depth: 12, score: -15, san: ['Kg7'], uci: ['h8g7'] },
  ]);
  assert.match(report, /Beyaz açısından -0.32/);
});

test('adaptive Coach plan requires a meaningful sample before selecting a personal focus', async () => {
  const { buildAdaptiveStudyPlan, formatMistakeLearningReport } = await import('../src/coachLearning.mjs');
  const early = buildAdaptiveStudyPlan({ mistakes: 2, categories: [{ id: 'missed-capture', label: 'Alış', count: 2 }] });
  assert.equal(early.focusCategory, null);
  assert.match(early.sourceLabel, /yetersiz/);
  assert.match(formatMistakeLearningReport({ mistakes: 0 }), /önce birkaç oyunu/i);
});

test('adaptive Coach plan targets the strongest repeated engine-feedback theme with an explicit limitation', async () => {
  const { buildAdaptiveStudyPlan, formatMistakeLearningReport } = await import('../src/coachLearning.mjs');
  const snapshot = {
    games: 5, mistakes: 5, averageLoss: 120,
    categories: [
      { id: 'missed-capture', label: 'Alış fırsatları', count: 3 },
      { id: 'positional', label: 'Konumsal kararlar', count: 2 },
    ],
  };
  const plan = buildAdaptiveStudyPlan(snapshot);
  assert.equal(plan.focusCategory, 'missed-capture');
  assert.match(plan.tasks[1][1], /karşı alış/);
  assert.match(formatMistakeLearningReport(snapshot), /psikolojik nedenini göstermez/);
});

test('adaptive Coach plan does not overfit a weak or diffuse signal', async () => {
  const { buildAdaptiveStudyPlan } = await import('../src/coachLearning.mjs');
  const plan = buildAdaptiveStudyPlan({
    mistakes: 8,
    categories: [
      { id: 'missed-check', label: 'Şah', count: 2 },
      { id: 'positional', label: 'Konum', count: 2 },
      { id: 'missed-capture', label: 'Alış', count: 2 },
    ],
  });
  assert.equal(plan.focusCategory, null);
  assert.match(plan.sourceLabel, /güçlü bir odak/);
});

test('Coach explains the legal engine move, its concrete effect, reply line and same-depth alternative gap', async () => {
  const { explainEngineDecision } = await import('../src/coachIntelligence.mjs');
  const fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const report = explainEngineDecision(fen, [
    { rank: 1, depth: 16, score: 32, san: ['e4', 'e5', 'Nf3'], uci: ['e2e4', 'e7e5', 'g1f3'] },
    { rank: 2, depth: 16, score: 14, san: ['d4', 'd5'], uci: ['d2d4', 'd7d5'] },
    { rank: 3, depth: 15, score: 8, san: ['Nf3'], uci: ['g1f3'] },
  ]);
  assert.match(report, /En iyi aday: e4/);
  assert.match(report, /Motorun gösterdiği karşılık: e4 e5 Nf3/);
  assert.match(report, /18 cp/);
  assert.match(report, /motorun iç muhakemesini/);
});

test('Coach refuses to explain an illegal engine principal move', async () => {
  const { explainEngineDecision } = await import('../src/coachIntelligence.mjs');
  const report = explainEngineDecision('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', [
    { rank: 1, depth: 12, score: 0, san: ['Ke5'], uci: ['e1e5'] },
  ]);
  assert.match(report, /yasal değil/);
});

test('Veyra Coach rejects engine ranks outside its fixed three-line MultiPV request', async () => {
  const { readFileSync } = await import('node:fs');
  const source = readFileSync(new URL('../src/VeyraCoach.tsx', import.meta.url), 'utf8');
  assert.ok(source.includes('if(!info||info.rank>3)return'));
});
