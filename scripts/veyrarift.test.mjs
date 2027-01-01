import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { RIFT_TRIALS } from '../src/veyrarift-data.mjs';

test('every Veyra Rift position loads and its intended move is legal', () => {
  for (const trial of RIFT_TRIALS) {
    const game = new Chess(trial.fen);
    const uci = trial.solution;
    const move = game.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      ...(uci.length > 4 ? { promotion: uci[4] } : {}),
    });
    assert.ok(move, trial.id + ' solution should be legal');
    assert.equal(move.from + move.to + (move.promotion ?? ''), uci, trial.id + ' UCI should match');
  }
});

test('the checkmate rift ends in checkmate', () => {
  const trial = RIFT_TRIALS.find(item => item.id === 'queen-echo');
  assert.ok(trial);
  const game = new Chess(trial.fen);
  game.move({ from: trial.solution.slice(0, 2), to: trial.solution.slice(2, 4) });
  assert.equal(game.isCheckmate(), true);
});

test('the promotion rift creates a queen on a8', () => {
  const trial = RIFT_TRIALS.find(item => item.id === 'last-promotion');
  assert.ok(trial);
  const game = new Chess(trial.fen);
  game.move({ from: 'a7', to: 'a8', promotion: 'q' });
  assert.equal(game.get('a8')?.type, 'q');
  assert.equal(game.get('a8')?.color, 'w');
});
