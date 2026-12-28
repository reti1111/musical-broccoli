import { Chess } from 'chess.js';

const CENTER = new Set(['c3','d3','e3','f3','c4','d4','e4','f4','c5','d5','e5','f5','c6','d6','e6','f6']);

function firstMove(game, uci) {
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(String(uci ?? ''))) return null;
  try {
    const move = game.move({ from: uci.slice(0,2), to: uci.slice(2,4), ...(uci[4] ? { promotion: uci[4] } : {}) });
    return move ? { move, san: move.san, givesCheck: game.isCheck(), givesMate: game.isCheckmate() } : null;
  } catch { return null; }
}

/**
 * Pick a stylistic move from same-position MultiPV candidates. Candidates more
 * than maxLossCp below the engine's best score are never considered.
 */
export function chooseBotStyleMove(fen, style, candidates, maxLossCp = 55) {
  const root = new Chess(fen);
  const valid = (Array.isArray(candidates) ? candidates : []).map(candidate => {
    const probe = new Chess(fen);
    const parsed = firstMove(probe, candidate.uci);
    if (!parsed || !Number.isFinite(candidate.scoreCp)) return null;
    return { ...candidate, ...parsed };
  }).filter(Boolean);
  if (!valid.length) return null;
  valid.sort((a,b) => b.scoreCp - a.scoreCp);
  const best = valid[0];
  const pool = valid.filter(item => best.scoreCp - item.scoreCp <= maxLossCp);
  const label = String(style ?? '').toLocaleLowerCase('tr-TR');
  const score = item => {
    let value = item.scoreCp;
    const move = item.move;
    const central = CENTER.has(move.to);
    if (/taktik|fırsat|aktif|saldır|gambit|keskin|zorlayıcı|dinamik/i.test(label)) {
      if (item.givesMate) value += 500;
      if (item.givesCheck) value += 18;
      if (move.captured) value += 10;
      if (move.promotion) value += 30;
    }
    if (/merkez|açık oyun/i.test(label)) {
      if (central) value += 16;
      if (move.piece === 'p' && central) value += 10;
    }
    if (/savun|temkin|sağlam|direnç|hassas/i.test(label)) {
      if (move.flags.includes('k') || move.flags.includes('q')) value += 18;
      if (!move.captured && !item.givesCheck) value += 3;
    }
    if (/oyun sonu|teknik/i.test(label) && root.board().flat().filter(Boolean).length <= 12) {
      if (move.captured) value += 9;
      if (move.promotion) value += 30;
    }
    return value;
  };
  pool.sort((a,b) => score(b)-score(a) || b.scoreCp-a.scoreCp || a.uci.localeCompare(b.uci));
  return pool[0].uci;
}
