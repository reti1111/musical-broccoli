export type SyzygyCategory = 'win' | 'syzygy-win' | 'maybe-win' | 'cursed-win' | 'draw' | 'blessed-loss' | 'maybe-loss' | 'syzygy-loss' | 'loss' | 'unknown';
export type SyzygyMove = {
  uci: string; san: string; category: SyzygyCategory; dtz?: number; precise_dtz?: number; dtm?: number;
  zeroing: boolean; checkmate: boolean; stalemate: boolean; insufficient_material: boolean;
};
export type SyzygyPosition = {
  fen: string; category: SyzygyCategory; dtz?: number; precise_dtz?: number; dtm?: number;
  checkmate: boolean; stalemate: boolean; insufficient_material: boolean; moves: SyzygyMove[];
};
export type SyzygyEligibility =
  | { eligible: true; pieceCount: number; fen: string }
  | { eligible: false; reason: string; message: string; pieceCount?: number; fen?: string };
export function inspectSyzygyEligibility(fen: string, variant?: string): SyzygyEligibility;
export function normalizeSyzygyResponse(payload: unknown, fen?: string): SyzygyPosition;
export function getSyzygyCategoryInfo(category: SyzygyCategory | string): {
  label: string; outcome: 'win' | 'draw' | 'loss' | 'unknown'; theoreticalOutcome: 'win' | 'draw' | 'loss' | 'unknown'; fiftyMoveCertain: boolean;
};
export function judgeSyzygyMove(position: SyzygyPosition, uci: string): {
  status: 'kept' | 'lost-win' | 'lost-draw' | 'improved' | 'changed' | 'unknown'; explanation: string;
};
export function getSyzygyDtz(position: { dtz?: number; precise_dtz?: number }): { value: number; precise: boolean } | null;
export type SyzygyProbeResult = ({ eligible: false; reason: string; message: string; pieceCount?: number; fen?: string }) | ({ eligible: true } & SyzygyPosition);
export function createSyzygyClient(options?: {
  fetchImpl?: (url: string, options?: { headers?: Record<string, string>; signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; headers?: { get(name: string): string | null }; json(): Promise<unknown> }>;
  wait?: (milliseconds: number, signal?: AbortSignal) => Promise<void>;
  now?: () => number; cacheTtlMs?: number; maxCacheEntries?: number;
}): { probe(fen: string, options?: { signal?: AbortSignal; variant?: string }): Promise<SyzygyProbeResult>; clearCache(): void };
export function probeSyzygy(fen: string, options?: { signal?: AbortSignal; variant?: string }): Promise<SyzygyProbeResult>;
