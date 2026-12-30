import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('shared board drag helper supports mouse and touch gestures', () => {
  const source = read('src/boardDrag.ts');
  for (const token of ['useBoardDrag', 'onDragStart', 'onDragOver', 'onDrop', 'onPointerDown', 'onPointerUp', 'shouldIgnoreClick', 'data-board-square', 'elementFromPoint']) {
    assert.ok(source.includes(token), 'missing interaction: ' + token);
  }
});

test('all interactive board surfaces expose drag/drop handlers', () => {
  const files = [
    'src/OnlinePlay.tsx',
    'src/LichessServerPlay.tsx',
    'src/VariantBoard.tsx',
    'src/GambitBoardTrainer.tsx',
    'src/GambitTacticsArena.tsx',
    'src/DailyPuzzleCenter.tsx',
    'src/EndgameLab.tsx',
    'src/AnalysisStudio.tsx',
    'src/StudyCenter.tsx',
    'src/TrainingHub.tsx',
    'src/PuzzleRushCenter.tsx',
    'src/TacticalDuelCenter.tsx',
    'src/GameReview.tsx'
  ];
  for (const path of files) {
    const source = read(path);
    assert.ok(source.includes("from './boardDrag'"), path + ' must use the shared board interaction');
    assert.ok(source.includes('boardDrag.squareProps'), path + ' must accept drops on squares');
    assert.ok(source.includes('boardDrag.pieceProps'), path + ' must expose draggable pieces');
    assert.ok(source.includes('shouldIgnoreClick'), path + ' must prevent duplicate touch clicks');
  }
});

test('main game keeps drag and touch input while board surfaces are isolated', () => {
  const app = read('src/App.tsx');
  const css = read('src/style.css');
  assert.ok(app.includes('onDragStart'));
  assert.ok(app.includes('onPointerDown'));
  assert.ok(app.includes('onPointerUp'));
  assert.ok(css.includes('contain:layout paint'));
  assert.ok(css.includes('touch-action:none'));
});

test('live game clocks use server-adjusted sub-second display ticks', () => {
  const app = read('src/App.tsx');
  assert.ok(app.includes("setClocks(c=>({...c,[game.turn()]:Math.max(0,c[game.turn()]-elapsed)}));},1000)"));
  assert.ok(read('src/OnlinePlay.tsx').includes('setNow(Date.now()+serverClockOffsetRef.current),250'), 'OnlinePlay should use the measured server offset and a responsive display tick');
  assert.ok(read('src/FriendSpectator.tsx').includes('setNow(Date.now()),1000'), 'FriendSpectator should keep its one-second display tick');
  assert.ok(read('src/LichessServerPlay.tsx').includes('setNow(Date.now()), 1000'));
});

test('touch click suppression resets on the next pointer gesture, including empty squares', () => {
  const source = read('src/boardDrag.ts');
  assert.ok(source.includes("if (event.pointerType === 'touch') suppressClick.current = false"));
  assert.ok(source.includes("if (event.pointerType === 'touch' && touchFrom.current === null) suppressClick.current = false"));
  assert.ok(source.includes("onPointerDown: (event: PointerEvent<HTMLElement>) => {"));
});


test('shared board runtime captures touch drags and keeps bounded resize/performance samples', () => {
  const runtime = read('src/boardRuntime.ts');
  for (const token of ['setPointerCapture', 'ResizeObserver', 'MutationObserver', 'longTasks.length > 30', 'boardSizes.length > 12', 'dispose']) {
    assert.ok(runtime.includes(token), 'missing runtime safeguard: ' + token);
  }
});

test('board performance stylesheet isolates layout, supports all live themes and outlines both piece colors', () => {
  const css = read('src/board-performance.css');
  for (const token of [
    'contain: layout paint style',
    'touch-action: none',
    '.board.board-forest',
    '.board.board-classic',
    '.board.board-blue',
    '.board.board-walnut',
    '.board.board-marble',
    '.board.board-royal',
    '.board.board-dusk',
    '.board.board-tournament',
    '.board.board-carbon',
    '.board.board-ice',
    '.board.board-rose',
    '.board .white-piece',
    '.board .black-piece',
    'content-visibility: auto',
  ]) assert.ok(css.includes(token), 'missing board treatment: ' + token);
  const entry = read('src/main.tsx');
  assert.ok(entry.includes("import './board-performance.css'"));
  assert.ok(entry.includes('installBoardRuntime()'));
});


test('main game clones the complete move tree instead of resetting history from the current FEN', () => {
  const app = read('src/App.tsx');
  assert.ok(app.includes('function cloneCurrentGame():Chess'));
  assert.ok(app.includes('for(const move of game.history({verbose:true}))'));
  assert.ok(app.includes('gameStartFenRef.current=puzzle.fen'));
  assert.ok(app.includes("position.setHeader('FEN',pendingAnalysisBotFen)"));
  assert.ok(app.includes("next.setHeader('FEN',source)"));
  assert.ok(!app.includes('new Chess(game.fen())'), 'move/undo paths must not discard earlier plies');
});


test('local move feedback yields briefly to rapid board input before starting Stockfish', () => {
  const app = read('src/App.tsx');
  assert.ok(app.includes('liveFeedbackStartTimerRef'));
  assert.ok(app.includes('scheduleLiveMoveAnalysis'));
  assert.ok(app.includes('},350);'));
  assert.ok(app.includes('liveFeedbackStartTimerRef.current!==null){window.clearTimeout(liveFeedbackStartTimerRef.current)'));
  assert.ok(app.includes('else if(!vsComputer)scheduleLiveMoveAnalysis'));
});
