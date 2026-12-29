import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { MASTER_GAMES } from '../src/masterGames.mjs';

test('every curated master game PGN loads and replays to its declared result',()=>{
  assert.ok(MASTER_GAMES.length>=2);
  for(const item of MASTER_GAMES){
    const game=new Chess();
    game.loadPgn(item.pgn);
    assert.ok(game.history().length>20,item.id+' should contain a full instructive game');
    assert.equal(game.header().Result,item.result,item.id+' result header must match');
    assert.ok(item.annotations.length>=2);
    assert.ok(item.annotations.every(note=>note.ply>=0&&note.ply<=game.history().length));
  }
});

test('Morphy Opera game ends in checkmate',()=>{
  const item=MASTER_GAMES.find(game=>game.id==='morphy-opera-1858');
  const game=new Chess();
  game.loadPgn(item.pgn);
  assert.equal(game.isCheckmate(),true);
  assert.equal(game.history().at(-1),'Rd8#');
});
