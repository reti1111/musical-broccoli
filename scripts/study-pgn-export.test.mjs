import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { buildStudyPgn, readVeyraPgnVariations } from '../src/studyPgnExport.mjs';

test('study PGN keeps headers, mainline and position notes',()=>{
  const pgn='[Event "Training"]\n[Site "Veyra"]\n\n1. e4 e5 2. Nf3 Nc6 *';
  const exported=buildStudyPgn({mainlinePgn:pgn,notes:{'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1':'King-side development plan'}});
  assert.match(exported,/\[Event "Training"\]/);
  assert.match(exported,/1\. e4/);
  assert.match(exported,/King-side development plan/);
});

test('saved study branches export as standard RAV and retain Veyra metadata',()=>{
  const pgn='[Event "Branch"]\n\n1. e4 e5 *';
  const variation={id:'v1',name:'Queen gambit idea',fen:'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',san:['d4','d5','c4']};
  const exported=buildStudyPgn({mainlinePgn:pgn,variations:[variation]});
  assert.match(exported,/\(1\. d4 d5 2\. c4\)/);
  const branches=readVeyraPgnVariations(exported);
  assert.equal(branches.length,1);
  assert.deepEqual(branches[0].san,['d4','d5','c4']);
  assert.equal(branches[0].name,'Queen gambit idea');
});

test('nested saved branches become nested standard RAV alternatives',()=>{
 const rootFen='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
 const afterD4=new Chess(rootFen);afterD4.move('d4');
 const variations=[
  {id:'root',name:'Queen pawn',fen:rootFen,san:['d4','d5']},
  {id:'child',name:'Indian defence',parentId:'root',branchPly:1,fen:afterD4.fen(),san:['Nf6']},
 ];
 const exported=buildStudyPgn({mainlinePgn:'1. e4 e5 *',variations});
 assert.match(exported,/\(1\. d4 d5 \(1\.\.\. Nf6\)\)/);
});

test('illegal saved branch is rejected instead of silently truncated',()=>{
  assert.throws(()=>buildStudyPgn({mainlinePgn:'1. e4 e5 *',variations:[{fen:'7k/8/8/8/8/8/8/K7 w - - 0 1',san:['Qh9']}] }),/yasal olmayan hamle/);
});

test('source PGN comments survive export together with Veyra position notes',()=>{
 const pgn='[Event "Commented"]\n\n1. e4 {Original PGN comment} e5 *';
 const out=buildStudyPgn({mainlinePgn:pgn});
 assert.match(out,/Original PGN comment/);
 assert.match(out,/\\[Event "Commented"\\]/);
});
