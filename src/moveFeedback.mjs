import { Chess } from 'chess.js';

export function isBrilliantSacrifice({fen,playedUci,bestUci,lossCp,replyUci}) {
  if(typeof fen!=='string'||!Number.isFinite(lossCp)||lossCp>15) return false;
  if(!playedUci||playedUci!==bestUci||!replyUci) return false;
  if(!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(playedUci)||!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(String(replyUci).trim().split(/\s+/)[0]??'')) return false;
  try {
    const before=new Chess(fen);
    const from=playedUci.slice(0,2),to=playedUci.slice(2,4);
    const sacrificed=before.get(from);
    if(!sacrificed||sacrificed.type==='k'||sacrificed.type==='p') return false;
    const after=new Chess(fen);
    const played=after.move({from,to,...(playedUci[4]?{promotion:playedUci[4]}:{})});
    if(!played||played.captured) return false;
    const opponentColor=sacrificed.color==='w'?'b':'w';
    const replies=String(replyUci).trim().split(/\s+/);
    for(const token of replies){
      if(!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(token))break;
      const reply=after.move({from:token.slice(0,2),to:token.slice(2,4),...(token[4]?{promotion:token[4]}:{})});
      if(reply.color===opponentColor&&reply.captured===sacrificed.type&&reply.to===to)return true;
      if(after.isGameOver())break;
    }
    return false;
  } catch { return false; }
}

// UCI "score cp" is reported from the current side-to-move perspective.
// The first score is before the played move (mover to move); the second is
// after it (opponent to move), so negate the second before comparing.
export function compareSideToMoveScores(beforeCp, afterCp) {
  if (!Number.isFinite(beforeCp) || !Number.isFinite(afterCp)) return null;
  const afterForMoverCp = afterCp === 0 ? 0 : -afterCp;
  return {
    afterForMoverCp,
    lossCp: Math.max(0, Math.min(5000, beforeCp - afterForMoverCp)),
  };
}

export function normalizeMoveLossForBestMove(lossCp, playedUci, bestUci) {
  if (!Number.isFinite(lossCp)) return null;
  if (typeof playedUci === 'string' && playedUci && playedUci === bestUci) return 0;
  return Math.max(0, Math.min(5000, lossCp));
}

export function classifyMoveLoss(lossCp, options = {}) {
  if (!Number.isFinite(lossCp)) return 'Analiz yok';
  if (options.brilliant === true) return 'Brilliant';
  const loss = Math.max(0, lossCp);
  if (loss <= 10) return 'En iyi';
  if (loss <= 25) return 'Çok iyi';
  if (loss <= 60) return 'İyi';
  if (loss <= 110) return 'Hafif hata';
  if (loss <= 180) return 'Hata';
  if (loss <= 300) return 'Büyük hata';
  return 'Blunder';
}

export function moveFeedbackSummary(lossCp, bestSan, playedSan, options = {}) {
  if (!Number.isFinite(lossCp)) return 'Güvenilir motor değerlendirmesi alınamadı. Bu hamle için kalite etiketi üretilmedi.';
  const quality = classifyMoveLoss(lossCp, options);
  const loss = Math.max(0, lossCp);
  if (quality === 'Brilliant') return 'Brilliant! Motorun en iyi hamlesi olan bu fedayı rakibin en güçlü karşı alışına rağmen değerlendirme kaybı yaratmadan gerçekleştirdin. Taktiksel telafinin devam varyantını incele.';
  if (quality === 'En iyi' || quality === 'Çok iyi') return `${quality}: ${playedSan} hamlesi motorun en iyi seçeneğine çok yakın (yaklaşık ${Math.round(loss)} cp fark).`;
  return `${quality}: ${bestSan} daha güçlüydü. Bu hamle yaklaşık ${Math.round(loss)} cp değerlendirme kaybına yol açtı.`;
}

// Parse one Stockfish UCI score record. Bound scores are not exact evaluations.
// Candidate lines require a legal-looking PV and positive depth; graph samples may be terminal
// positions, where Stockfish can emit a depth-0 score without a PV.
function parseUciScoreInfoLine(line, { requirePv = true, allowDepthZero = false } = {}) {
  if (typeof line !== 'string' || !line.startsWith('info ') || /\\b(?:lowerbound|upperbound)\\b/.test(line)) return null;
  const depthMatch = line.match(/\\bdepth (\\d+)/);
  const rankMatch = line.match(/\\bmultipv (\\d+)/);
  const scoreMatch = line.match(/\\bscore (cp|mate) (-?\\d+)/);
  const pvMatch = line.match(/\\bpv (.+)$/);
  if (!depthMatch || !scoreMatch || (requirePv && !pvMatch)) return null;
  const depth = Number(depthMatch[1]);
  const rank = rankMatch ? Number(rankMatch[1]) : 1;
  const raw = Number(scoreMatch[2]);
  if (!Number.isFinite(depth) || depth < (allowDepthZero ? 0 : 1) || !Number.isFinite(rank) || rank < 1 || !Number.isFinite(raw)) return null;
  const scoreType = scoreMatch[1];
  const mateIn = scoreType === 'mate' ? raw : null;
  const scoreCp = scoreType === 'mate' ? (raw > 0 ? 30000 : raw < 0 ? -30000 : 0) : raw;
  const pv = pvMatch ? pvMatch[1].trim() : '';
  const firstMove = pv ? pv.split(/\\s+/)[0] : '';
  if (pv && !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(firstMove)) return null;
  if (requirePv && !firstMove) return null;
  return { depth, rank, scoreCp, scoreType, mateIn, pv, firstMove };
}

// Candidate lines require a PV because the board replays their move sequence.
export function parseUciInfoLine(line) {
  return parseUciScoreInfoLine(line);
}

export function formatEngineScore(scoreCp, mateIn = null) {
  if (!Number.isFinite(scoreCp)) return '—';
  if (Number.isFinite(mateIn)) {
    const mate = Number(mateIn);
    return (mate > 0 ? '+' : mate < 0 ? '−' : '') + '#' + Math.abs(mate);
  }
  return (scoreCp > 0 ? '+' : '') + (scoreCp / 100).toFixed(2);
}

// Convert UCI scores from the searched side's perspective to White's perspective.
export function scoreToWhitePerspective(scoreCp, sideToMove) {
  if (!Number.isFinite(scoreCp) || (sideToMove !== 'w' && sideToMove !== 'b')) return null;
  return sideToMove === 'w' ? scoreCp : -scoreCp;
}

export function mateToWhitePerspective(mate, sideToMove) {
  if (!Number.isFinite(mate) || (sideToMove !== 'w' && sideToMove !== 'b')) return null;
  return sideToMove === 'w' ? mate : -mate;
}

// Convert a validated UCI evaluation into the graph's canonical White perspective.
// The shared parser rejects lowerbound/upperbound records so bounds are never plotted as exact scores.
export function parseUciGraphEvaluation(line, sideToMove) {
  const info = parseUciScoreInfoLine(line, { requirePv: false, allowDepthZero: true });
  if (!info || info.rank !== 1) return null;
  const score = info.scoreType === 'mate'
    ? (info.mateIn > 0 ? 1 : -1) * (30000 - Math.min(100, Math.abs(info.mateIn)) * 100)
    : info.scoreCp;
  const scoreWhite = scoreToWhitePerspective(score, sideToMove);
  if (scoreWhite === null) return null;
  return { depth: info.depth, scoreWhite };
}

// Map White-perspective centipawn evaluations into the fixed 13..117 SVG plot area.
export function evaluationToChartY(evalCp) {
  const safeCp = Number.isFinite(evalCp) ? Math.max(-800, Math.min(800, evalCp)) : 0;
  return 65 - (safeCp / 800) * 52;
}

// Re-check significant evaluation swings at a deeper, bounded search depth.
export function verificationDepthForLoss(lossCp, requestedDepth) {
  if (!Number.isFinite(lossCp) || !Number.isFinite(requestedDepth)) return null;
  if (lossCp < 80 || requestedDepth >= 20) return null;
  return Math.min(20, Math.max(1, Math.floor(requestedDepth) + 3));
}
