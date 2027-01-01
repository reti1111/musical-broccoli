import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFen } from 'chessops/fen';
import { setupPosition } from 'chessops/variant';
import { chess960Fen } from '../src/chess960Fen.mjs';

function expandRank(rankFen) {
  const files = [];
  for (const token of rankFen) {
    if (/^[1-8]$/.test(token)) {
      for (let i = 0; i < Number(token); i += 1) files.push(null);
    } else files.push(token);
  }
  return files;
}

test('all 960 Chess960 indices create unique, parseable legal starting positions', () => {
  const positions = new Set();
  for (let index = 0; index < 960; index += 1) {
    const fen = chess960Fen(index);
    const position = setupPosition('chess', parseFen(fen).unwrap()).unwrap();
    assert.equal(position.rules, 'chess');
    positions.add(fen);
  }
  assert.equal(positions.size, 960);
});

test('every Chess960 back rank has opposite-colour bishops and king between rooks', () => {
  for (let index = 0; index < 960; index += 1) {
    const rank = expandRank(chess960Fen(index).split(' ')[0].split('/')[7]);
    const bishops = rank.flatMap((piece, file) => piece === 'B' ? [file] : []);
    const rooks = rank.flatMap((piece, file) => piece === 'R' ? [file] : []);
    const king = rank.indexOf('K');
    assert.equal(bishops.length, 2);
    assert.notEqual(bishops[0] % 2, bishops[1] % 2);
    assert.equal(rooks.length, 2);
    assert.ok(rooks[0] < king && king < rooks[1]);
  }
});

test('Chess960 index validation rejects out-of-range and fractional values', () => {
  for (const index of [-1, 960, 1.5, NaN]) {
    assert.throws(() => chess960Fen(index), RangeError);
  }
});
