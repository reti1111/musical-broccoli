import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';

test('knight fork tactic is a legal three-ply forced sequence',()=>{
  const game=new Chess('r3k3/8/8/1N6/8/8/8/6K1 w - - 0 1');
  assert.equal(game.move('Nc7+').san,'Nc7+');
  assert.equal(game.isCheck(),true);
  assert.equal(game.move('Ke7').san,'Ke7');
  assert.equal(game.move('Nxa8').san,'Nxa8');
  assert.deepEqual(game.get('a8'),{type:'n',color:'w'});
});

test('absolute pin puzzle legally wins the queen with a protected rook capture',()=>{
 const game=new Chess('4k3/4q3/8/8/1B6/8/8/4R1K1 w - - 0 1');
 assert.equal(game.move('Rxe7+').san,'Rxe7+');
 assert.equal(game.isCheck(),true);
 assert.equal(game.move('Kd8').san,'Kd8');
 assert.equal(game.get('e7')?.type,'r');
});

test('rook-file pin wins the queen with check and a legal king reply',()=>{
 const game=new Chess('k7/q7/8/8/3B4/2K5/8/R7 w - - 0 1');
 assert.equal(game.move('Rxa7+').san,'Rxa7+');
 assert.equal(game.isCheck(),true);
 assert.equal(game.move('Kb8').san,'Kb8');
 assert.equal(game.get('a7')?.type,'r');
});
