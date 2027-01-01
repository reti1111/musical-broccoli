export function getBotEngineBudget(profile, device = {}) {
  const cores = Number.isFinite(Number(device.hardwareConcurrency)) ? Number(device.hardwareConcurrency) : 0;
  const memory = Number.isFinite(Number(device.deviceMemory)) ? Number(device.deviceMemory) : 0;
  const veryConstrained = (cores > 0 && cores <= 2) || (memory > 0 && memory <= 2);
  const constrained = veryConstrained || (cores > 0 && cores <= 4) || (memory > 0 && memory <= 4);
  const depthCap = veryConstrained ? 10 : constrained ? 12 : 16;
  const moveTimeCap = veryConstrained ? 1400 : constrained ? 2200 : 4200;
  const requestedDepth = Number(profile?.depth);
  const depth = Math.max(6, Math.min(depthCap, Number.isFinite(requestedDepth) ? requestedDepth : 8));
  const moveTimeMs = Math.min(moveTimeCap, Math.max(700, depth * 220));
  return {
    depth,
    moveTimeMs,
    timeoutMs: veryConstrained ? 35000 : constrained ? 28000 : 20000,
    constrained,
    veryConstrained
  };
}
