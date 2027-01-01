export type ArchiveInsightEntry = {
  id: number;
  pgn: string;
  result: string;
  outcome?: 'win' | 'loss' | 'draw';
  color?: 'w' | 'b';
};
export type ArchiveStats = {
  games: number; wins: number; losses: number; draws: number;
  decisiveWinRate: number | null; currentWinStreak: number; bestWinStreak: number;
  recentForm: Array<'win' | 'loss' | 'draw' | 'unknown'>;
};
export type PersonalExplorerMove = {
  uci: string; san: string; white: number; draws: number; black: number; games: number;
};
export function deriveArchiveStats(entries: ReadonlyArray<Pick<ArchiveInsightEntry, 'outcome'>>): ArchiveStats;
export function buildPersonalExplorerMoves(entries: ReadonlyArray<ArchiveInsightEntry>, fen: string, maxGames?: number): {
  moves: PersonalExplorerMove[]; gamesAtPosition: number; scannedGames: number;
};

export type AdvancedArchiveStats = {
  parsedGames: number;
  colors: {
    white: { games: number; wins: number; losses: number; draws: number; decisiveWinRate: number | null };
    black: { games: number; wins: number; losses: number; draws: number; decisiveWinRate: number | null };
  };
  openings: Array<{ name: string; games: number; wins: number; losses: number; draws: number }>;
};
export function deriveAdvancedArchiveStats(entries: ReadonlyArray<ArchiveInsightEntry>): AdvancedArchiveStats;
