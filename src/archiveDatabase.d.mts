export type ArchiveRepositoryMode = 'indexedDB' | 'localStorage';
export type ArchiveRepositoryEntry = {
  id: number; pgn: string; result: string; date: string; moves: number;
  outcome?: 'win' | 'loss' | 'draw'; mode?: 'computer' | 'local' | 'external';
  color?: 'w' | 'b'; flagged?: 'w' | 'b'; provider?: 'lichess' | 'chesscom';
  externalKey?: string; botId?: string; assisted?: boolean; rivalLeague?: boolean;
  opponent?: string; timeControl?: string; opening?: string;
};
export function createArchiveRepository(options?: {
  indexedDBFactory?: IDBFactory;
  storage?: Pick<Storage, 'getItem' | 'setItem'>;
  key?: string;
}): {
  load(): Promise<{ entries: ArchiveRepositoryEntry[]; mode: ArchiveRepositoryMode }>;
  save(entries: ReadonlyArray<ArchiveRepositoryEntry>): Promise<{
    entries: ArchiveRepositoryEntry[]; persisted: boolean; truncated: boolean;
    mode: ArchiveRepositoryMode; fallbackPersisted?: boolean;
  }>;
  getMode(): ArchiveRepositoryMode;
};
