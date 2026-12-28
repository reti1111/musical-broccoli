import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseBotStyleMove } from '../src/botStyleSelection.mjs';

test('center-oriented bots prefer a central candidate when engine scores are close',()=>{
 const fen='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
 const move=chooseBotStyleMove(fen,'Merkez odaklı',[
  {uci:'a2a3',scoreCp:10},
  {uci:'e2e4',scoreCp:0}
 ]);
 assert.equal(move,'e2e4');
});

test('style selection never chooses a move outside the engine safety window',()=>{
 const fen='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
 const move=chooseBotStyleMove(fen,'Merkez odaklı',[
  {uci:'a2a3',scoreCp:0},
  {uci:'e2e4',scoreCp:-120}
 ]);
 assert.equal(move,'a2a3');
});

test('invalid candidate moves are ignored and no-candidate input falls back cleanly',()=>{
 const fen='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
 assert.equal(chooseBotStyleMove(fen,'Dengeli',[{uci:'e2e5',scoreCp:0}]),null);
 assert.equal(chooseBotStyleMove(fen,'Dengeli',[]),null);
});
