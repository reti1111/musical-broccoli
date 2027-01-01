import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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

test('bishop skewer wins the queen after the checked king moves away',()=>{
 const game=new Chess('4q3/3k4/8/8/2B5/8/8/7K w - - 0 1');
 assert.equal(game.move('Bb5+').san,'Bb5+');
 assert.equal(game.move('Kc8').san,'Kc8');
 assert.equal(game.move('Bxe8').san,'Bxe8');
 assert.equal(game.get('e8')?.type,'b');
});

test('back-rank queen mate leaves the king with no legal reply',()=>{
 const game=new Chess('6k1/5ppp/8/8/8/8/4Q3/7K w - - 0 1');
 assert.equal(game.move('Qe8#').san,'Qe8#');
 assert.equal(game.isCheckmate(),true);
});


test('daily tactical rotation adds a queen fork, bishop skewer, discovered pin and back-rank mate',()=>{
  const fork=new Chess('2q3k1/8/2N1NPP1/2B5/8/8/8/K7 w - - 0 1');
  assert.equal(fork.move('Ne7+').san,'Ne7+');
  assert.equal(fork.isCheck(),true);
  assert.equal(fork.move('Kh8').san,'Kh8');
  assert.equal(fork.move('Nxc8').san,'Nxc8');
  assert.equal(fork.get('c8')?.type,'n');

  const skewer=new Chess('4q3/3k4/8/8/2B5/8/8/7K w - - 0 1');
  assert.equal(skewer.move('Bb5+').san,'Bb5+');
  assert.equal(skewer.move('Kc8').san,'Kc8');
  assert.equal(skewer.move('Bxe8').san,'Bxe8');
  assert.equal(skewer.get('e8')?.type,'b');

  const discovered=new Chess('4k3/4q3/8/8/4B3/8/8/4R1K1 w - - 0 1');
  assert.equal(discovered.move('Bf5').san,'Bf5');
  assert.equal(discovered.move('Kd8').san,'Kd8');
  assert.equal(discovered.move('Rxe7').san,'Rxe7');
  assert.equal(discovered.get('e7')?.type,'r');

  const mate=new Chess('6k1/5ppp/8/8/8/8/4Q3/7K w - - 0 1');
  assert.equal(mate.move('Qe8#').san,'Qe8#');
  assert.equal(mate.isCheckmate(),true);
});

test('daily tactics pool rotates over all curated puzzles instead of a fixed short subset',()=>{
  const arena=readFileSync(new URL('../src/GambitTacticsArena.tsx',import.meta.url),'utf8');
  for(const id of ['bishop-skewer-queen','knight-fork-queen','discovered-pin-queen','back-rank-mate']) assert.ok(arena.includes("id:'"+id+"'"));
  assert.ok(arena.includes('return day%PUZZLES.length;'));
  assert.ok(arena.includes('const filtered=PUZZLES.map'));
});


test('expanded daily tactical rotation is reachable from the existing training tab',()=>{
  const hub=readFileSync(new URL('../src/TrainingHub.tsx',import.meta.url),'utf8');
  assert.ok(hub.includes("lazy(()=>import('./GambitTacticsArena'))"));
  assert.ok(hub.includes("<GambitTacticsArena/>"));
  assert.ok(hub.includes("tab==='tactics'"));
  assert.ok(hub.includes('Temel taktik laboratuvarı'));
});
