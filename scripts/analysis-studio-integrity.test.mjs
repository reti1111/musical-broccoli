import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseUciInfoLine, scoreToWhitePerspective, mateToWhitePerspective, normalizeMoveLossForBestMove } from '../src/moveFeedback.mjs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('UCI centipawn scores are converted to White perspective for both sides to move', () => {
  assert.equal(scoreToWhitePerspective(125, 'w'), 125);
  assert.equal(scoreToWhitePerspective(125, 'b'), -125);
  assert.equal(scoreToWhitePerspective(-240, 'b'), 240);
  assert.equal(scoreToWhitePerspective(Number.NaN, 'w'), null);
});

test('UCI mate distances preserve winning side when converting perspective', () => {
  assert.equal(mateToWhitePerspective(3, 'w'), 3);
  assert.equal(mateToWhitePerspective(3, 'b'), -3);
  assert.equal(mateToWhitePerspective(-2, 'b'), 2);
  assert.equal(mateToWhitePerspective(1, 'x'), null);
});

test('UCI parser rejects bound scores and malformed principal variations', () => {
  assert.equal(parseUciInfoLine('info depth 18 score cp 32 lowerbound pv e2e4'), null);
  assert.equal(parseUciInfoLine('info depth 18 score cp 32 upperbound pv e2e4'), null);
  assert.equal(parseUciInfoLine('info depth 18 score cp 32 pv not-a-move'), null);
  const parsed = parseUciInfoLine('info depth 18 seldepth 24 multipv 2 score cp -35 nodes 1000 pv e7e5 g1f3');
  assert.deepEqual(parsed, { depth: 18, rank: 2, scoreCp: -35, scoreType: 'cp', mateIn: null, pv: 'e7e5 g1f3', firstMove: 'e7e5' });
});

test('Analysis Studio only displays candidate lines from the same deepest completed MultiPV depth', () => {
  const analysis = read('src/AnalysisStudio.tsx');
  assert.ok(analysis.includes('parseUciInfoLine(line)'));
  assert.ok(analysis.includes('if(info.depth>candidateDepth){candidateDepth=info.depth;latest.clear();}'));
  assert.ok(analysis.includes('if(info.depth!==candidateDepth)return;'));
  assert.ok(analysis.includes('info.rank>multiPv'));
  assert.ok(analysis.includes("'analysis-studio-uci-v2'"));
  assert.ok(!analysis.includes("sideToMove==='w'"));
});

test('Opening Explorer and Syzygy requests settle independently', () => {
  const analysis = read('src/AnalysisStudio.tsx');
  assert.ok(analysis.includes('Promise.allSettled([explorerTask,tablebaseTask])'));
  assert.ok(analysis.includes("if(explorerOutcome.status==='fulfilled')setExplorerResult"));
  assert.ok(analysis.includes("if(tablebaseOutcome.status==='fulfilled')setTablebaseResult"));
});

test('Game Review tactical board targets are included in the TypeScript contract', () => {
  const declaration = read('src/tacticalInsights.d.mts');
  assert.ok(declaration.includes('targets?: string[]'));
  const review = read('src/GameReview.tsx');
  assert.ok(review.includes('tacticalInsight?.targets'));
  assert.ok(review.includes('Motor gücü · Stockfish Dev → 19 Lite yedek'));
});


test('Analysis Studio imports recursive standard RAV trees and replaces stale study branches', () => {
  const analysis = read('src/AnalysisStudio.tsx');
  const importer = read('src/studyPgnExport.mjs');
  assert.ok(analysis.includes('parseStandardPgnVariations(source.trim())'));
  assert.ok(analysis.includes('setVariations(importedBranches)'));
  assert.ok(importer.includes('export function parseStandardPgnVariations(pgn)'));
  assert.ok(importer.includes('parentId:current.variation.id,branchPly:current.lastMoveIndex'));
});

test('Analysis position can be handed to the bot arena without resetting the selected FEN', () => {
  const analysis = read('src/AnalysisStudio.tsx');
  const app = read('src/App.tsx');
  assert.ok(analysis.includes('onPlayPosition?.(positionFen)'));
  assert.ok(app.includes("onPlayPosition={(fen)=>{if(localStorage.getItem('veyra-lichess-live-game-id'))"));
  assert.ok(app.includes("setPendingAnalysisBotFen(fen);navigateToPage('play');"));
  assert.ok(app.includes('new Chess(pendingAnalysisBotFen)'));
  assert.ok(app.includes('setHumanColor(side);setOrientation(side)'));
});

test('Cloud Eval responses are discarded after cancellation and must match the requested FEN', () => {
  const analysis = read('src/AnalysisStudio.tsx');
  assert.ok(analysis.includes('if(controller.signal.aborted)return;\n   if(result.fen!==positionFen)'));
  assert.ok(analysis.includes("Bulut değerlendirmesi yanıtı seçili konumla eşleşmiyor"));
});

test('local play commits moves on a cloned Chess instance instead of mutating React state', () => {
  const app = read('src/App.tsx');
  const attemptMove = app.slice(app.indexOf('function attemptMove('), app.indexOf('function queuePremove('));
  assert.ok(attemptMove.includes('const next=cloneCurrentGame();'));
  assert.ok(attemptMove.includes('const played=next.move('));
  assert.ok(attemptMove.includes('refresh(next,{from,to},piece.color,previousFen,played)'));
  assert.ok(!attemptMove.includes('const played=game.move('));
});

test('analysis moves derive the complete game history from one canonical Chess state', () => {
 const analysis = read('src/AnalysisStudio.tsx');
 const history = read('src/analysisGameHistory.mjs');
 assert.ok(analysis.includes("import { replayGameWithHistory } from './analysisGameHistory.mjs'"));
 assert.ok(analysis.includes('const analysisSession=useMemo(()=>buildAnalysisSession(game,{selectedPly:historyPreviewPly??moves.length,variations,evaluations:gameGraph.map(point=>({ply:point.ply,fen:point.fen,scoreWhite:point.score}))}),[game,historyPreviewPly,moves.length,variations,gameGraph]);'));
 assert.ok(analysis.includes('analysisSession.positions'));
 assert.ok(analysis.includes('const cloneGameWithHistory=()=>replayGameWithHistory(game,INITIAL_FEN).game;'));
 assert.ok(analysis.includes('const next=cloneGameWithHistory();'));
 assert.ok(analysis.includes('if(!next.undo())throw new Error'));
 assert.ok(analysis.includes('hamle geçmişi korundu.'));
 assert.ok(!analysis.includes('const [past,setPast]'), 'the duplicate FEN-only history state must be removed');
 assert.ok(!analysis.includes('new Chess(game.fen())'), 'live moves must not clone from FEN alone');
 assert.ok(history.includes('game.history({ verbose: true })'));
 assert.ok(history.includes('const session = buildAnalysisSession(game);'));
 assert.ok(history.includes('const positions = session.positions;'));
});
test('analysis global shortcuts ignore editable controls, links and modifier-key combinations', () => {
 const analysis = read('src/AnalysisStudio.tsx');
 assert.ok(analysis.includes('event.defaultPrevented||event.altKey||event.ctrlKey||event.metaKey'));
 assert.ok(analysis.includes("target.closest('button,a,[role=\"button\"],[role=\"link\"],[data-board-square],.analysis-board')"));
});

test('Analysis Studio toolbar arrow controls are not blocked by the global arrow preference', () => {
  const analysis = read('src/AnalysisStudio.tsx');
  assert.ok(analysis.includes('const engineFrom=showBestMoveArrow&&'));
  assert.ok(analysis.includes('const engineTo=showBestMoveArrow&&'));
  assert.ok(analysis.includes('{arrowLines.map(line=>'));
  assert.ok(!analysis.includes('{uiSettings.showEngineArrows&&arrowLines.map(line=>'));
});

test('anonymous sessions are allowed to load the read-only social snapshot for Messages', () => {
  const api = read('supabase/functions/veyra-game-api/index.ts');
  const start = api.indexOf('const guestAllowedActions = new Set([');
  const end = api.indexOf(']);', start);
  assert.ok(start >= 0 && end > start, 'guest action allowlist exists');
  assert.ok(api.slice(start, end).includes("'social_snapshot'"));
});

test('responsive grouped navigation scrolls at intrinsic width instead of clipping labels', () => {
  const styles = read('src/experience.css');
  assert.ok(styles.includes('.app-page-tabs-group{flex:0 0 auto;min-width:max-content}'));
  assert.ok(styles.includes('.app-page-tabs-list{flex:1 1 auto;min-width:0;overflow-x:auto;'));
  assert.ok(styles.includes('.app-page-tabs-list::-webkit-scrollbar-thumb'));
});

test('the engine best move never receives artificial centipawn loss from search-depth drift', () => {
  assert.equal(normalizeMoveLossForBestMove(3, 'e2e4', 'e2e4'), 0);
  assert.equal(normalizeMoveLossForBestMove(18, 'e2e4', 'd2d4'), 18);
  assert.equal(normalizeMoveLossForBestMove(Number.NaN, 'e2e4', 'e2e4'), null);
  const review = read('src/GameReview.tsx');
  const app = read('src/App.tsx');
  assert.ok(review.includes('normalizeMoveLossForBestMove(scoreComparison.lossCp,uciKey(moveList[index]),bestMove)'));
  assert.ok(app.includes('normalizeMoveLossForBestMove(rawLoss,playedUci,bestUci)'));
});

test('Analysis Studio renders and exports the canonical session-validated variation tree',()=>{
 const analysis=read('src/AnalysisStudio.tsx');
 assert.ok(analysis.includes('const validatedVariations=analysisSession.variations as unknown as Variation[]'));
 assert.ok(analysis.includes('validatedVariations.map(item=>'));
 assert.ok(analysis.includes('variations:validatedVariations'));
});


test('evaluation graph rejects UCI bound scores and converts exact cp/mate scores to White perspective', async () => {
  const { parseUciGraphEvaluation } = await import('../src/moveFeedback.mjs');
  assert.equal(typeof parseUciGraphEvaluation, 'function');
  assert.equal(parseUciGraphEvaluation('info depth 18 score cp 32 lowerbound pv e2e4', 'w'), null);
  assert.equal(parseUciGraphEvaluation('info depth 18 score cp 32 upperbound pv e2e4', 'w'), null);
  assert.deepEqual(parseUciGraphEvaluation('info depth 18 score cp 32 pv e2e4', 'w'), { depth: 18, scoreWhite: 32 });
  assert.deepEqual(parseUciGraphEvaluation('info depth 18 score cp 32 pv e2e4', 'b'), { depth: 18, scoreWhite: -32 });
  assert.deepEqual(parseUciGraphEvaluation('info depth 18 score mate 3 pv e2e4', 'w'), { depth: 18, scoreWhite: 29700 });
  assert.deepEqual(parseUciGraphEvaluation('info depth 18 score mate -2 pv e2e4', 'b'), { depth: 18, scoreWhite: 29800 });
  assert.deepEqual(parseUciGraphEvaluation('info depth 0 score mate 0', 'w'), { depth: 0, scoreWhite: -30000 });
  assert.deepEqual(parseUciGraphEvaluation('info depth 0 score cp 0', 'w'), { depth: 0, scoreWhite: 0 });
  assert.equal(parseUciGraphEvaluation('info depth 18 score cp 32 pv invalid', 'w'), null);
  const analysis = read('src/AnalysisStudio.tsx');
  assert.ok(analysis.includes('parseUciGraphEvaluation(line,side)'));
  const declaration = read('src/moveFeedback.d.mts');
  assert.ok(declaration.includes('export function parseUciGraphEvaluation('));
});
