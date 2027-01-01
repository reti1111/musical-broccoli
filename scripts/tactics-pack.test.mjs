import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';

const pack = JSON.parse(readFileSync(new URL('../public/data/veyra-tactics-v1.json', import.meta.url), 'utf8'));

test('starter Tactics 2.0 pack preserves source and CC0 provenance', () => {
  assert.equal(pack.schemaVersion, 1);
  assert.equal(pack.license, 'CC0-1.0');
  assert.equal(pack.sourceUrl, 'https://database.lichess.org/');
  assert.equal(pack.puzzles.length, 1);
  assert.equal(new Set(pack.puzzles.map(puzzle => puzzle.id)).size, pack.puzzles.length);
});

test('starter mate-in-two puzzle validates after the source opponent setup move', () => {
  const puzzle = pack.puzzles[0];
  const source = new Chess(puzzle.sourceFen);
  const setup = source.move({ from: puzzle.opponentFirstMove.slice(0,2), to: puzzle.opponentFirstMove.slice(2,4) });
  assert.ok(setup);
  assert.equal(source.fen(), puzzle.fen);
  assert.equal(source.turn(), puzzle.playerColor);
  for (const san of puzzle.line) assert.ok(source.move(san), san);
  assert.equal(source.isCheckmate(), true);
  assert.deepEqual(puzzle.line, ['Qxe6+', 'Kf8', 'Qf7#']);
});
