import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { TACTICAL_CURRICULUM } from '../src/tacticalCurriculum.mjs';

test('every tactical curriculum line is legal and alternates white and black',()=>{
  assert.ok(TACTICAL_CURRICULUM.length>=5);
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

test('bishop skewer forces the king away before winning the queen',()=>{
  const puzzle=TACTICAL_CURRICULUM.find(item=>item.id==='bishop-skewer');
  const game=new Chess(puzzle.fen);
  assert.equal(game.move(puzzle.line[0]).san,'Bb5+');
  assert.equal(game.isCheck(),true);
  assert.equal(game.move(puzzle.line[1]).san,'Kc8');
  assert.equal(game.move(puzzle.line[2]).san,'Bxe8');
  assert.equal(game.get('e8')?.type,'b');
});

test('back-rank mating net is a legal checkmate in one',()=>{
  const puzzle=TACTICAL_CURRICULUM.find(item=>item.id==='back-rank-mate');
  const game=new Chess(puzzle.fen);
  assert.equal(game.move(puzzle.line[0]).san,'Qe8#');
  assert.equal(game.isCheckmate(),true);
});
