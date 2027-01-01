export type PerformanceCapabilities = {
  logicalCores: number | null;
  deviceMemoryGb: number | null;
  tier: 'very-constrained' | 'constrained' | 'standard';
  crossOriginIsolated: boolean;
  sharedArrayBuffer: boolean;
  webAssembly: boolean;
  worker: boolean;
  usedHeapBytes: number | null;
  totalHeapBytes: number | null;
  heapLimitBytes: number | null;
  effectiveConnectionType: string | null;
  saveData: boolean;
};
export type HeapSnapshot = { usedJSHeapSize: number; totalJSHeapSize: number; jsHeapSizeLimit: number };
export function getPerformanceCapabilities(
  navigatorLike?: { hardwareConcurrency?: number; deviceMemory?: number; connection?: { effectiveType?: string; saveData?: boolean } },
  environment?: { usedJSHeapSize?: number; totalJSHeapSize?: number; jsHeapSizeLimit?: number; crossOriginIsolated?: boolean; sharedArrayBuffer?: boolean; webAssembly?: boolean; worker?: boolean }
): PerformanceCapabilities;
export function getHeapSnapshot(performanceLike?: { memory?: { usedJSHeapSize: number; totalJSHeapSize: number; jsHeapSizeLimit: number } }): HeapSnapshot | null;
