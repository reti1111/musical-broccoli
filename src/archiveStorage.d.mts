export type StoredArchiveEntry = {
  id:number; pgn:string; result:string; date:string; moves:number;
  outcome?:'win'|'loss'|'draw'; mode?:'computer'|'local'|'external';
  color?:'w'|'b'; flagged?:'w'|'b'; botId?:string;
  provider?:'lichess'|'chesscom'; externalKey?:string;
};
export function compactArchive(entries: unknown, maxEntries?: number, maxCharacters?: number): StoredArchiveEntry[];
export function readArchive(storage: Pick<Storage, 'getItem'>, key: string): StoredArchiveEntry[];
export function writeArchive(storage: Pick<Storage, 'setItem'>, key: string, entries: StoredArchiveEntry[]): {
  entries: StoredArchiveEntry[]; persisted: boolean; truncated: boolean;
};
