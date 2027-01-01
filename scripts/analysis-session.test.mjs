import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { analysisReportMatchesSession, buildAnalysisSession, selectAnalysisSessionPly } from '../src/analysisSession.mjs';

test('analysis session creates one FEN timeline with pre-move and post-move positions', () => {
  const game = new Chess();
  game.loadPgn('1. e4 e5 2. Nf3 Nc6');
  const session = buildAnalysisSession(game);
  assert.equal(session.moves.length, 4);
  assert.equal(session.positions.length, 5);
  assert.equal(session.moves[0].san, 'e4');
  assert.equal(session.moves[0].beforeFen, session.positions[0]);
  assert.equal(session.moves[0].afterFen, session.positions[1]);
  assert.equal(session.selectedPly, 4);
  assert.equal(session.selectedFen, game.fen());
});

test('analysis session preserves custom PGN starting FEN', () => {
  const game = new Chess('4k3/8/8/8/8/8/8/4K3 w - - 0 1');
  game.setHeader('SetUp', '1');
  game.setHeader('FEN', game.fen());
  game.move('Kd2');
  const session = buildAnalysisSession(game);
  assert.equal(session.startFen, '4k3/8/8/8/8/8/8/4K3 w - - 0 1');
  assert.equal(session.positions.length, 2);
});

test('report entries are accepted only when ply and both FENs match', () => {
  const game = new Chess();
  game.loadPgn('1. e4 e5');
  const base = buildAnalysisSession(game);
  const valid = { ply: 1, fen: base.positions[0], afterFen: base.positions[1], evalWhite: 24 };
  const stale = { ply: 2, fen: base.positions[0], afterFen: base.positions[2], evalWhite: -30 };
  const session = buildAnalysisSession(game, { report: [valid, stale] });
  assert.deepEqual(session.report, [valid]);
  assert.deepEqual(session.rejectedReportPlies, [2]);
  assert.equal(session.evaluationGraph[1].scoreWhite, 24);
  assert.equal(session.evaluationGraph[2].scoreWhite, null);
  assert.equal(analysisReportMatchesSession(base, [valid]), true);
  assert.equal(analysisReportMatchesSession(base, [valid, stale]), false);
});

test('selected ply is clamped and always resolves to the same timeline FEN', () => {
  const game = new Chess();
  game.loadPgn('1. d4 d5 2. c4');
  const session = buildAnalysisSession(game);
  const selected = selectAnalysisSessionPly(session, 999);
  assert.equal(selected.selectedPly, 3);
  assert.equal(selected.selectedFen, session.positions[3]);
  assert.equal(selectAnalysisSessionPly(session, -2).selectedPly, 0);
});

test('only legal SAN variations are admitted to the session tree', () => {
  const game = new Chess();
  game.loadPgn('1. e4 e5');
  const session = buildAnalysisSession(game, { variations: [
    { id: 'legal', fen: game.fen(), san: ['Nf3', 'Nc6'] },
    { id: 'illegal', fen: game.fen(), san: ['Qh9'] }
  ] });
  assert.equal(session.variations.length, 1);
  assert.equal(session.variations[0].id, 'legal');
});

test('evaluation graph accepts only samples whose FEN matches the selected ply', () => {
  const game = new Chess();
  game.loadPgn('1. c4 e5 2. Nc3');
  const base = buildAnalysisSession(game);
  const session = buildAnalysisSession(game, { evaluations: [
    { ply: 0, fen: base.positions[0], scoreWhite: 0 },
    { ply: 2, fen: base.positions[2], scoreWhite: 18 },
    { ply: 3, fen: base.positions[1], scoreWhite: 900 }
  ] });
  assert.equal(session.evaluationGraph[0].scoreWhite, 0);
  assert.equal(session.evaluationGraph[2].scoreWhite, 18);
  assert.equal(session.evaluationGraph[3].scoreWhite, null);
});

test('analysis session uses the current FEN for an unplayed custom position', () => {
  const customFen='4k3/8/8/8/8/8/4P3/4K3 w - - 0 1';
  const game=new Chess(customFen);
  const session=buildAnalysisSession(game);
  assert.equal(session.startFen,customFen);
  assert.equal(session.selectedFen,customFen);
  assert.deepEqual(session.positions,[customFen]);
});

test('variation tree rejects dangling parents and duplicate variation IDs', () => {
  const game = new Chess();
  game.loadPgn('1. e4 e5');
  const parent = new Chess(game.fen());
  parent.move('Nf3');
  const session = buildAnalysisSession(game, { variations: [
    { id:'parent', name:'Parent', fen:game.fen(), san:['Nf3'] },
    { id:'child', name:'Child', parentId:'parent', fen:parent.fen(), san:['Nc6'] },
    { id:'orphan', name:'Orphan', parentId:'missing', fen:game.fen(), san:['Bc4'] },
    { id:'parent', name:'Duplicate', fen:game.fen(), san:['Bc4'] }
  ] });
  assert.deepEqual(session.variations.map(item=>item.id),['parent','child']);
});
