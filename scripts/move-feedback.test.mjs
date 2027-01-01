import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyMoveLoss, moveFeedbackSummary, isBrilliantSacrifice, compareSideToMoveScores, parseUciInfoLine, formatEngineScore } from '../src/moveFeedback.mjs';

test('a verified sound major-piece sacrifice can be Brilliant', () => {
  const input={fen:'q3k3/8/8/8/8/8/8/R3K3 w - - 0 1',playedUci:'a1a7',bestUci:'a1a7',lossCp:4,replyUci:'a8a7'};
  assert.equal(isBrilliantSacrifice(input),true);
  assert.equal(classifyMoveLoss(4,{brilliant:true}),'Brilliant');
  assert.match(moveFeedbackSummary(4,'Ra7','Ra7',{brilliant:true}),/Brilliant!/);
});
test('ordinary pawn captures and non-best moves are never Brilliant', () => {
  const ordinary={fen:'4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1',playedUci:'e4d5',bestUci:'e4d5',lossCp:0,replyUci:'e8e7'};
  assert.equal(isBrilliantSacrifice(ordinary),false);
  assert.equal(classifyMoveLoss(0),'En iyi');
  assert.equal(isBrilliantSacrifice({...ordinary,fen:'q3k3/8/8/8/8/8/8/R3K3 w - - 0 1',playedUci:'a1a7',bestUci:'e1d1',replyUci:'a8a7',lossCp:0}),false);
});
test('a pawn sacrifice alone is not enough for the Brilliant label', () => {
  assert.equal(isBrilliantSacrifice({fen:'4k3/8/3p4/8/4P3/8/8/4K3 w - - 0 1',playedUci:'e4e5',bestUci:'e4e5',lossCp:0,replyUci:'d6e5'}),false);
});
test('a sacrifice is not Brilliant if the opponent does not actually capture the sacrificed piece', () => {
  assert.equal(isBrilliantSacrifice({fen:'q3k3/8/8/8/8/8/8/R3K3 w - - 0 1',playedUci:'a1a7',bestUci:'a1a7',lossCp:0,replyUci:'e8d7'}),false);
  assert.equal(isBrilliantSacrifice({fen:'q3k3/8/8/8/8/8/8/R3K3 w - - 0 1',playedUci:'a1a7',bestUci:'a1a7',lossCp:40,replyUci:'a8a7'}),false);
});
test('a delayed capture in the engine reply line can validate a sacrifice', () => {
  assert.equal(isBrilliantSacrifice({fen:'q3k3/8/8/8/8/8/8/R3K3 w - - 0 1',playedUci:'a1a7',bestUci:'a1a7',lossCp:0,replyUci:'a8b8 e1f1 b8a7'}),true);
});
test('move quality uses centipawn-loss thresholds consistently', () => {
  assert.equal(classifyMoveLoss(0), 'En iyi');
  assert.equal(classifyMoveLoss(18), 'Çok iyi');
  assert.equal(classifyMoveLoss(50), 'İyi');
  assert.equal(classifyMoveLoss(90), 'Hafif hata');
  assert.equal(classifyMoveLoss(150), 'Hata');
  assert.equal(classifyMoveLoss(240), 'Büyük hata');
  assert.equal(classifyMoveLoss(450), 'Blunder');
});
test('invalid engine data is unclassified rather than incorrectly praised or called a blunder', () => {
  assert.equal(classifyMoveLoss(Number.NaN), 'Analiz yok');
  assert.equal(classifyMoveLoss(Number.POSITIVE_INFINITY), 'Analiz yok');
  assert.match(moveFeedbackSummary(Number.NaN, 'Nf3', 'h3'), /etiketi üretilmedi/);
});
test('negative loss is clamped to best', () => {
  assert.equal(classifyMoveLoss(-40), 'En iyi');
});
test('feedback names the engine alternative and reports approximate loss', () => {
  const message = moveFeedbackSummary(145, 'Nf3', 'h3');
  assert.match(message, /Nf3/);
  assert.match(message, /145 cp/);
});


test('move-loss comparison converts the post-move UCI score back to the mover perspective', () => {
  assert.deepEqual(compareSideToMoveScores(80, 120), { afterForMoverCp: -120, lossCp: 200 });
  assert.deepEqual(compareSideToMoveScores(-35, -20), { afterForMoverCp: 20, lossCp: 0 });
  assert.deepEqual(compareSideToMoveScores(0, 0), { afterForMoverCp: 0, lossCp: 0 });
});

test('move-loss comparison clamps extreme mate-scale swings and rejects invalid scores', () => {
  assert.deepEqual(compareSideToMoveScores(30000, 30000), { afterForMoverCp: -30000, lossCp: 5000 });
  assert.equal(compareSideToMoveScores(Number.NaN, 20), null);
  assert.equal(compareSideToMoveScores(20, Number.POSITIVE_INFINITY), null);
});


test('Stockfish MultiPV parser preserves rank, depth, score perspective and candidate move', () => {
  assert.deepEqual(parseUciInfoLine('info depth 14 seldepth 20 multipv 2 score cp -35 nodes 1000 pv d2d4 d7d5'), {
    depth: 14, rank: 2, scoreCp: -35, scoreType: 'cp', mateIn: null, pv: 'd2d4 d7d5', firstMove: 'd2d4'
  });
  assert.deepEqual(parseUciInfoLine('info depth 9 score mate 3 pv f7f8q'), {
    depth: 9, rank: 1, scoreCp: 30000, scoreType: 'mate', mateIn: 3, pv: 'f7f8q', firstMove: 'f7f8q'
  });
  assert.equal(parseUciInfoLine('info depth 12 multipv 3 score cp 20 pv invalid'), null);
  assert.equal(parseUciInfoLine('bestmove e2e4'), null);
  assert.equal(parseUciInfoLine('info depth 12 multipv 1 score cp 40 lowerbound pv e2e4'), null);
  assert.equal(parseUciInfoLine('info depth 12 multipv 2 score cp -10 upperbound pv d2d4'), null);
});


test('mate scores retain their distance and render as mate rather than fictitious centipawns', () => {
  assert.equal(formatEngineScore(30000, 3), '+#3');
  assert.equal(formatEngineScore(-30000, -5), '−#5');
  assert.equal(formatEngineScore(30000, 0), '#0');
  assert.equal(formatEngineScore(125), '+1.25');
  assert.equal(formatEngineScore(-75), '-0.75');
  assert.equal(formatEngineScore(Number.NaN), '—');
});
