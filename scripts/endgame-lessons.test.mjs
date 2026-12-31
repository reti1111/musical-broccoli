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
test('bishop-and-knight lesson is a legal KBNK position with its tablebase-validated checkpoint',()=>{
  const lesson=ENDGAME_LESSONS.find(item=>item.id==='bishop-knight-mate-start');
  assert.ok(lesson,'KBNK lesson must exist');
  const game=new Chess(lesson.fen);
  const pieces=game.board().flat().filter(Boolean);
  assert.equal(pieces.length,4,'KBNK checkpoint must contain exactly four pieces');
  assert.equal(pieces.filter(piece=>piece.color==='w'&&piece.type==='k').length,1);
  assert.equal(pieces.filter(piece=>piece.color==='w'&&piece.type==='b').length,1);
  assert.equal(pieces.filter(piece=>piece.color==='w'&&piece.type==='n').length,1);
  assert.equal(pieces.filter(piece=>piece.color==='b'&&piece.type==='k').length,1);
  assert.equal(game.move(lesson.solution)?.san,'Ba6');
});

import { readFileSync } from 'node:fs';
const endgameUi=readFileSync(new URL('../src/EndgameLab.tsx',import.meta.url),'utf8');
test('KBNK lesson uses live Syzygy validation and an automatic best defensive reply',()=>{
  assert.match(endgameUi,/tablebase\.lichess\.org\/standard/);
  assert.match(endgameUi,/data\.category!=='loss'/);
  assert.match(endgameUi,/data\.moves\?\.\[0\]/);
  assert.match(endgameUi,/SYZYGY DOĞRULAMALI CANLI OYUNSONU/);
});

test('endgame lab exposes progressive hints without revealing the solution immediately',()=>{
  assert.match(endgameUi,/const LESSON_HINTS/);
  assert.match(endgameUi,/hintLevel/);
  assert.match(endgameUi,/İpucu göster/);
  assert.match(endgameUi,/Daha fazla ipucu/);
  assert.match(endgameUi,/lesson\.principle/);
});
