import { Chess } from 'chess.js';

const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

/**
 * Samples a legal move from Stockfish MultiPV candidates.
 * This is a lightweight human-style variation layer, not a trained human-move model.
 * Maia-3 integration is intentionally a separate future adapter because its
 * published implementation is AGPL-3.0 and requires Python/PyTorch.
 */
export function chooseHumanLikeMove(fen, candidates, skillLevel = 10, random = Math.random, preferredUci = null) {
  const skill = Math.max(0, Math.min(20, Number.isFinite(Number(skillLevel)) ? Number(skillLevel) : 10));
  const valid = [];
  for (const candidate of Array.isArray(candidates) ? candidates : []) {
    if (!candidate || !UCI.test(String(candidate.uci ?? '')) || !Number.isFinite(candidate.scoreCp)) continue;
    const game = new Chess(fen);
    try {
      const move = game.move({
        from: candidate.uci.slice(0, 2),
        to: candidate.uci.slice(2, 4),
        ...(candidate.uci[4] ? { promotion: candidate.uci[4] } : {}),
      });
      if (move) valid.push({ uci: candidate.uci, scoreCp: candidate.scoreCp });
    } catch { /* Ignore illegal engine candidates. */ }
  }
  if (!valid.length) return null;
  valid.sort((a, b) => b.scoreCp - a.scoreCp || a.uci.localeCompare(b.uci));
  const best = valid[0].scoreCp;
  const lossCap = 20 + (20 - skill) * 8;
  const temperature = 18 + (20 - skill) * 5;
  const pool = valid.filter(item => best - item.scoreCp <= lossCap);
  const weights = pool.map(item => {
    const preferred = item.uci === preferredUci ? 1.25 : 1;
    return Math.exp(-(best - item.scoreCp) / temperature) * preferred;
  });
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const sample = Math.min(0.999999999, Math.max(0, Number(random()) || 0)) * total;
  let cursor = 0;
  for (let index = 0; index < pool.length; index += 1) {
    cursor += weights[index];
    if (sample < cursor) return pool[index].uci;
  }
  return pool[0].uci;
}
