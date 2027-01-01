export type LichessExplorerRequestOptions = {
  headers?: Record<string, string>;
  signal?: AbortSignal;
};
export function createLichessExplorerClient(options?: {
  fetchImpl?: (url: string, options?: LichessExplorerRequestOptions) => Promise<{
    ok: boolean; status: number; headers?: { get(name: string): string | null }; json(): Promise<unknown>;
  }>;
  wait?: (milliseconds: number, signal?: AbortSignal) => Promise<void>;
  now?: () => number;
  cacheTtlMs?: number;
  maxCacheEntries?: number;
}): { request(url: string, options?: LichessExplorerRequestOptions): Promise<unknown>; clearCache(): void };
export function fetchLichessExplorerJson(url: string, options?: LichessExplorerRequestOptions): Promise<unknown>;
