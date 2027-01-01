import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('Puzzle Streak reuses the validated Rush puzzle pool and stores a local best streak', () => {
  const rush = read('src/PuzzleRushCenter.tsx');
  const streak = read('src/PuzzleStreakCenter.tsx');
  const hub = read('src/TrainingHub.tsx');
  assert.ok(rush.includes('export const RUSH_PUZZLES'));
  assert.ok(streak.includes("import { RUSH_PUZZLES } from './PuzzleRushCenter'"));
  assert.ok(streak.includes("const STORAGE = 'veyra:puzzle-streak:v1'"));
  assert.ok(streak.includes('const remaining = lives-1'));
  assert.ok(streak.includes('setScore(value=>value+1)'));
  assert.match(streak, /if\s*\(!running\s*\|\|\s*finished\s*\|\|\s*step\?\.by\s*!==\s*'player'\)/);
  assert.ok(hub.includes("tabButton('streak','Puzzle Streak')"));
  assert.ok(hub.includes('<PuzzleStreakCenter/>'));
});

test('Puzzle Streak has no timer dependency and ends after three wrong answers', () => {
  const streak = read('src/PuzzleStreakCenter.tsx');
  assert.ok(!streak.includes('setInterval'));
  assert.ok(streak.includes('if (remaining<=0)'));
  assert.ok(streak.includes('setFinished(true)'));
  assert.ok(streak.includes('Üç canını kullandın'));
});
