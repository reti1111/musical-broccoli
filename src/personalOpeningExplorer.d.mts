export type PersonalOpeningRow = {
  key: string; eco: string; name: string; games: number; whiteGames: number; blackGames: number;
  userGames: number; wins: number; losses: number; draws: number; examplePgn: string;
  whiteWins: number; whiteLosses: number; whiteDraws: number;
  blackWins: number; blackLosses: number; blackDraws: number;
  earlyMistakes: number; earlyMistakeGames: number;
  decisiveWinRate: number | null; resultRate: number | null;
};
export function derivePersonalOpeningStats(entries: ReadonlyArray<{
  id?: number | string; pgn: string; result?: string; outcome?: 'win' | 'loss' | 'draw'; color?: 'w' | 'b';
}>, maxGames?: number, earlyMistakesByGame?: ReadonlyMap<string, number>): {
  scannedGames: number; parsedGames: number; openings: PersonalOpeningRow[];
  weaknesses: PersonalOpeningRow[]; transpositionGroups: number; transposedGames: number;
  transpositionSummaries: Array<{ games: number; moveOrders: number; whiteGames: number; blackGames: number;
    whiteWins: number; whiteDraws: number; whiteLosses: number; blackWins: number; blackDraws: number; blackLosses: number; sampleLines: string[] }>;
};
