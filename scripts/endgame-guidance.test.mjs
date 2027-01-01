import test from 'node:test';
import assert from 'node:assert/strict';
import { getKbnkGuidance } from '../src/endgameGuidance.mjs';

test('KBNK guidance derives mating corners from the bishop square colour',()=>{
 const guidance=getKbnkGuidance('k7/8/2K1N3/1B6/8/8/8/8 w - - 0 1');
 assert.ok(guidance);
 assert.deepEqual(guidance.targetCorners,['a8','h1']);
 assert.equal(guidance.bishopSquare,'b5');
 assert.equal(guidance.kingSquare,'a8');
 assert.equal(guidance.targetCorner,'a8');
 assert.equal(guidance.stage,'corner-control');
});

test('KBNK guidance detects a wrong-colour corner and an edge position',()=>{
 const wrongCorner=getKbnkGuidance('7k/8/2K1N3/1B6/8/8/8/8 w - - 0 1');
 assert.ok(wrongCorner);
 assert.equal(wrongCorner.stage,'wrong-corner');
 const edge=getKbnkGuidance('8/k7/8/1B6/8/8/8/7K w - - 0 1');
 assert.ok(edge);
 assert.equal(edge.stage,'edge-drive');
});

test('KBNK guidance rejects positions without a bishop or black king',()=>{
 assert.equal(getKbnkGuidance('8/8/8/8/8/8/8/K6k w - - 0 1'),null);
 assert.equal(getKbnkGuidance('8/8/8/8/8/8/8/K6B w - - 0 1'),null);
});
