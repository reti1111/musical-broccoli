import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseHumanLikeMove } from '../src/humanOpponent.mjs';

const FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const CANDIDATES = [
  { uci: 'e2e4', scoreCp: 35 },
  { uci: 'd2d4', scoreCp: 30 },
  { uci: 'g1f3', scoreCp: 10 },
];

test('human-style selector always returns a legal candidate', () => {
  const move = chooseHumanLikeMove(FEN, CANDIDATES, 8, () => 0.5);
  assert.ok(CANDIDATES.some(candidate => candidate.uci === move));
});

test('stronger profiles restrict the candidate pool more tightly', () => {
  const weak = chooseHumanLikeMove(FEN, CANDIDATES, 0, () => 0.999999);
  const strong = chooseHumanLikeMove(FEN, CANDIDATES, 20, () => 0.999999);
  assert.ok(CANDIDATES.some(candidate => candidate.uci === weak));
  assert.equal(strong, 'e2e4');
});

test('preferred style candidate receives a modest weight without overriding legality', () => {
  const move = chooseHumanLikeMove(FEN, CANDIDATES, 10, () => 0, 'g1f3');
  assert.equal(move, 'e2e4');
  assert.equal(chooseHumanLikeMove(FEN, [{ uci: 'e2e5', scoreCp: 50 }], 10), null);
  assert.equal(chooseHumanLikeMove(FEN, [], 10), null);
});

test('selector is stable when an injected random source is supplied', () => {
  const first = chooseHumanLikeMove(FEN, CANDIDATES, 5, () => 0.4);
  const second = chooseHumanLikeMove(FEN, CANDIDATES, 5, () => 0.4);
  assert.equal(first, second);
});
