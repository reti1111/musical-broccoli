export function fingerprintArchiveGame(pgn: string): string;
export function dedupeArchiveEntries<T extends {
  id?: number; pgn: string; provider?: 'lichess' | 'chesscom'; externalKey?: string;
  color?: 'w' | 'b'; outcome?: 'win' | 'loss' | 'draw'; mode?: 'computer' | 'local' | 'external';
}>(entries: ReadonlyArray<T>): T[];
