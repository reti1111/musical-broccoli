import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

test('standard opening position exposes exactly twenty legal moves', () => {
  const game = new Chess(START);
  assert.equal(game.moves().length, 20);
  assert.equal(game.isCheck(), false);
  assert.equal(game.isCheckmate(), false);
});

test('illegal moves and moves that expose the king are rejected', () => {
  const game = new Chess('k3r3/8/8/8/8/8/4R3/4K3 w - - 0 1');
  assert.throws(() => game.move({ from: 'e2', to: 'f2' }));
  assert.throws(() => game.move({ from: 'e1', to: 'e2' }));
  assert.throws(() => new Chess(START).move({ from: 'e2', to: 'e5' }));
});

test('Fool’s Mate is recognised as checkmate, not merely check', () => {
  const game = new Chess();
  for (const move of ['f3', 'e5', 'g4', 'Qh4#']) game.move(move);
  assert.equal(game.isCheck(), true);
  assert.equal(game.isCheckmate(), true);
  assert.equal(game.isStalemate(), false);
});

test('a genuine stalemate is distinguished from checkmate', () => {
  const game = new Chess('7k/5K2/6Q1/8/8/8/8/8 b - - 0 1');
  assert.equal(game.isCheck(), false);
  assert.equal(game.isStalemate(), true);
  assert.equal(game.isCheckmate(), false);
  assert.equal(game.moves().length, 0);
});

test('both white castling directions are legal when the path is clear and safe', () => {
  const shortCastle = new Chess('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  assert.equal(shortCastle.move({ from: 'e1', to: 'g1' }).san, 'O-O');
  assert.equal(shortCastle.fen().split(' ')[2].includes('K'), false);

  const longCastle = new Chess('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  assert.equal(longCastle.move({ from: 'e1', to: 'c1' }).san, 'O-O-O');
  assert.equal(longCastle.fen().split(' ')[2].includes('Q'), false);
});

test('castling through an attacked transit square is illegal', () => {
  const game = new Chess('k4r2/8/8/8/8/8/8/4K2R w K - 0 1');
  assert.equal(game.moves().some(move => move === 'O-O'), false);
  assert.throws(() => game.move({ from: 'e1', to: 'g1' }));
});

test('capturing a rook on its home square revokes that side’s castling right', () => {
  const game = new Chess('4k2r/8/8/8/8/8/8/4K2R b K - 0 1');
  game.move({ from: 'h8', to: 'h1' });
  assert.equal(game.fen().split(' ')[2].includes('K'), false);
});

test('en passant is legal when safe and rejected when it exposes the king', () => {
  const legal = new Chess('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2');
  assert.equal(legal.move({ from: 'e5', to: 'd6' }).san, 'exd6');

  const discoveredCheck = new Chess('k7/8/8/4KPpr/8/8/8/8 w - g6 0 1');
  assert.equal(discoveredCheck.moves().some(move => move === 'fxg6'), false);
  assert.throws(() => discoveredCheck.move({ from: 'f5', to: 'g6' }));
});

test('promotion supports queen, rook, bishop and knight choices', () => {
  for (const promotion of ['q', 'r', 'b', 'n']) {
    const game = new Chess('4k3/P7/8/8/8/8/8/4K3 w - - 0 1');
    const move = game.move({ from: 'a7', to: 'a8', promotion });
    assert.equal(move.promotion, promotion);
    assert.equal(game.get('a8').type, promotion);
  }
});

test('insufficient-material detection covers king versus king, bishop and knight', () => {
  assert.equal(new Chess('4k3/8/8/8/8/8/8/4K3 w - - 0 1').isInsufficientMaterial(), true);
  assert.equal(new Chess('4k3/8/8/8/8/8/8/2B1K3 w - - 0 1').isInsufficientMaterial(), true);
  assert.equal(new Chess('4k3/8/8/8/8/8/8/2N1K3 w - - 0 1').isInsufficientMaterial(), true);
  assert.equal(new Chess('4k3/8/8/8/8/8/8/1NN1K3 w - - 0 1').isInsufficientMaterial(), false);
});

test('threefold repetition is detected after the same position occurs three times', () => {
  const game = new Chess();
  for (const move of ['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8']) game.move(move);
  assert.equal(game.isThreefoldRepetition(), true);
});
