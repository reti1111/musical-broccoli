import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { replayGameWithHistory } from '../src/analysisGameHistory.mjs';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

test('history replay retains every SAN move, header and exact position snapshot', () => {
  const game = new Chess();
  game.move('e4');
  game.move('e5');
  game.move('Nf3');
  game.move('Nc6');
  game.setHeader('Event', 'History regression');
  const result = replayGameWithHistory(game);

  assert.deepEqual(result.game.history(), ['e4', 'e5', 'Nf3', 'Nc6']);
  assert.equal(result.game.pgn(), game.pgn());
  assert.equal(result.positions.length, 5);
  assert.equal(result.positions[0], START);
  assert.equal(result.positions[1], 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1');
  assert.equal(result.positions[4], game.fen());
  assert.equal(result.game.getHeaders().Event, 'History regression');
});

test('custom FEN replay preserves castling, en-passant and move counters through undo', () => {
  const customFen = 'r3k2r/8/8/3pP3/8/8/8/R3K2R w KQkq d6 17 42';
  const game = new Chess(customFen);
  game.setHeader('SetUp', '1');
  game.setHeader('FEN', customFen);
  game.move('exd6');

  const result = replayGameWithHistory(game);
  assert.equal(result.startFen, customFen);
  assert.equal(result.positions[0], customFen);
  assert.equal(result.positions.length, 2);
  assert.equal(result.game.history()[0], 'exd6');
  assert.equal(result.game.fen(), game.fen());

  result.game.undo();
  assert.equal(result.game.fen(), customFen);
  assert.equal(result.game.moves().includes('O-O'), true);
});

test('replay retains comments attached to their exact positions', () => {
  const game = new Chess();
  game.move('e4');
  game.setComment('Central control');
  game.move('e5');
  const result = replayGameWithHistory(game);
  assert.deepEqual(result.game.getComments(), game.getComments());
});

test('a PGN imported from a non-standard starting FEN can be replayed and undone', () => {
  const pgn = '[Event "Custom start"]\n[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1"]\n\n1. e4 Kf7 *';
  const game = new Chess();
  game.loadPgn(pgn);
  const result = replayGameWithHistory(game);
  assert.equal(result.positions.length, 3);
  assert.equal(result.game.history().length, 2);
  assert.equal(result.game.getHeaders().FEN, '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1');
  result.game.undo();
  assert.equal(result.game.fen(), result.positions[1]);
});

test('FEN-loaded games without PGN headers retain their true starting position', () => {
  const customFen = '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1';
  const game = new Chess(customFen);
  game.move('e4');
  const result = replayGameWithHistory(game);
  assert.equal(result.startFen, customFen);
  assert.equal(result.positions[0], customFen);
  assert.equal(result.positions[1], game.fen());
  assert.equal(result.game.fen(), game.fen());
});
