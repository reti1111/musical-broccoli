import { Chess } from 'chess.js';

export type ArchiveInsightEntry = {
  id: number;
  pgn: string;
  result: string;
  outcome?: 'win' | 'loss' | 'draw';
  color?: 'w' | 'b';
};

export type ArchiveStats = {
  games: number;
  wins: number;
  losses: number;
  draws: number;
  decisiveWinRate: number | null;
  currentWinStreak: number;
  bestWinStreak: number;
  recentForm: Array<'win' | 'loss' | 'draw' | 'unknown'>;
};

export type PersonalExplorerMove = {
  uci: string;
  san: string;
  white: number;
  draws: number;
  black: number;
  games: number;
};

function positionKey(fen: string): string {
  // Halfmove/fullmove counters do not change legal move choices. Keep board,
  // side-to-move, castling rights and en-passant square.
  return fen.trim().split(/\s+/).slice(0, 4).join(' ');
}

function resolveResult(headerResult: string | undefined, entry: ArchiveInsightEntry): '1-0' | '0-1' | '1/2-1/2' | null {
  if (headerResult === '1-0' || headerResult === '0-1' || headerResult === '1/2-1/2') return headerResult;
  const label = entry.result.toLocaleLowerCase('tr-TR');
  if (label.includes('beyaz kazandı')) return '1-0';
  if (label.includes('siyah kazandı')) return '0-1';
  if (label.includes('berabere') || label.includes('beraberlik')) return '1/2-1/2';
  if (entry.outcome === 'draw') return '1/2-1/2';
  if (entry.color && entry.outcome === 'win') return entry.color === 'w' ? '1-0' : '0-1';
  if (entry.color && entry.outcome === 'loss') return entry.color === 'w' ? '0-1' : '1-0';
  return null;
}

export function deriveArchiveStats(entries: ReadonlyArray<Pick<ArchiveInsightEntry, 'outcome'>>): ArchiveStats {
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

export function buildPersonalExplorerMoves(
  entries: ReadonlyArray<ArchiveInsightEntry>,
  fen: string,
  maxGames = 150,
): { moves: PersonalExplorerMove[]; gamesAtPosition: number; scannedGames: number } {
  const target = new Chess(fen);
  const targetKey = positionKey(target.fen());
  const aggregate = new Map<string, PersonalExplorerMove>();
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
      const seenUci = new Set<string>();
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
      // Skip malformed or unsupported archive PGNs without blocking the explorer.
    }
  }

  return {
    moves: [...aggregate.values()].sort((a, b) => b.games - a.games || a.uci.localeCompare(b.uci)),
    gamesAtPosition,
    scannedGames,
  };
}
