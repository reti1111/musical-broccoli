import { Chess } from 'chess.js';

const MAX_PGN_CHARACTERS = 80000;
const MAX_GAMES = 500;
const positionKey = fen => String(fen ?? '').trim().split(/\s+/).slice(0, 4).join(' ');

function whiteResult(headers, entry) {
  const result = headers.Result;
  if (result === '1-0' || result === '0-1' || result === '1/2-1/2') return result;
  if (entry.color === 'w' && entry.outcome === 'win') return '1-0';
  if (entry.color === 'w' && entry.outcome === 'loss') return '0-1';
  if (entry.color === 'b' && entry.outcome === 'win') return '0-1';
  if (entry.color === 'b' && entry.outcome === 'loss') return '1-0';
  const label = String(entry.result ?? '').toLocaleLowerCase('tr-TR');
  if (label.includes('berabere') || label.includes('beraberlik')) return '1/2-1/2';
  if (label.includes('beyaz kazandı')) return '1-0';
  if (label.includes('siyah kazandı')) return '0-1';
  return null;
}

function userOutcome(result, color) {
  if (!result || !color) return null;
  if (result === '1/2-1/2') return 'draw';
  return (result === '1-0') === (color === 'w') ? 'win' : 'loss';
}

function openingIdentity(headers, moves, finalOpeningPosition) {
  const eco = String(headers.ECO ?? '').trim().toUpperCase();
  const name = String(headers.Opening ?? headers.Variation ?? '').trim();
  if (eco && /^[A-E]\d{2}$/.test(eco)) return { key: eco + '|' + name, eco, name: name || 'ECO ' + eco };
  if (name) return { key: 'name|' + name.toLocaleLowerCase('tr-TR'), eco: '', name };
  const prefix = moves.slice(0, 8).map(move => move.san).join(' ');
  const fallback = prefix || finalOpeningPosition || 'Bilinmeyen açılış';
  return { key: 'line|' + fallback, eco: '', name: prefix ? 'Kayıtlı hamle çizgisi' : 'Bilinmeyen açılış' };
}

/**
 * Summarize the user's local PGN archive. Results are attributed to the user's
 * color only when that color is known; unknown color/result metadata is never guessed.
 */
export function derivePersonalOpeningStats(entries, maxGames = MAX_GAMES, earlyMistakesByGame = new Map()) {
  const limit = Math.max(1, Math.min(MAX_GAMES, Number.isFinite(maxGames) ? Math.floor(maxGames) : MAX_GAMES));
  const openings = new Map();
  const transpositions = new Map();
  let parsedGames = 0;
  let scannedGames = 0;

  for (const entry of (Array.isArray(entries) ? entries : []).slice(0, limit)) {
    if (!entry || typeof entry.pgn !== 'string' || !entry.pgn.trim() || entry.pgn.length > MAX_PGN_CHARACTERS) continue;
    scannedGames += 1;
    try {
      const game = new Chess();
      game.loadPgn(entry.pgn);
      const moves = game.history({ verbose: true });
      if (!moves.length) continue;
      const headers = game.getHeaders();
      const result = whiteResult(headers, entry);
      const startFen = headers.FEN || new Chess().fen();
      const replay = new Chess(startFen);
      const positionPrefixes = new Map();

      for (let index = 0; index < moves.length; index += 1) {
        const move = moves[index];
        replay.move({ from: move.from, to: move.to, ...(move.promotion ? { promotion: move.promotion } : {}) });
        const ply = index + 1;
        if (ply >= 8 && ply <= 16) {
          const key = positionKey(replay.fen());
          const prefix = moves.slice(0, ply).map(item => item.from + item.to + (item.promotion ?? '')).join(' ');
          const sanPrefix = moves.slice(0, ply).map(item => item.san).join(' ');
          positionPrefixes.set(key, { prefix, sanPrefix });
        }
      }

      const identity = openingIdentity(headers, moves, positionKey(replay.fen()));
      const row = openings.get(identity.key) ?? {
        key: identity.key, eco: identity.eco, name: identity.name,
        games: 0, whiteGames: 0, blackGames: 0,
        userGames: 0, wins: 0, losses: 0, draws: 0,
        whiteWins: 0, whiteLosses: 0, whiteDraws: 0,
        blackWins: 0, blackLosses: 0, blackDraws: 0,
        earlyMistakes: 0, earlyMistakeGames: 0,
        examplePgn: entry.pgn,
      };
      row.games += 1;
      if (entry.color === 'w') row.whiteGames += 1;
      if (entry.color === 'b') row.blackGames += 1;
      const outcome = userOutcome(result, entry.color);
      if (outcome) {
        row.userGames += 1;
        row[outcome === 'win' ? 'wins' : outcome === 'loss' ? 'losses' : 'draws'] += 1;
        if (entry.color === 'w') row[outcome === 'win' ? 'whiteWins' : outcome === 'loss' ? 'whiteLosses' : 'whiteDraws'] += 1;
        if (entry.color === 'b') row[outcome === 'win' ? 'blackWins' : outcome === 'loss' ? 'blackLosses' : 'blackDraws'] += 1;
      }
      const earlyMistakeCount = Math.max(0, Number(earlyMistakesByGame.get(String(entry.id ?? scannedGames)) ?? 0));
      if (Number.isFinite(earlyMistakeCount) && earlyMistakeCount > 0) {
        row.earlyMistakes += Math.floor(earlyMistakeCount);
        row.earlyMistakeGames += 1;
      }
      openings.set(identity.key, row);

      for (const [key, line] of positionPrefixes) {
        const group = transpositions.get(key) ?? { games: new Map(), prefixes: new Set(), sanLines: new Set() };
        group.games.set(scannedGames, { color: entry.color, outcome });
        group.prefixes.add(line.prefix);
        group.sanLines.add(line.sanPrefix);
        transpositions.set(key, group);
      }
      parsedGames += 1;
    } catch {
      // One malformed historical PGN must not break local repertoire analysis.
    }
  }

  const rankedOpenings = [...openings.values()].map(row => ({
    ...row,
    decisiveWinRate: row.wins + row.losses ? Math.round(row.wins / (row.wins + row.losses) * 100) : null,
    resultRate: row.userGames ? Math.round((row.wins + row.draws * 0.5) / row.userGames * 100) : null,
  })).sort((a, b) => b.games - a.games || a.name.localeCompare(b.name));

  const transpositionGroups = [...transpositions.values()].filter(group => group.games.size > 1 && group.prefixes.size > 1);
  const transpositionSummaries = transpositionGroups.map(group => {
    const summary = { games: group.games.size, moveOrders: group.prefixes.size, whiteGames: 0, blackGames: 0,
      whiteWins: 0, whiteDraws: 0, whiteLosses: 0, blackWins: 0, blackDraws: 0, blackLosses: 0,
      sampleLines: [...group.sanLines].slice(0, 2) };
    for (const item of group.games.values()) {
      if (item.color === 'w') summary.whiteGames += 1;
      if (item.color === 'b') summary.blackGames += 1;
      if (item.color === 'w' && item.outcome) summary[item.outcome === 'win' ? 'whiteWins' : item.outcome === 'draw' ? 'whiteDraws' : 'whiteLosses'] += 1;
      if (item.color === 'b' && item.outcome) summary[item.outcome === 'win' ? 'blackWins' : item.outcome === 'draw' ? 'blackDraws' : 'blackLosses'] += 1;
    }
    return summary;
  }).sort((a, b) => b.games - a.games || b.moveOrders - a.moveOrders).slice(0, 10);
  const weaknesses = rankedOpenings
    .filter(row => (row.userGames >= 3 && row.decisiveWinRate !== null) || row.earlyMistakeGames >= 2)
    .sort((a, b) => b.earlyMistakeGames - a.earlyMistakeGames || (a.decisiveWinRate ?? 100) - (b.decisiveWinRate ?? 100) || b.userGames - a.userGames)
    .slice(0, 5);

  return {
    scannedGames,
    parsedGames,
    openings: rankedOpenings,
    weaknesses,
    transpositionGroups: transpositionGroups.length,
    transposedGames: new Set(transpositionGroups.flatMap(group => [...group.games.keys()])).size,
    transpositionSummaries,
  };
}
