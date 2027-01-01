import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseBotStyleMove, parseUciBestMove } from '../src/botStyleSelection.mjs';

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


test('malformed candidate entries are ignored without crashing',()=>{
 const fen='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
 assert.equal(chooseBotStyleMove(fen,'Merkez odaklı',[null,undefined,{}, {uci:'e2e4',scoreCp:0}]),'e2e4');
});

test('invalid safety windows fall back safely and never empty the legal candidate pool',()=>{
 const fen='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
 const candidates=[{uci:'a2a3',scoreCp:0},{uci:'e2e4',scoreCp:-20}];
 assert.equal(chooseBotStyleMove(fen,'Merkez odaklı',candidates,-10),'a2a3');
 assert.equal(chooseBotStyleMove(fen,'Merkez odaklı',candidates,Number.NaN),'e2e4');
});

test('black-to-move candidates are validated from the supplied position',()=>{
 const fen='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR b KQkq - 0 1';
 assert.equal(chooseBotStyleMove(fen,'Dengeli',[{uci:'e7e5',scoreCp:0},{uci:'e7e4',scoreCp:20}]),'e7e5');
});


test('bot candidates cannot move a pinned piece if that exposes their own king',()=>{
 const fen='k3r3/8/8/8/8/8/4R3/4K3 w - - 0 1';
 const move=chooseBotStyleMove(fen,'Taktikçi',[
  {uci:'e2f2',scoreCp:900},
  {uci:'e2e3',scoreCp:0}
 ]);
 assert.equal(move,'e2e3');
});

test('promotion candidates must specify a legal promotion piece',()=>{
 const fen='4k3/P7/8/8/8/8/8/4K3 w - - 0 1';
 assert.equal(chooseBotStyleMove(fen,'Dengeli',[
  {uci:'a7a8',scoreCp:1000},
  {uci:'a7a8q',scoreCp:50}
 ]),'a7a8q');
});

test('non-finite engine scores and malformed UCI tokens are excluded',()=>{
 const fen='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
 assert.equal(chooseBotStyleMove(fen,'Dengeli',[
  {uci:'e2e4',scoreCp:Number.POSITIVE_INFINITY},
  {uci:'not-uci',scoreCp:1000},
  {uci:'d2d4',scoreCp:10}
 ]),'d2d4');
});

test('terminal positions never produce a bot move',()=>{
 const fen='7k/6Q1/6K1/8/8/8/8/8 b - - 0 1';
 assert.equal(chooseBotStyleMove(fen,'Taktikçi',[{uci:'h8h7',scoreCp:1000}]),null);
});


test('beginner and club-level styles influence only moves inside their configured safety window',()=>{
 const fen='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
 const candidates=[{uci:'a2a3',scoreCp:0},{uci:'g1f3',scoreCp:-30}];
 assert.equal(chooseBotStyleMove(fen,'Sakin başlangıç',candidates,35),'g1f3');
 assert.equal(chooseBotStyleMove(fen,'Sakin başlangıç',candidates,20),'a2a3');
});

test('development and positional profiles have distinct opening preferences',()=>{
 const fen='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
 const candidates=[{uci:'a2a3',scoreCp:0},{uci:'g1f3',scoreCp:-10},{uci:'e2e4',scoreCp:-15}];
 assert.equal(chooseBotStyleMove(fen,'Gelişim odaklı',candidates,55),'g1f3');
 assert.equal(chooseBotStyleMove(fen,'Konumsal',candidates,55),'e2e4');
});

test('all skill tiers apply style selection while retaining a narrower beginner loss window',async()=>{
 const { readFile } = await import('node:fs/promises');
 const source=await readFile(new URL('../src/App.tsx',import.meta.url),'utf8');
 assert.ok(source.includes('const styleLossWindow=skillLevel<4?35:skillLevel<8?45:55'));
 assert.ok(source.includes('chooseBotStyleMove(fen,activeOpponent.style,[...styleCandidates.values()],styleLossWindow)'));
 assert.ok(!source.includes('skillLevel>=8?chooseBotStyleMove'));
});


test('Stockfish bestmove parser handles legal UCI, ponder and terminal tokens',()=>{
 assert.equal(parseUciBestMove('bestmove e2e4'),'e2e4');
 assert.equal(parseUciBestMove('bestmove e7e8q ponder a2a1q'),'e7e8q');
 assert.equal(parseUciBestMove('bestmove (none)'),' (none)'.trim());
 assert.equal(parseUciBestMove('bestmove 0000'),'0000');
 assert.equal(parseUciBestMove('bestmove e2e4 ponder'),null);
 assert.equal(parseUciBestMove('info depth 12'),null);
 assert.equal(parseUciBestMove('bestmove invalid'),null);
 assert.equal(parseUciBestMove('bestmove e2e5'),null);
});


test('live bot applies the parsed UCI bestmove instead of splitting with an escaped whitespace regex',async()=>{
 const { readFile } = await import('node:fs/promises');
 const source=await readFile(new URL('../src/App.tsx',import.meta.url),'utf8');
 assert.ok(source.includes('const engineToken=parseUciBestMove(line)'));
 assert.ok(source.includes("import { chooseBotStyleMove, parseUciBestMove } from './botStyleSelection.mjs'"));
 assert.ok(!source.includes('line.split(/\\\\s+/)'));
});
