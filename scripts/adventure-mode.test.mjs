import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';

const trials = [
  { id: 'tower-gate', fen: '7k/8/5KQ1/8/8/8/8/8 w - - 0 1', move: 'g6g7', verify: game => game.isCheckmate() },
  { id: 'queen-trap', fen: '4k3/8/8/8/8/8/4q3/4K3 w - - 0 1', move: 'e1e2', verify: game => game.get('e2')?.type === 'k' && !game.isCheck() },
  { id: 'last-passage', fen: '7k/P7/2K5/8/8/8/8/8 w - - 0 1', move: 'a7a8q', verify: game => game.get('a8')?.type === 'q' },
];

test('adventure campaign contains three uniquely identified, valid starting positions', () => {
  assert.equal(trials.length, 3);
  assert.equal(new Set(trials.map(trial => trial.id)).size, trials.length);
  for (const trial of trials) assert.doesNotThrow(() => new Chess(trial.fen), trial.id + ' must load');
});

for (const trial of trials) {
  test('adventure trial ' + trial.id + ' has a legal solution and completes its objective', () => {
    const game = new Chess(trial.fen);
    const move = { from: trial.move.slice(0, 2), to: trial.move.slice(2, 4), ...(trial.move[4] ? { promotion: trial.move[4] } : {}) };
    assert.doesNotThrow(() => game.move(move), trial.id + ' solution must be legal');
    assert.equal(trial.verify(game), true, trial.id + ' solution must satisfy the mission objective');
  });
}
