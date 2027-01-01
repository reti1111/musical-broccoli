import { Chess } from 'chess.js';

function positionKey(fen) {
  return fen.trim().split(/\s+/).slice(0, 4).join(' ');
}

function resolveResult(headerResult, entry) {
  if (headerResult === '1-0' || headerResult === '0-1' || headerResult === '1/2-1/2') return headerResult;
  const label = String(entry.result ?? '').toLocaleLowerCase('tr-TR');
  if (label.includes('beyaz kazandı')) return '1-0';
  if (label.includes('siyah kazandı')) return '0-1';
  if (label.includes('berabere') || label.includes('beraberlik')) return '1/2-1/2';
  if (entry.outcome === 'draw') return '1/2-1/2';
  if (entry.color && entry.outcome === 'win') return entry.color === 'w' ? '1-0' : '0-1';
  if (entry.color && entry.outcome === 'loss') return entry.color === 'w' ? '0-1' : '1-0';
  return null;
}

export function deriveArchiveStats(entries) {
  const wins = entries.filter(entry => entry.outcome === 'win').length;
  const losses = entries.filter(entry => entry.outcome === 'loss').length;
  const draws = entries.filter(entry => entry.outcome === 'draw').length;
  let currentWinStreak = 0;
  for (const entry of entries) {
    if (entry.outcome !== 'win') break;
    currentWinStreak += 1;
  }
  let bestWinStreak = 0;
  let running = 0;
  for (const entry of [...entries].reverse()) {
    if (entry.outcome === 'win') {
      running += 1;
      bestWinStreak = Math.max(bestWinStreak, running);
    } else {
      running = 0;
    }
  }
  return {
    games: entries.length,
    wins,
    losses,
    draws,
    decisiveWinRate: wins + losses ? Math.round((wins / (wins + losses)) * 100) : null,
    currentWinStreak,
    bestWinStreak,
    recentForm: entries.slice(0, 12).map(entry => entry.outcome ?? 'unknown'),
  };
}

export function buildPersonalExplorerMoves(entries, fen, maxGames = 150) {
  const target = new Chess(fen);
  const targetKey = positionKey(target.fen());
  const aggregate = new Map();
  let gamesAtPosition = 0;
  let scannedGames = 0;

  for (const entry of entries.slice(0, Math.max(1, Math.min(300, maxGames)))) {
    if (typeof entry.pgn !== 'string' || !entry.pgn.trim() || entry.pgn.length > 80000) continue;
    try {
      const recorded = new Chess();
      recorded.loadPgn(entry.pgn);
      const moves = recorded.history({ verbose: true });
      if (!moves.length) continue;
      scannedGames += 1;
      const headers = recorded.header();
      const replay = typeof headers.FEN === 'string' ? new Chess(headers.FEN) : new Chess();
      const result = resolveResult(headers.Result, entry);
      const seenUci = new Set();
      let matchedPosition = false;

      for (const move of moves) {
        if (positionKey(replay.fen()) === targetKey) {
          matchedPosition = true;
          const uci = move.from + move.to + (move.promotion ?? '');
          if (!seenUci.has(uci)) {
            seenUci.add(uci);
            const stat = aggregate.get(uci) ?? { uci, san: move.san, white: 0, draws: 0, black: 0, games: 0 };
            stat.games += 1;
            if (result === '1-0') stat.white += 1;
            else if (result === '0-1') stat.black += 1;
            else if (result === '1/2-1/2') stat.draws += 1;
            aggregate.set(uci, stat);
          }
        }
        replay.move({ from: move.from, to: move.to, ...(move.promotion ? { promotion: move.promotion } : {}) });
      }
      if (matchedPosition) gamesAtPosition += 1;
    } catch {
      // Ignore malformed legacy PGNs. One bad archive item must not break the explorer.
    }
  }
  return {
    moves: [...aggregate.values()].sort((a, b) => b.games - a.games || a.uci.localeCompare(b.uci)),
    gamesAtPosition,
    scannedGames,
  };
}


/** Detailed local-only performance summaries. Missing metadata stays unknown rather than being guessed. */
export function deriveAdvancedArchiveStats(entries) {
  const colors = {
    w: { games: 0, wins: 0, losses: 0, draws: 0 },
    b: { games: 0, wins: 0, losses: 0, draws: 0 },
  };
  const openings = new Map();
  let parsedGames = 0;
  for (const entry of entries.slice(0, 500)) {
    if (entry.color === 'w' || entry.color === 'b') {
      const side = colors[entry.color];
      side.games += 1;
      if (entry.outcome === 'win') side.wins += 1;
      else if (entry.outcome === 'loss') side.losses += 1;
      else if (entry.outcome === 'draw') side.draws += 1;
    }
    if (typeof entry.pgn !== 'string' || !entry.pgn.trim() || entry.pgn.length > 80000) continue;
    try {
      const game = new Chess();
      game.loadPgn(entry.pgn);
      const headers = game.header();
      const moves = game.history();
      if (!moves.length) continue;
      parsedGames += 1;
      const label = String(headers.Opening || headers.ECO || moves.slice(0, 6).join(' ')).trim();
      if (!label) continue;
      const result = resolveResult(headers.Result, entry);
      const stat = openings.get(label) ?? { name: label, games: 0, wins: 0, losses: 0, draws: 0 };
      stat.games += 1;
      if (result === '1-0' || result === '0-1') {
        if (entry.outcome === 'win') stat.wins += 1;
        else if (entry.outcome === 'loss') stat.losses += 1;
      } else if (result === '1/2-1/2') stat.draws += 1;
      openings.set(label, stat);
    } catch {
      // A malformed archive item must not break the statistics page.
    }
  }
  const sideSummary = side => ({
    ...side,
    decisiveWinRate: side.wins + side.losses ? Math.round(side.wins / (side.wins + side.losses) * 100) : null,
  });
  return {
    parsedGames,
    colors: { white: sideSummary(colors.w), black: sideSummary(colors.b) },
    openings: [...openings.values()].sort((left, right) => right.games - left.games || left.name.localeCompare(right.name)).slice(0, 8),
  };
}
