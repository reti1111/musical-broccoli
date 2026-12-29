import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { TACTICAL_CURRICULUM } from '../src/tacticalCurriculum.mjs';

test('every tactical curriculum line is legal and alternates white and black',()=>{
  assert.ok(TACTICAL_CURRICULUM.length>=3);
  for(const puzzle of TACTICAL_CURRICULUM){
    const game=new Chess(puzzle.fen);
    assert.equal(game.turn(),'w',puzzle.id+' starts with White');
    for(const san of puzzle.line){
      const move=game.move(san);
      assert.ok(move,puzzle.id+' contains legal SAN '+san);
    }
    assert.ok(puzzle.theme&&puzzle.explanation&&puzzle.rating>0);
  }
});

test('the knight fork line checks the king before winning the rook',()=>{
  const puzzle=TACTICAL_CURRICULUM.find(item=>item.id==='knight-fork');
  const game=new Chess(puzzle.fen);
  assert.equal(game.move(puzzle.line[0]).san,'Nc7+');
  assert.equal(game.isCheck(),true);
  assert.equal(game.move(puzzle.line[1]).san,'Ke7');
  assert.equal(game.move(puzzle.line[2]).san,'Nxa8');
  assert.equal(game.get('a8')?.type,'n');
});
