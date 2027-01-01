#!/usr/bin/env node
import readline from 'node:readline';
import {
  normalizeLichessPuzzleRow,
  parseCsvRow,
  puzzleQualityScore,
  selectBalancedPuzzles,
  summarizePuzzleDistribution,
} from '../src/lichessPuzzlePipeline.mjs';

function option(name, fallback) {
  const value = process.argv.find(arg => arg.startsWith('--' + name + '='));
  if (!value) return fallback;
  const number = Number(value.slice(name.length + 3));
  if (!Number.isFinite(number)) throw new Error('Geçersiz --' + name);
  return number;
}

const limit = Math.max(1, Math.min(5000, option('limit', 1200)));
const minRating = option('min-rating', 700);
const maxRating = option('max-rating', 2800);
const minPopularity = option('min-popularity', 40);
const minPlays = option('min-plays', 20);
const poolPerGroup = Math.max(10, Math.min(500, option('pool-per-group', 80)));
const allowPartial = process.argv.includes('--allow-partial');
const input = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
let headers = null;
let scanned = 0;
let accepted = 0;
let rejected = 0;
const rejectionReasons = {};
const groups = new Map();

for await (const line of input) {
  if (!headers) {
    headers = parseCsvRow(line);
    continue;
  }
  if (!line.trim()) continue;
  scanned += 1;
  let values;
  try { values = parseCsvRow(line); } catch { rejected += 1; rejectionReasons['invalid-csv'] = (rejectionReasons['invalid-csv'] || 0) + 1; continue; }
  const row = Object.fromEntries(headers.map((header, index) => [header, values[index] ?? '']));
  const normalized = normalizeLichessPuzzleRow(row);
  if (!normalized.ok) {
    rejected += 1;
    rejectionReasons[normalized.reason] = (rejectionReasons[normalized.reason] || 0) + 1;
    continue;
  }
  const puzzle = normalized.puzzle;
  if (puzzle.rating < minRating || puzzle.rating > maxRating || puzzle.popularity < minPopularity || puzzle.nbPlays < minPlays) {
    rejected += 1;
    rejectionReasons['quality-filter'] = (rejectionReasons['quality-filter'] || 0) + 1;
    continue;
  }
  accepted += 1;
  const key = puzzle.themeKey + '|' + puzzle.ratingBucket;
  const list = groups.get(key) ?? [];
  list.push(puzzle);
  list.sort((a, b) => puzzleQualityScore(b) - puzzleQualityScore(a) || a.id.localeCompare(b.id));
  if (list.length > poolPerGroup) list.length = poolPerGroup;
  groups.set(key, list);
}

if (!headers) throw new Error('CSV başlık satırı bulunamadı.');
const candidates = [...groups.values()].flat();
const puzzles = selectBalancedPuzzles(candidates, limit, poolPerGroup);
const stats = {
  scanned,
  accepted,
  rejected,
  candidatePool: candidates.length,
  exported: puzzles.length,
  groups: groups.size,
  rejectionReasons,
  distribution: summarizePuzzleDistribution(puzzles),
};

if (puzzles.length !== limit && !allowPartial) {
  throw new Error(
    'Tam paket üretilemedi: istenen ' + limit + ', seçilebilen ' + puzzles.length +
    '. Kaynak CSV, filtreler ve desteklenen tema dağılımını kontrol et. Tanılama amaçlı kısmi çıktı için --allow-partial kullan. ' +
    JSON.stringify(stats),
  );
}

const output = {
  schemaVersion: 1,
  source: 'Lichess open puzzle database',
  sourceUrl: 'https://database.lichess.org/',
  license: 'CC0-1.0',
  generatedAt: new Date().toISOString(),
  selection: { limit, minRating, maxRating, minPopularity, minPlays, poolPerGroup, exactCountRequired: !allowPartial },
  stats,
  puzzles,
};
process.stdout.write(JSON.stringify(output, null, 2) + '\n');
process.stderr.write('Veyra Tactics import: ' + JSON.stringify(stats) + '\n');
