#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { ratingBucket, TACTIC_THEME_LABELS } from '../src/lichessPuzzlePipeline.mjs';

const file = process.argv[2] || 'public/data/veyra-tactics-v1.json';
const expectedArg = process.argv.find(arg => arg.startsWith('--expected='));
const expectedCount = expectedArg ? Number(expectedArg.slice('--expected='.length)) : 1200;
const minBucketRatio = 0.16;
const maxBucketRatio = 0.24;
const maxThemeRatio = 0.20;
const fail = message => { throw new Error(message); };
const uciMove = (game, uci) => {
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(String(uci || ''))) return null;
  try {
    return game.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      ...(uci[4] ? { promotion: uci[4] } : {}),
    });
  } catch { return null; }
};

const pack = JSON.parse(readFileSync(file, 'utf8'));
if (pack.schemaVersion !== 1 || pack.license !== 'CC0-1.0') fail('Paket şeması veya CC0 lisans metaverisi geçersiz.');
if (!Array.isArray(pack.puzzles) || pack.puzzles.length !== expectedCount) {
  fail('Tam paket sayısı yanlış: beklenen ' + expectedCount + ', bulunan ' + (pack.puzzles?.length ?? 0) + '.');
}

const ids = new Set();
const positionKeys = new Set();
const byTheme = {};
const byRatingBucket = {};
let totalPlayerMoves = 0;
let totalOpponentReplies = 0;

for (const [index, puzzle] of pack.puzzles.entries()) {
  const label = 'Bulmaca #' + (index + 1) + ' (' + (puzzle.id || 'ID yok') + ')';
  if (!puzzle.id || ids.has(puzzle.id)) fail(label + ': boş veya yinelenen ID.');
  ids.add(puzzle.id);
  if (!puzzle.sourceUrl?.startsWith('https://') || !puzzle.sourceFen || !puzzle.fen) fail(label + ': kaynak/FEN metaverisi eksik.');
  const positionKey = String(puzzle.fen).trim().split(/\s+/).slice(0, 4).join(' ');
  if (positionKeys.has(positionKey)) fail(label + ': yinelenen konum; farklı PuzzleId aynı satranç pozisyonunu tekrar ediyor.');
  positionKeys.add(positionKey);
  if (!Object.hasOwn(TACTIC_THEME_LABELS, puzzle.themeKey)) fail(label + ': desteklenmeyen tema.');
  if (puzzle.ratingBucket !== ratingBucket(puzzle.rating)) fail(label + ': rating bandı metadata ile uyuşmuyor.');
  if (!Array.isArray(puzzle.solutionUci) || !Array.isArray(puzzle.line) || puzzle.solutionUci.length !== puzzle.line.length) fail(label + ': UCI/SAN çözüm ağacı uzunluğu uyuşmuyor.');
  if (puzzle.solutionUci.length < 3) fail(label + ': çok hamleli çözüm çizgisi çok kısa.');

  let game;
  try { game = new Chess(puzzle.sourceFen); } catch { fail(label + ': kaynak FEN geçersiz.'); }
  if (!uciMove(game, puzzle.opponentFirstMove)) fail(label + ': rakibin başlangıç hamlesi yasal değil.');
  if (game.fen() !== puzzle.fen || game.turn() !== puzzle.playerColor) fail(label + ': başlangıç hamlesi sonrası FEN/renk uyuşmuyor.');

  let playerMoves = 0;
  let opponentReplies = 0;
  for (let ply = 0; ply < puzzle.solutionUci.length; ply += 1) {
    if (game.isGameOver()) fail(label + ': oyun bittikten sonra çözüm çizgisi devam ediyor.');
    const mover = game.turn();
    const move = uciMove(game, puzzle.solutionUci[ply]);
    if (!move) fail(label + ': yasal olmayan UCI hamlesi ' + puzzle.solutionUci[ply] + '.');
    if (move.san !== puzzle.line[ply]) fail(label + ': SAN/UCI hamleleri uyuşmuyor.');
    if (mover === puzzle.playerColor) playerMoves += 1;
    else opponentReplies += 1;
  }
  if (playerMoves < 2 || opponentReplies < 1) fail(label + ': oyuncu hamleleri ve rakip cevapları eksik.');
  totalPlayerMoves += playerMoves;
  totalOpponentReplies += opponentReplies;
  byTheme[puzzle.themeKey] = (byTheme[puzzle.themeKey] ?? 0) + 1;
  byRatingBucket[puzzle.ratingBucket] = (byRatingBucket[puzzle.ratingBucket] ?? 0) + 1;
}

const bucketCounts = ['başlangıç', 'orta', 'ileri', 'uzman', 'usta'].map(bucket => byRatingBucket[bucket] ?? 0);
const minBucketCount = Math.floor(expectedCount * minBucketRatio);
const maxBucketCount = Math.ceil(expectedCount * maxBucketRatio);
if (bucketCounts.some(count => count < minBucketCount || count > maxBucketCount)) {
  fail('Rating dengesi sınır dışında. Her bandın ' + minBucketCount + '–' + maxBucketCount + ' bulmaca aralığında olması gerekiyor: ' + JSON.stringify(byRatingBucket));
}
const themeCounts = Object.values(byTheme);
if (themeCounts.length < 10) fail('Taktik çeşitliliği yetersiz: en az 10 farklı tema gerekli.');
if (Math.max(...themeCounts) / expectedCount > maxThemeRatio) fail('Tek bir tema paketin %20’sinden fazlasını oluşturuyor.');

const report = {
  ok: true,
  expectedCount,
  uniqueIds: ids.size,
  themes: Object.keys(byTheme).length,
  byTheme,
  byRatingBucket,
  averagePlayerMoves: Number((totalPlayerMoves / expectedCount).toFixed(2)),
  averageOpponentReplies: Number((totalOpponentReplies / expectedCount).toFixed(2)),
  license: pack.license,
  source: pack.sourceUrl,
};
process.stdout.write(JSON.stringify(report, null, 2) + '\n');
