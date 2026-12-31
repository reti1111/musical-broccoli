import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultPosition, setupPosition } from 'chessops/variant';
import { parseFen } from 'chessops/fen';
import { makeSanAndPlay } from 'chessops/san';

const square = name => (name.charCodeAt(0) - 97) + (Number(name[1]) - 1) * 8;
const play = (position, from, to, promotion) => {
  const move = { from: square(from), to: square(to), ...(promotion ? { promotion } : {}) };
  assert.equal(position.isLegal(move), true, position.rules + ' legal move ' + from + to);
  return makeSanAndPlay(position, move);
};

test('all eight supported variant rules initialize through chessops', () => {
  const variants = ['chess', 'crazyhouse', 'kingofthehill', '3check', 'atomic', 'antichess', 'horde', 'racingkings'];
  for (const rules of variants) {
    const position = defaultPosition(rules);
    assert.equal(position.rules, rules);
    assert.equal(position.outcome(), undefined, rules + ' starts without a result');
  }
});

test('Crazyhouse converts a captured pawn into a pocket piece and permits a legal drop', () => {
  const position = defaultPosition('crazyhouse');
  play(position, 'e2', 'e4');
  play(position, 'd7', 'd5');
  play(position, 'e4', 'd5');
  assert.equal(position.pockets.white.pawn, 1);
  play(position, 'e7', 'e6');
  assert.equal(position.dropDests().has(square('e4')), true);
  assert.equal(position.isLegal({ role: 'pawn', to: square('e4') }), true);
  makeSanAndPlay(position, { role: 'pawn', to: square('e4') });
  assert.equal(position.board.get(square('e4'))?.role, 'pawn');
  assert.equal(position.pockets.white.pawn, 0);
});

test('Atomic capture removes the capturing piece and captured piece in the blast', () => {
  const position = setupPosition('atomic', parseFen('7k/8/8/8/8/8/n7/R6K w - - 0 1').unwrap()).unwrap();
  play(position, 'a1', 'a2');
  assert.equal(position.board.get(square('a1')), undefined);
  assert.equal(position.board.get(square('a2')), undefined);
  assert.equal(position.board.get(square('h8'))?.role, 'king');
  assert.equal(position.board.get(square('h1'))?.role, 'king');
});

test('Antichess enforces a mandatory capture when one is available', () => {
  const position = setupPosition('antichess', parseFen('7k/8/8/8/8/8/1p6/2B4K w - - 0 1').unwrap()).unwrap();
  const destinations = position.dests(square('c1'));
  assert.equal(destinations.has(square('b2')), true);
  assert.equal(destinations.has(square('d2')), false);
});

test('King of the Hill ends immediately when the king reaches a central square', () => {
  const position = setupPosition('kingofthehill', parseFen('8/8/8/8/8/4K3/8/7k w - - 0 1').unwrap()).unwrap();
  play(position, 'e3', 'e4');
  assert.deepEqual(position.outcome(), { winner: 'white' });
});

test('Three-check awards the game when the final remaining check is delivered', () => {
  const position = setupPosition('3check', parseFen('7k/8/8/8/8/8/8/R6K w - - 3+1 0 1').unwrap()).unwrap();
  play(position, 'a1', 'a8');
  assert.equal(position.remainingChecks.black, 0);
  assert.deepEqual(position.outcome(), { winner: 'white' });
});

test('Horde starts with a kingless white pawn army and a normal black king', () => {
  const position = defaultPosition('horde');
  assert.equal(position.board.pieces('white', 'king').isEmpty(), true);
  assert.equal(position.board.pieces('black', 'king').isEmpty(), false);
  assert.ok(position.board.pieces('white', 'pawn').size() > 0);
});

test('Racing Kings start without pawns and generated legal moves never give check', () => {
  const position = defaultPosition('racingkings');
  assert.equal(position.board.pawn.isEmpty(), true);
  assert.equal(position.isCheck(), false);
  for (let from = 0; from < 64; from += 1) {
    for (const to of position.dests(from)) {
      const next = position.clone();
      makeSanAndPlay(next, { from, to });
      assert.equal(next.isCheck(), false, 'Racing Kings legal move must not give check');
    }
  }
});
