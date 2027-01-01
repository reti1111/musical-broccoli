import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import {
  LICHESS_PUZZLE_LICENSE,
  normalizeLichessPuzzleRow,
  parseCsvRow,
  puzzleQualityScore,
  selectBalancedPuzzles,
  summarizePuzzleDistribution,
} from '../src/lichessPuzzlePipeline.mjs';

const HEADER = 'PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl,OpeningTags,DailyDate';

test('CSV parser preserves quoted commas and escaped quotes', () => {
  assert.deepEqual(parseCsvRow('id,"fen,with,commas","a""b",4'), ['id', 'fen,with,commas', 'a"b', '4']);
  assert.equal(parseCsvRow(HEADER).length, 11);
  assert.throws(() => parseCsvRow('id,"unfinished'), /tırnak/);
});

test('Lichess source is CC0 and imported puzzle starts after the opponent first move', () => {
  assert.equal(LICHESS_PUZZLE_LICENSE, 'CC0-1.0');
  const row = {
    PuzzleId: 'fixture-fork',
    FEN: 'r3k3/p7/8/1N6/8/8/8/6K1 b - - 0 1',
    Moves: 'a7a6 b5c7 e8e7 c7a8',
    Rating: '1250',
    RatingDeviation: '55',
    Popularity: '92',
    NbPlays: '1200',
    Themes: 'fork middlegame short',
    GameUrl: 'https://lichess.org/example',
    OpeningTags: '',
    DailyDate: '1607774862751',
  };
  const result = normalizeLichessPuzzleRow(row);
  assert.equal(result.ok, true, result.reason);
  assert.equal(result.puzzle.playerColor, 'w');
  assert.equal(result.puzzle.fen, 'r3k3/8/p7/1N6/8/8/8/6K1 w - - 0 2');
  assert.deepEqual(result.puzzle.line, ['Nc7+', 'Ke7', 'Nxa8']);
  assert.equal(result.puzzle.dailyDate, 1607774862751);
  const game = new Chess(result.puzzle.fen);
  for (const san of result.puzzle.line) assert.ok(game.move(san), san);
});

test('importer rejects illegal lines, unsupported themes and single-move content', () => {
  const base = {
    PuzzleId: 'invalid',
    FEN: '8/8/8/8/8/8/4k3/4K3 w - - 0 1',
    Moves: 'e2e3 e1e2 e3e4 e2e3',
    Rating: '1000',
    RatingDeviation: '50',
    Popularity: '90',
    NbPlays: '100',
    Themes: 'fork',
  };
  assert.equal(normalizeLichessPuzzleRow(base).ok, false);
  assert.equal(normalizeLichessPuzzleRow({ ...base, Themes: 'middlegame short' }).reason, 'unsupported-theme');
  assert.equal(normalizeLichessPuzzleRow({ ...base, Moves: 'e2e3 e1e2' }).reason, 'incomplete-or-short-line');
});

test('quality score rewards trusted popularity and repeated play while penalizing uncertainty', () => {
  assert.ok(puzzleQualityScore({ popularity: 90, nbPlays: 1000, ratingDeviation: 40 }) >
    puzzleQualityScore({ popularity: 20, nbPlays: 10, ratingDeviation: 180 }));
});

test('selection balances rating bands first, then rotates tactical themes without duplicates', () => {
  const make = (id, themeKey, ratingBucket) => ({
    id, themeKey, ratingBucket, popularity: 80, nbPlays: 500, ratingDeviation: 50,
  });
  const pool = [
    make('fork-beginner-1', 'fork', 'başlangıç'), make('fork-beginner-2', 'fork', 'başlangıç'),
    make('pin-intermediate-1', 'pin', 'orta'), make('pin-intermediate-2', 'pin', 'orta'),
    make('mate-advanced-1', 'mateIn2', 'ileri'), make('mate-advanced-2', 'mateIn2', 'ileri'),
    make('skewer-expert-1', 'skewer', 'uzman'), make('skewer-expert-2', 'skewer', 'uzman'),
    make('sacrifice-master-1', 'sacrifice', 'usta'), make('sacrifice-master-2', 'sacrifice', 'usta'),
  ];
  const selected = selectBalancedPuzzles(pool, 5, 10);
  assert.equal(selected.length, 5);
  assert.equal(new Set(selected.map(p => p.id)).size, 5);
  assert.deepEqual(selected.map(p => p.ratingBucket), ['başlangıç', 'orta', 'ileri', 'uzman', 'usta']);
  assert.equal(selectBalancedPuzzles(pool, 20, 10).length, 10);
  const distribution = summarizePuzzleDistribution(selected);
  assert.deepEqual(Object.keys(distribution.byRatingBucket), ['başlangıç', 'orta', 'ileri', 'uzman', 'usta']);
  assert.equal(Object.keys(distribution.byTheme).length, 5);
});
