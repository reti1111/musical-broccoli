import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRiftShareUrl, readSharedRift, validateCustomRift } from '../src/veyrarift-sharing.mjs';

const sample = {
  title: 'Kendi Yarığım',
  story: 'Beyazın bir hamlesi var.',
  objective: 'Tek hamlede mat et.',
  fen: '7k/8/5KQ1/8/8/8/8/8 w - - 0 1',
  solution: 'g6g7',
};

test('custom rift validates a legal solution', () => {
  const rift = validateCustomRift(sample);
  assert.equal(rift.id, 'shared-rift');
  assert.equal(rift.solution, 'g6g7');
});

test('custom rift rejects invalid FEN and illegal solutions', () => {
  assert.throws(() => validateCustomRift({ ...sample, fen: 'not a fen' }), /FEN geçersiz/);
  assert.throws(() => validateCustomRift({ ...sample, solution: 'a1a8' }), /yasal değil/);
});

test('share links round-trip without losing puzzle data', () => {
  const url = buildRiftShareUrl(sample, 'https://veyra.example/game');
  const imported = readSharedRift(new URL(url).search);
  assert.equal(imported?.title, sample.title);
  assert.equal(imported?.fen, sample.fen);
  assert.equal(imported?.solution, sample.solution);
});

test('malformed or oversized shared links are rejected safely', () => {
  assert.equal(readSharedRift('?rift=%7Bbad'), null);
  assert.equal(readSharedRift('?rift=' + 'x'.repeat(3000)), null);
});
