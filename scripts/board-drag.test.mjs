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

test('board clock refreshes do not force four React renders per second', () => {
  for (const path of ['src/App.tsx', 'src/OnlinePlay.tsx', 'src/LichessServerPlay.tsx', 'src/FriendSpectator.tsx']) {
    const source = read(path);
    assert.ok(source.includes('1000'), path + ' should use a one-second display tick');
    assert.ok(!source.includes('setNow(Date.now()), 250') && !source.includes('setNow(Date.now()),250') && !source.includes('},250);'), path + ' should not tick board clocks four times per second');
  }
});
