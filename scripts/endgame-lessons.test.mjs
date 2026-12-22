import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { ENDGAME_LESSONS } from '../src/endgameLessons.mjs';

test('every endgame lesson has a legal solution',()=>{
  for(const lesson of ENDGAME_LESSONS){
    const game=new Chess(lesson.fen);
    const move=game.move(lesson.solution);
    assert.ok(move,lesson.id+' solution must be legal');
    if(lesson.solution.endsWith('#'))assert.equal(game.isCheckmate(),true,lesson.id+' must actually be mate');
  }
});
test('promotion lesson SAN includes the check marker',()=>{
  const lesson=ENDGAME_LESSONS.find(item=>item.id==='promotion');
  const game=new Chess(lesson.fen);
  const move=game.move(lesson.solution);
  assert.equal(move.san,'e8=Q+');
});
