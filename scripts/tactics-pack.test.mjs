import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { Chess } from 'chess.js';
import { selectBalancedPuzzles, TACTIC_THEME_LABELS } from '../src/lichessPuzzlePipeline.mjs';

const pack = JSON.parse(readFileSync(new URL('../public/data/veyra-tactics-v1.json', import.meta.url), 'utf8'));

function makeDuplicatePositionPack() {
  const themes = Object.keys(TACTIC_THEME_LABELS).slice(0, 10);
  const bands = [
    { rating: 1000, ratingBucket: 'başlangıç' },
    { rating: 1400, ratingBucket: 'orta' },
    { rating: 1800, ratingBucket: 'ileri' },
    { rating: 2200, ratingBucket: 'uzman' },
    { rating: 2600, ratingBucket: 'usta' },
  ];
  const puzzles = Array.from({ length: 1200 }, (_, index) => {
    const themeKey = themes[index % themes.length];
    const band = bands[Math.floor(index / 240)];
    return {
      ...pack.puzzles[0],
      id: 'duplicate-position-' + index,
      themeKey,
      theme: TACTIC_THEME_LABELS[themeKey],
      themes: [themeKey],
      rating: band.rating,
      ratingBucket: band.ratingBucket,
    };
  });
  return { ...pack, puzzles };
}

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

test('balanced selection never includes the same board position under different puzzle IDs', () => {
  const first = {
    ...pack.puzzles[0],
    id: 'same-position-fork',
    themeKey: 'fork',
    rating: 1000,
    ratingBucket: 'başlangıç',
  };
  const second = {
    ...first,
    id: 'same-position-pin',
    themeKey: 'pin',
  };
  const selected = selectBalancedPuzzles([first, second], 10, 10);
  assert.equal(selected.length, 1);
  assert.equal(selected[0].id, first.id);
});

test('strict Tactics 2.0 validator rejects duplicate board positions even when IDs differ', () => {
  const directory = mkdtempSync(join(tmpdir(), 'veyra-tactics-duplicate-'));
  const fixture = join(directory, 'duplicate-pack.json');
  try {
    writeFileSync(fixture, JSON.stringify(makeDuplicatePositionPack()));
    const validator = fileURLToPath(new URL('../scripts/validate-tactics-pack.mjs', import.meta.url));
    const result = spawnSync(process.execPath, [validator, fixture, '--expected=1200'], { encoding: 'utf8' });
    assert.notEqual(result.status, 0, 'validator unexpectedly accepted 1,200 copies of one position');
    assert.match(result.stdout + result.stderr, /yinelenen konum/i);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
