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
    if (!candidate || typeof candidate !== 'object') return null;
    const probe = new Chess(fen);
    const parsed = firstMove(probe, candidate.uci);
    if (!parsed || !Number.isFinite(candidate.scoreCp)) return null;
    return { ...candidate, ...parsed };
  }).filter(Boolean);
  if (!valid.length) return null;
  valid.sort((a,b) => b.scoreCp - a.scoreCp);
  const best = valid[0];
  const lossWindow = Number.isFinite(maxLossCp) ? Math.max(0, maxLossCp) : 55;
  const pool = valid.filter(item => best.scoreCp - item.scoreCp <= lossWindow);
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
    if (/fianchetto/i.test(label) && move.piece === 'b' && ['b2','g2','b7','g7'].includes(move.to)) value += 20;
    if (/at manevrası|zayıf kare/i.test(label) && move.piece === 'n' && CENTER.has(move.to)) value += 20;
    if (/fil çifti/i.test(label) && move.piece === 'b' && !move.captured) value += 5;
    if (/piyon fırtınası/i.test(label) && move.piece === 'p' && ['a','b','g','h'].includes(move.from[0])) value += 14;
    if (/piyon zinciri|kapalı merkez|merkez kırışı/i.test(label) && move.piece === 'p' && CENTER.has(move.to)) value += 14;
    if (/taş değişimi|sadeleştir/i.test(label) && move.captured) value += 14;
    if (/açık hat|aktif kale/i.test(label) && move.piece === 'r') value += 12;
    if (/uzun rok/i.test(label) && move.flags.includes('q')) value += 22;
    if (/kral güvenliği/i.test(label) && (move.flags.includes('k') || move.flags.includes('q'))) value += 16;
    if (/karşı oyun|karşı saldırı|mat avcısı|taktik baskı/i.test(label)) {
      if (item.givesCheck) value += 16;
      if (move.captured) value += 9;
    }
    if (/sıkıştırma|çok aşamalı plan|tam repertuvar/i.test(label) && CENTER.has(move.to) && !move.captured) value += 7;
    if (/oyun sonu|teknik/i.test(label) && root.board().flat().filter(Boolean).length <= 12) {
      if (move.captured) value += 9;
      if (move.promotion) value += 30;
    }
    if (/sakin başlangıç|dengeli|çok yönlü|esnek repertuvar|konumsal|pozisyonel|stratejik|üst seviye denge|konumsal rehberlik/i.test(label)) {
      if (central) value += 12;
      if (move.piece === 'n' || move.piece === 'b') value += 20;
      if (move.piece === 'p' && central) value += 24;
      if (move.captured && !item.givesCheck) value -= 3;
    }
    if (/gelişim odaklı|hızlı gelişim|adım adım öğretim/i.test(label)) {
      if (move.piece === 'n' || move.piece === 'b') value += 14;
      if (move.piece === 'p' && central) value += 8;
    }
    if (/hesapçı|hassas hesap|keskin hesap|derin analiz|ileri seviye analiz|hesaplama ve taktik/i.test(label)) {
      if (item.givesMate) value += 500;
      if (item.givesCheck) value += 12;
      if (move.captured) value += 8;
    }
    if (/savunma tekniği|taktik savunma|esnek savunma|maksimum direnç|sağlam yapı|savunma uzmanı/i.test(label)) {
      if (move.flags.includes('k') || move.flags.includes('q')) value += 12;
      if (!move.captured && !item.givesCheck) value += 4;
    }
    if (/stratejik baskı|baskı kuran|inisiyatif|kontra atak|keskin varyantlar|keskin taktikler|hassas taktik/i.test(label)) {
      if (item.givesMate) value += 500;
      if (item.givesCheck) value += 14;
      if (move.captured) value += 8;
    }
    if (/izole piyon|zayıf kareler/i.test(label) && move.piece === 'n' && central) value += 18;
    if (/açık hatlar/i.test(label) && move.piece === 'r') value += 12;
    return value;
  };
  pool.sort((a,b) => score(b)-score(a) || b.scoreCp-a.scoreCp || a.uci.localeCompare(b.uci));
  return pool[0].uci;
}

/** Parse a Stockfish UCI bestmove line, including optional ponder output. */
export function parseUciBestMove(line) {
  const match = String(line ?? '').trim().match(/^bestmove\s+([a-h][1-8][a-h][1-8][qrbn]?|\(none\)|0000)(?:\s+ponder\s+[a-h][1-8][a-h][1-8][qrbn]?)?$/);
  return match?.[1] ?? null;
}
