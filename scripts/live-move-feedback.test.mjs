import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateMoveLoss, scoreToCentipawns } from '../src/liveMoveFeedback.mjs';

test('centipawn scores remain unchanged',()=>{assert.equal(scoreToCentipawns('cp',125),125);assert.equal(scoreToCentipawns('cp',-75),-75);});
test('mate scores preserve sign and prioritize shorter mates',()=>{assert.equal(scoreToCentipawns('mate',1),29900);assert.equal(scoreToCentipawns('mate',-2),-29800);});
test('invalid engine scores are rejected',()=>{assert.equal(scoreToCentipawns('cp',NaN),null);assert.equal(scoreToCentipawns('unknown',1),null);});
test('move loss uses mover perspective and never becomes negative',()=>{assert.equal(calculateMoveLoss(40,-20),60);assert.equal(calculateMoveLoss(20,40),0);assert.equal(calculateMoveLoss(NaN,0),null);});
