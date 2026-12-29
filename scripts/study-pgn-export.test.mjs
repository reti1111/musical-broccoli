import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { buildStudyPgn, readVeyraPgnVariations, parseStandardPgnVariations } from '../src/studyPgnExport.mjs';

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


test('imports a standard RAV alternative from an external PGN',()=>{
 const imported=parseStandardPgnVariations('[Event "RAV"]\n\n1. e4 e5 (1... c5 2. Nf3 d6) 2. Nf3 Nc6 *');
 const main=new Chess();main.loadPgn(imported.mainlinePgn);
 assert.deepEqual(main.history(),['e4','e5','Nf3','Nc6']);
 assert.equal(imported.variations.length,1);
 const branch=imported.variations[0];
 assert.deepEqual(branch.san,['c5','Nf3','d6']);
 const expected=new Chess();expected.move('e4');
 assert.equal(branch.fen,expected.fen());
});

test('imports nested RAV branches with their parent branch and correct branch ply',()=>{
 const imported=parseStandardPgnVariations('1. d4 d5 (1... Nf6 (1... e6) 2. c4 e6) 2. c4 *');
 assert.equal(imported.variations.length,2);
 const root=imported.variations[0],nested=imported.variations[1];
 assert.deepEqual(root.san,['Nf6','c4','e6']);
 assert.equal(nested.parentId,root.id);
 assert.equal(nested.branchPly,0);
 const expected=new Chess();expected.move('d4');
 assert.equal(nested.fen,expected.fen());
});

test('imports multiple sibling alternatives and ignores comments, NAGs and annotation glyphs',()=>{
 const imported=parseStandardPgnVariations('1. e4 {main} e5 $1 (1... c5!?) (1... e6 {French}) 2. Nf3 *');
 assert.equal(imported.variations.length,2);
 assert.deepEqual(imported.variations.map(v=>v.san[0]),['c5','e6']);
 assert.ok(imported.mainlinePgn.includes('{main}'));
});

test('rejects malformed or illegal RAV instead of silently discarding it',()=>{
 assert.throws(()=>parseStandardPgnVariations('1. e4 e5 (1... Qh9) *'),/yasal olmayan hamle/);
 assert.throws(()=>parseStandardPgnVariations('1. e4 e5 (1... c5 *'),/kapatılmamış/);
});


test('header text containing parentheses is not mistaken for a RAV branch',()=>{
 const imported=parseStandardPgnVariations('[Event "Club (Training)"]\n\n1. e4 e5 (1... c5) *');
 const main=new Chess();main.loadPgn(imported.mainlinePgn);
 assert.equal(main.getHeaders().Event,'Club (Training)');
 assert.equal(imported.variations.length,1);
});
