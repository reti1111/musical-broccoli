export function getPerformanceCapabilities(navigatorLike = {}, environment = {}) {
  const cores = Number(navigatorLike.hardwareConcurrency);
  const memory = Number(navigatorLike.deviceMemory);
  const heap = Number(environment.usedJSHeapSize);
  const totalHeap = Number(environment.totalJSHeapSize);
  const maxHeap = Number(environment.jsHeapSizeLimit);
  const connection = navigatorLike.connection ?? {};
  const valid = value => Number.isFinite(value) && value > 0 ? value : null;
  const logicalCores = valid(cores);
  const deviceMemoryGb = valid(memory);
  const tier = (logicalCores !== null && logicalCores <= 2) || (deviceMemoryGb !== null && deviceMemoryGb <= 2)
    ? 'very-constrained'
    : (logicalCores !== null && logicalCores <= 4) || (deviceMemoryGb !== null && deviceMemoryGb <= 4)
      ? 'constrained' : 'standard';
  return {
    logicalCores,
    deviceMemoryGb,
    tier,
    crossOriginIsolated: Boolean(environment.crossOriginIsolated),
    sharedArrayBuffer: Boolean(environment.sharedArrayBuffer),
    webAssembly: Boolean(environment.webAssembly),
    worker: Boolean(environment.worker),
    usedHeapBytes: valid(heap),
    totalHeapBytes: valid(totalHeap),
    heapLimitBytes: valid(maxHeap),
    effectiveConnectionType: typeof connection.effectiveType === 'string' ? connection.effectiveType : null,
    saveData: Boolean(connection.saveData),
  };
}

export function getHeapSnapshot(performanceLike = {}) {
  const memory = performanceLike && typeof performanceLike === 'object' ? Reflect.get(performanceLike, 'memory') : undefined;
  if (!memory || typeof memory !== 'object') return null;
  const used = Number(memory.usedJSHeapSize);
  const total = Number(memory.totalJSHeapSize);
  const limit = Number(memory.jsHeapSizeLimit);
  if (![used, total, limit].every(value => Number.isFinite(value) && value >= 0)) return null;
  return { usedJSHeapSize: used, totalJSHeapSize: total, jsHeapSizeLimit: limit };
}
