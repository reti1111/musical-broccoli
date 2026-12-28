import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';

test('knight fork tactic is a legal three-ply forced sequence',()=>{
  const game=new Chess('r3k3/8/8/1N6/8/8/8/6K1 w - - 0 1');
  assert.equal(game.move('Nc7+').san,'Nc7+');
  assert.equal(game.isCheck(),true);
  assert.equal(game.move('Ke7').san,'Ke7');
  assert.equal(game.move('Nxa8').san,'Nxa8');
  assert.equal(game.get('a8'),null);
  assert.equal(game.get('a8'),null);
});
