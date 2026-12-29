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

test('board clock display ticks once per second', () => {
  const app = read('src/App.tsx');
  assert.ok(app.includes("setClocks(c=>({...c,[game.turn()]:Math.max(0,c[game.turn()]-elapsed)}));},1000)"));
  for (const path of ['src/OnlinePlay.tsx', 'src/FriendSpectator.tsx']) {
    assert.ok(read(path).includes('setNow(Date.now()),1000'), path + ' should use a one-second display tick');
  }
  assert.ok(read('src/LichessServerPlay.tsx').includes('setNow(Date.now()), 1000'));
});

test('touch click suppression resets on the next pointer gesture, including empty squares', () => {
  const source = read('src/boardDrag.ts');
  assert.ok(source.includes("if (event.pointerType === 'touch') suppressClick.current = false"));
  assert.ok(source.includes("if (event.pointerType === 'touch' && touchFrom.current === null) suppressClick.current = false"));
  assert.ok(source.includes("onPointerDown: (event: PointerEvent<HTMLElement>) => {"));
});
