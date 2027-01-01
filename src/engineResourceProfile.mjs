export function getEngineResourceProfile(device = {}) {
  const rawCores = Number(device.hardwareConcurrency);
  const rawMemory = Number(device.deviceMemory);
  const cores = Number.isFinite(rawCores) && rawCores > 0 ? rawCores : 0;
  const memory = Number.isFinite(rawMemory) && rawMemory > 0 ? rawMemory : 0;
  const veryConstrained = (cores > 0 && cores <= 2) || (memory > 0 && memory <= 2);
  const constrained = veryConstrained || (cores > 0 && cores <= 4) || (memory > 0 && memory <= 4);

  return {
    tier: veryConstrained ? 'very-constrained' : constrained ? 'constrained' : 'standard',
    threads: constrained ? 1 : cores > 0 ? Math.max(1, Math.min(4, cores - 1)) : 2,
    hashMb: veryConstrained || constrained ? 16 : memory > 0 && memory <= 8 ? 32 : 64,
    defaultDepth: veryConstrained ? 8 : constrained ? 10 : 16,
    defaultSeconds: veryConstrained ? 2 : constrained ? 4 : 8,
    defaultMultiPv: constrained ? 1 : 3,
  };
}

export function getBrowserEngineResourceProfile() {
  if (typeof navigator === 'undefined') return getEngineResourceProfile();
  const deviceMemory = 'deviceMemory' in navigator
    ? Number((navigator as Navigator & { deviceMemory?: number }).deviceMemory)
    : undefined;
  return getEngineResourceProfile({
    hardwareConcurrency: navigator.hardwareConcurrency,
    deviceMemory,
  });
}
