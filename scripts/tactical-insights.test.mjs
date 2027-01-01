import test from 'node:test';
import assert from 'node:assert/strict';
import { detectTacticalMotif } from '../src/tacticalInsights.mjs';

test('detects a knight fork against king and rook',()=>{
  const result=detectTacticalMotif('5k2/8/8/2r1N3/8/8/8/4K3 w - - 0 1','e5d7');
  assert.equal(result.motif,'Çatal');
  assert.match(result.description,/değerli hedefe/);
});
test('does not call an ordinary pawn capture brilliant or a material win',()=>{
  const result=detectTacticalMotif('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1','e4d5');
  assert.equal(result.motif,'Taş alışı');
  assert.match(result.description,/karşı alışlarla doğrulanmalı/);
});
test('detects a forced mate and rejects invalid engine moves conservatively',()=>{
  assert.equal(detectTacticalMotif('7k/8/5KQ1/8/8/8/8/8 w - - 0 1','g6g7').motif,'Mat');
  assert.equal(detectTacticalMotif('7k/6Q1/5K2/8/8/8/8/8 w - - 0 1','e2e4').motif,'Belirlenemedi');
  assert.equal(detectTacticalMotif('invalid','e2e4').motif,'Belirlenemedi');
});

test('recognizes a rook pin against the king on an unobstructed file',()=>{
  const result=detectTacticalMotif('4k3/4n3/8/8/8/8/R7/7K w - - 0 1','a2e2');
  assert.equal(result.motif,'Açmaz');
});
test('recognizes a rook skewer against a queen with a rook behind it',()=>{
  const result=detectTacticalMotif('4r1k1/4q3/8/8/8/8/R7/7K w - - 0 1','a2e2');
  assert.equal(result.motif,'Şiş');
});
test('does not label a blocked ray as a pin or skewer',()=>{
  const result=detectTacticalMotif('4k3/4n3/8/4p3/8/8/R7/7K w - - 0 1','a2e2');
  assert.notEqual(result.motif,'Açmaz');
  assert.notEqual(result.motif,'Şiş');
});

test('returns board target squares for forks, pins and skewers',()=>{
  const fork=detectTacticalMotif('5k2/8/8/2r1N3/8/8/8/4K3 w - - 0 1','e5d7');
  assert.ok(fork.targets.includes('f8'));
  assert.ok(fork.targets.includes('c5'));
  const pin=detectTacticalMotif('4k3/4n3/8/8/8/8/R7/7K w - - 0 1','a2e2');
  assert.deepEqual(pin.targets,['e7','e8']);
  const skewer=detectTacticalMotif('4r1k1/4q3/8/8/8/8/R7/7K w - - 0 1','a2e2');
  assert.deepEqual(skewer.targets,['e7','e8']);
});
test('ordinary capture is not marked as a forcing tactical motif',()=>{
  const result=detectTacticalMotif('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1','e4d5');
  assert.equal(result.forcing,false);
  assert.deepEqual(result.targets,['d5']);
});
