export function scoreToCentipawns(kind, raw) {
  if (!Number.isFinite(raw)) return null;
  if (kind === 'cp') return raw;
  if (kind !== 'mate') return null;
  const distance = Math.min(100, Math.max(1, Math.abs(raw)));
  return raw > 0 ? 30000 - distance * 100 : -30000 + distance * 100;
}

export function calculateMoveLoss(beforeForMover, afterForOpponent) {
  if (!Number.isFinite(beforeForMover) || !Number.isFinite(afterForOpponent)) return null;
  return Math.max(0, Math.min(5000, beforeForMover - afterForOpponent));
}
