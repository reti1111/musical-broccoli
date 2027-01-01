import { Chess } from 'chess.js';

export const LICHESS_PUZZLE_LICENSE = 'CC0-1.0';
export const LICHESS_PUZZLE_SOURCE = 'https://database.lichess.org/';
export const TACTIC_THEME_LABELS = Object.freeze({
  fork: 'Çatal',
  pin: 'Açmaz',
  skewer: 'Şiş',
  discoveredAttack: 'Keşif saldırısı',
  doubleCheck: 'Çifte şah',
  deflection: 'Saptırma',
  decoy: 'Yem',
  clearance: 'Hat açma',
  zwischenzug: 'Ara hamle',
  sacrifice: 'Fedakârlık',
  attraction: 'Çekme',
  interference: 'Araya girme',
  mateIn2: '2 hamlede mat',
  mateIn3: '3 hamlede mat',
  backRankMate: 'Arka sıra matı',
  smotheredMate: 'Boğmaca matı',
  promotion: 'Terfi taktiği',
  endgame: 'Oyunsonu taktiği',
  defensiveMove: 'Savunma hamlesi',
  quietMove: 'Sessiz hamle',
  trappedPiece: 'Sıkışmış taş',
  hangingPiece: 'Savunmasız taş',
  exposedKing: 'Açık şah',
});

const THEME_PRIORITY = Object.keys(TACTIC_THEME_LABELS);
const RATING_BUCKET_ORDER = ['başlangıç', 'orta', 'ileri', 'uzman', 'usta'];
const UCI_PATTERN = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

export function parseCsvRow(line) {
  const fields = [];
  let value = '';
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (quoted) {
      if (char === '"' && line[index + 1] === '"') {
        value += '"';
        index += 1;
      } else if (char === '"') quoted = false;
      else value += char;
    } else if (char === ',' && !quoted) {
      fields.push(value);
      value = '';
    } else if (char === '"' && value.length === 0) quoted = true;
    else value += char;
  }
  if (quoted) throw new Error('CSV satırı kapanmamış bir tırnak içeriyor.');
  fields.push(value.replace(/\r$/, ''));
  return fields;
}

function applyUci(game, uci) {
  if (!UCI_PATTERN.test(String(uci ?? ''))) return null;
  try {
    return game.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      ...(uci[4] ? { promotion: uci[4] } : {}),
    });
  } catch {
    return null;
  }
}

export function ratingBucket(rating) {
  if (rating < 1200) return 'başlangıç';
  if (rating < 1600) return 'orta';
  if (rating < 2000) return 'ileri';
  if (rating < 2400) return 'uzman';
  return 'usta';
}

export function normalizeLichessPuzzleRow(row) {
  if (!row || typeof row !== 'object') return { ok: false, reason: 'invalid-row' };
  const id = String(row.PuzzleId ?? '').trim();
  const sourceFen = String(row.FEN ?? '').trim();
  const uciMoves = String(row.Moves ?? '').trim().split(/\s+/).filter(Boolean);
  const rating = Number(row.Rating);
  const ratingDeviation = Number(row.RatingDeviation);
  const popularity = Number(row.Popularity);
  const nbPlays = Number(row.NbPlays);
  const dailyDateValue = String(row.DailyDate ?? '').trim();
  const dailyDate = dailyDateValue && Number.isFinite(Number(dailyDateValue)) && Number(dailyDateValue) > 0
    ? Number(dailyDateValue) : null;
  const themes = String(row.Themes ?? '').trim().split(/\s+/).filter(Boolean);
  if (!id || !sourceFen || uciMoves.length < 4) return { ok: false, reason: 'incomplete-or-short-line' };
  if (![rating, ratingDeviation, popularity, nbPlays].every(Number.isFinite)) return { ok: false, reason: 'invalid-metadata' };
  const primaryTheme = THEME_PRIORITY.find(theme => themes.includes(theme));
  if (!primaryTheme) return { ok: false, reason: 'unsupported-theme' };

  let game;
  try { game = new Chess(sourceFen); } catch { return { ok: false, reason: 'invalid-fen' }; }
  const opponentFirstMove = applyUci(game, uciMoves[0]);
  if (!opponentFirstMove) return { ok: false, reason: 'illegal-opponent-first-move' };
  const playerColor = game.turn();
  const puzzleFen = game.fen();
  const line = [];
  const solutionUci = [];
  let playerMoveCount = 0;
  let opponentReplyCount = 0;
  for (const [index, uci] of uciMoves.slice(1).entries()) {
    const mover = game.turn();
    const move = applyUci(game, uci);
    if (!move) return { ok: false, reason: 'illegal-solution-move' };
    line.push(move.san);
    solutionUci.push(uci);
    if (mover === playerColor) playerMoveCount += 1;
    else opponentReplyCount += 1;
    if (game.isGameOver() && index !== uciMoves.length - 2) return { ok: false, reason: 'line-continues-after-game-over' };
  }
  if (playerMoveCount < 2 || opponentReplyCount < 1) return { ok: false, reason: 'not-multi-move' };

  const gameUrl = String(row.GameUrl ?? '').trim();
  const openingTags = String(row.OpeningTags ?? '').trim().split(/\s+/).filter(Boolean);
  return {
    ok: true,
    puzzle: {
      id,
      source: 'lichess-open-puzzle-database',
      sourceUrl: gameUrl || 'https://lichess.org/training/' + encodeURIComponent(id),
      sourceFen,
      fen: puzzleFen,
      playerColor,
      opponentFirstMove: uciMoves[0],
      solutionUci,
      line,
      theme: TACTIC_THEME_LABELS[primaryTheme],
      themeKey: primaryTheme,
      themes,
      rating,
      ratingBucket: ratingBucket(rating),
      ratingDeviation,
      popularity,
      nbPlays,
      openingTags,
      dailyDate,
    },
  };
}

export function puzzleQualityScore(puzzle) {
  const popularity = Math.max(-100, Math.min(100, Number(puzzle.popularity) || 0));
  const plays = Math.max(0, Number(puzzle.nbPlays) || 0);
  const deviation = Math.max(0, Number(puzzle.ratingDeviation) || 0);
  return popularity * 0.65 + Math.min(40, Math.log10(plays + 1) * 12) - Math.min(100, deviation) * 0.08;
}

export function summarizePuzzleDistribution(puzzles) {
  const byTheme = {};
  const byRatingBucket = {};
  const byThemeAndRating = {};
  for (const puzzle of puzzles) {
    byTheme[puzzle.themeKey] = (byTheme[puzzle.themeKey] ?? 0) + 1;
    byRatingBucket[puzzle.ratingBucket] = (byRatingBucket[puzzle.ratingBucket] ?? 0) + 1;
    const key = puzzle.themeKey + '|' + puzzle.ratingBucket;
    byThemeAndRating[key] = (byThemeAndRating[key] ?? 0) + 1;
  }
  return { byTheme, byRatingBucket, byThemeAndRating };
}

export function selectBalancedPuzzles(candidates, limit = 1200, poolPerGroup = 80) {
  const buckets = new Map();
  for (const puzzle of candidates) {
    const rating = puzzle.ratingBucket;
    const themes = buckets.get(rating) ?? new Map();
    const list = themes.get(puzzle.themeKey) ?? [];
    list.push(puzzle);
    list.sort((a, b) => puzzleQualityScore(b) - puzzleQualityScore(a) || a.id.localeCompare(b.id));
    if (list.length > poolPerGroup) list.length = poolPerGroup;
    themes.set(puzzle.themeKey, list);
    buckets.set(rating, themes);
  }

  const orderedBuckets = [...buckets.entries()]
    .sort(([a], [b]) => RATING_BUCKET_ORDER.indexOf(a) - RATING_BUCKET_ORDER.indexOf(b))
    .map(([ratingBucketName, themes]) => ({
      ratingBucket: ratingBucketName,
      groups: [...themes.entries()].sort(([a], [b]) => a.localeCompare(b))
        .map(([themeKey, list]) => ({ themeKey, list, index: 0 })),
      themeCursor: 0,
    }));

  const selected = [];
  const seen = new Set();
  const seenPositions = new Set();
  while (selected.length < limit) {
    let added = false;
    for (const bucket of orderedBuckets) {
      if (!bucket.groups.length) continue;
      for (let offset = 0; offset < bucket.groups.length; offset += 1) {
        const groupIndex = (bucket.themeCursor + offset) % bucket.groups.length;
        const group = bucket.groups[groupIndex];
        while (group.index < group.list.length) {
          const puzzle = group.list[group.index++];
          const positionKey = String(puzzle.fen ?? '').trim().split(/\s+/).slice(0, 4).join(' ');
          if (seen.has(puzzle.id) || (positionKey && seenPositions.has(positionKey))) continue;
          seen.add(puzzle.id);
          if (positionKey) seenPositions.add(positionKey);
          selected.push(puzzle);
          bucket.themeCursor = (groupIndex + 1) % bucket.groups.length;
          added = true;
          break;
        }
        if (added) break;
      }
      if (selected.length >= limit) break;
    }
    if (!added) break;
  }
  return selected;
}
