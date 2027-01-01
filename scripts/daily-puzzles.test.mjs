import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';

const source=readFileSync(new URL('../src/dailyPuzzleBank.ts',import.meta.url),'utf8');
const match=source.match(/export const DAILY_PUZZLES:DailyPuzzle\[\]=([\s\S]*?);\s*export const DAILY_START/);
assert.ok(match,'Daily puzzle array should be present as JSON data');
const puzzles=JSON.parse(match[1]);
const start=source.match(/DAILY_START='(\d{4}-\d{2}-\d{2})'/)?.[1];
const end=source.match(/DAILY_END='(\d{4}-\d{2}-\d{2})'/)?.[1];

test('daily puzzle calendar covers every date from 2026-01-01 through 2027-12-31',()=>{
  assert.equal(start,'2026-01-01');
  assert.equal(end,'2027-12-31');
  assert.equal((Date.parse(end+'T00:00:00Z')-Date.parse(start+'T00:00:00Z'))/86400000+1,730);
  assert.equal(puzzles.length,730);
  assert.equal(new Set(puzzles.map(p=>p.key)).size,730);
  assert.equal(new Set(puzzles.map(p=>p.id)).size,730);
});

test('all 730 daily puzzle FENs and one-move solutions are legal and consistent',()=>{
  for(const puzzle of puzzles){
    const game=new Chess(puzzle.fen);
    const move=game.move({from:puzzle.solution.slice(0,2),to:puzzle.solution.slice(2,4),...(puzzle.solution[4]?{promotion:puzzle.solution[4]}:{})});
    assert.ok(move,'Puzzle '+puzzle.id+' solution must be legal');
    assert.equal(move.from+move.to+(move.promotion??''),puzzle.solution,'Puzzle '+puzzle.id+' UCI must match');
    if(puzzle.goal!=='tactic') assert.ok(game.isCheckmate(),'Puzzle '+puzzle.id+' must end in checkmate');
  }
});
const puzzleUi=readFileSync(new URL('../src/DailyPuzzleCenter.tsx',import.meta.url),'utf8');

test('daily puzzle offers progressive source-square and destination-square hints',()=>{
  assert.ok(puzzleUi.includes('hintLevel>=1'));
  assert.ok(puzzleUi.includes('hintLevel>=2'));
  assert.ok(puzzleUi.includes('hint-from'));
  assert.ok(puzzleUi.includes('hint-to'));
  assert.ok(puzzleUi.includes('setHintLevel(0)'), 'hints must reset when the selected day changes');
  assert.ok(puzzleUi.includes('Hedefi göster'), 'the second hint should reveal the destination square');
});

test('daily bank includes validated non-mate tactical themes',()=>{
  const tactical=puzzles.filter(p=>p.goal==='tactic');
  assert.equal(tactical.length,4);
  assert.ok(tactical.some(p=>p.theme.includes('Çatal')));
  assert.ok(tactical.some(p=>p.theme.includes('Açmaz')));
  assert.ok(tactical.some(p=>p.theme.includes('Hat saldırısı')));
  assert.ok(tactical.some(p=>p.theme.includes('Oyunsonu')));
});
