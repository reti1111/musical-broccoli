import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStudyPgn, readVeyraPgnVariations } from '../src/studyPgnExport.mjs';

test('study PGN keeps headers, mainline and position notes',()=>{
  const pgn='[Event "Training"]\n[Site "Veyra"]\n\n1. e4 e5 2. Nf3 Nc6 *';
  const exported=buildStudyPgn({mainlinePgn:pgn,notes:{'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1':'King-side development plan'}});
  assert.match(exported,/\[Event "Training"\]/);
  assert.match(exported,/1\. e4/);
  assert.match(exported,/King-side development plan/);
});

test('saved study branches round-trip in portable PGN comment directives',()=>{
  const pgn='[Event "Branch"]\n\n1. d4 d5 *';
  const variation={id:'v1',name:'Queen gambit idea',fen:'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',san:['d4','d5','c4']};
  const exported=buildStudyPgn({mainlinePgn:pgn,variations:[variation]});
  const branches=readVeyraPgnVariations(exported);
  assert.equal(branches.length,1);
  assert.deepEqual(branches[0].san,['d4','d5','c4']);
  assert.equal(branches[0].name,'Queen gambit idea');
});

test('illegal saved branch is rejected instead of silently truncated',()=>{
  assert.throws(()=>buildStudyPgn({mainlinePgn:'1. e4 e5 *',variations:[{fen:'7k/8/8/8/8/8/8/K7 w - - 0 1',san:['Qh9']}] }),/yasal olmayan hamle/);
});

test('source PGN comments survive export together with Veyra position notes',()=>{
 const pgn='[Event "Commented"]\\n\\n1. e4 {Original PGN comment} e5 *';
 const out=buildStudyPgn({mainlinePgn:pgn});
 assert.match(out,/Original PGN comment/);
 assert.match(out,/\\[Event "Commented"\\]/);
});
