export type EngineResourceProfile = {
  tier: 'very-constrained' | 'constrained' | 'standard';
  threads: number;
  hashMb: number;
  defaultDepth: number;
  defaultSeconds: number;
  defaultMultiPv: number;
};
export function getEngineResourceProfile(device?: { hardwareConcurrency?: number; deviceMemory?: number }): EngineResourceProfile;
export function getBrowserEngineResourceProfile(): EngineResourceProfile;
