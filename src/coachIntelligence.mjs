import { Chess } from 'chess.js';

const VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };


const PIECE_NAMES = { p: 'piyon', n: 'at', b: 'fil', r: 'kale', q: 'vezir', k: 'şah' };
const FILES = 'abcdefgh';

export function scanTacticalPressure(fen) {
  const game = new Chess(fen);
  const pressured = [];
  const board = game.board();
  for (let rank = 0; rank < 8; rank += 1) {
    for (let file = 0; file < 8; file += 1) {
      const piece = board[rank][file];
      if (!piece) continue;
      const square = FILES[file] + (8 - rank);
      const enemy = piece.color === 'w' ? 'b' : 'w';
      const attackers = game.attackers(square, enemy);
      if (!attackers.length) continue;
      const defenders = game.attackers(square, piece.color);
      pressured.push({
        square,
        color: piece.color,
        piece: PIECE_NAMES[piece.type],
        attackers,
        defenders,
        outnumbered: attackers.length > defenders.length,
      });
    }
  }
  return pressured;
}

export function inspectCoachPosition(fen) {
  const game = new Chess(fen);
  let whiteMaterial = 0;
  let blackMaterial = 0;
  const pieces = { white: 0, black: 0 };
  for (const rank of game.board()) {
    for (const piece of rank) {
      if (!piece) continue;
      const value = VALUES[piece.type] ?? 0;
      if (piece.color === 'w') {
        whiteMaterial += value;
        pieces.white += 1;
      } else {
        blackMaterial += value;
        pieces.black += 1;
      }
    }
  }
  const castling = fen.trim().split(/\s+/)[2] ?? '-';
  const tacticalPressure = scanTacticalPressure(fen);
  return {
    turn: game.turn(),
    inCheck: game.isCheck(),
    checkmate: game.isCheckmate(),
    stalemate: game.isStalemate(),
    draw: game.isDraw(),
    insufficientMaterial: game.isInsufficientMaterial(),
    legalMoveCount: game.moves().length,
    whiteMaterial,
    blackMaterial,
    materialBalance: whiteMaterial - blackMaterial,
    pieces,
    tacticalPressure,
    whiteCanCastle: castling.includes('K') || castling.includes('Q'),
    blackCanCastle: castling.includes('k') || castling.includes('q'),
  };
}


export function formatCoachScore(scoreCp, mateIn, sideToMove = 'w') {
  if (sideToMove !== 'w' && sideToMove !== 'b') return 'puan bilgisi yok';
  const perspective = sideToMove === 'w' ? 1 : -1;
  if (Number.isFinite(mateIn)) {
    const whiteMate = Number(mateIn) * perspective;
    return 'Beyaz açısından mat ' + (whiteMate > 0 ? '+' : '') + whiteMate;
  }
  if (!Number.isFinite(scoreCp)) return 'puan bilgisi yok';
  const whiteScore = Number(scoreCp) * perspective;
  return 'Beyaz açısından ' + (whiteScore > 0 ? '+' : '') + (whiteScore / 100).toFixed(2);
}

export function selectDeepestCandidates(candidates = []) {
  const valid = candidates.filter(candidate =>
    Number.isFinite(candidate?.depth) &&
    Array.isArray(candidate?.san) &&
    candidate.san.length > 0
  );
  if (!valid.length) return [];
  const deepest = Math.max(...valid.map(candidate => candidate.depth));
  return valid
    .filter(candidate => candidate.depth === deepest)
    .sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99))
    .slice(0, 3);
}

export function formatEngineCandidates(candidates = [], sideToMove = 'w') {
  const ranked = selectDeepestCandidates(candidates);
  if (!ranked.length) return 'Henüz kullanılabilir Stockfish aday çizgisi yok. Önce motor analizini tamamla.';
  const lines = ['Motor adayları (en fazla üç çizgi):'];
  for (const candidate of ranked) {
    const scoreLabel = formatCoachScore(Number(candidate.score), candidate.mate, sideToMove);
    lines.push('• ' + (candidate.rank ?? lines.length) + '. ' + candidate.san.slice(0, 7).join(' ')
      + ' (derinlik ' + (candidate.depth ?? '?') + ', ' + scoreLabel + ').');
  }
  lines.push('Not: Bütün puanlar Beyaz perspektifine çevrilmiştir. Tek bir çizgi kesin sonuç garantisi değildir; rakibin en güçlü cevabını da incele.');
  return lines.join('\n');
}

export function explainEngineDecision(fen, candidates = []) {
  let game;
  try { game = new Chess(fen); }
  catch { return 'Konum geçersiz. Önce yasal bir FEN yükle.'; }
  const ranked = selectDeepestCandidates(candidates);
  const best = ranked.find(candidate => candidate.rank === 1) ?? ranked[0];
  if (!best?.uci?.length) return 'Henüz doğrulanmış Stockfish varyantı yok. Önce konum analizini tamamla.';
  const rootTurn = game.turn();
  const firstUci = best.uci[0];
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(firstUci)) return 'Motorun ilk hamle kodu geçersiz; açıklama üretilmedi.';
  let move;
  try {
    move = game.move({
      from: firstUci.slice(0, 2),
      to: firstUci.slice(2, 4),
      ...(firstUci[4] ? { promotion: firstUci[4] } : {}),
    });
  } catch { return 'Motor varyantının ilk hamlesi bu konumda yasal değil; açıklama üretilmedi.'; }
  if (!move) return 'Motor varyantının ilk hamlesi bu konumda yasal değil; açıklama üretilmedi.';

  const lines = [
    'Stockfish hamle açıklaması:',
    '• En iyi aday: ' + move.san + ' (derinlik ' + best.depth + ', ' + formatCoachScore(best.score, best.mate, rootTurn) + ').',
  ];
  if (move.san.includes('#')) lines.push('• Doğrudan etkisi: şah mat.');
  else if (move.san.includes('+')) lines.push('• Doğrudan etkisi: şah çekiyor; rakibin yasal şah cevaplarını ve devam varyantını incele.');
  else if (move.captured) lines.push('• Doğrudan etkisi: ' + (PIECE_NAMES[move.captured] ?? 'taş') + ' alıyor.');
  else if (move.promotion) lines.push('• Doğrudan etkisi: piyon ' + (PIECE_NAMES[move.promotion] ?? 'taş') + ' terfi ediyor.');
  else if (move.flags.includes('k') || move.flags.includes('q')) lines.push('• Doğrudan etkisi: şahı rok ile güvenli konuma taşıyor ve kaleyi oyuna bağlıyor.');
  else lines.push('• Doğrudan etkisi: şah çekmiyor ve taş almıyor; hamlenin konumsal amacı yalnızca ilk hamle kodundan kesin çıkarılamaz.');

  if (best.san?.length > 1) lines.push('• Motorun gösterdiği karşılık: ' + best.san.slice(0, 7).join(' ') + '.');
  if (ranked.length > 1 && Number.isFinite(best.score) && Number.isFinite(ranked[1].score)
      && !Number.isFinite(best.mate) && !Number.isFinite(ranked[1].mate)) {
    const gap = Math.max(0, best.score - ranked[1].score);
    lines.push('• Aynı derinlikte ikinci adaya fark: yaklaşık ' + Math.round(gap) + ' cp (' + (gap / 100).toFixed(2) + ' piyon puanı).');
  } else if (ranked.length === 1) {
    lines.push('• Karşılaştırma: Bu aramada yalnızca bir geçerli aday çizgisi var; alternatifler arasında güvenilir fark hesaplanmadı.');
  }
  lines.push('Sınır: Bu açıklama, yasal hamlenin görülebilir etkisini ve motorun verdiği varyantı özetler; motorun iç muhakemesini veya tek doğru stratejik fikri kanıtladığını iddia etmez. Daha yüksek derinlikte sonuç değişebilir.');
  return lines.join('\\n');
}

export function formatPositionReport(fen, candidates = []) {
  let position;
  try { position = inspectCoachPosition(fen); }
  catch { return 'FEN geçersiz veya eksik. Önce tam bir FEN kodu girip FEN doğrula düğmesini kullan.'; }
  const side = position.turn === 'w' ? 'Beyaz' : 'Siyah';
  const lines = [
    'Konum raporu:',
    '• Hamle sırası: ' + side + '.',
    '• Yasal hamle: ' + position.legalMoveCount + '.',
  ];
  if (position.checkmate) lines.push('• Sonuç: ŞAH MAT.');
  else if (position.stalemate) lines.push('• Sonuç: PAT.');
  else if (position.draw) lines.push('• Sonuç: Beraberlik durumu algılandı.');
  else lines.push('• Şah durumu: ' + (position.inCheck ? side + ' şah altında.' : 'Hamle sırasındaki şah şu anda tehdit altında değil.'));
  const balance = position.materialBalance;
  const material = Math.abs(balance) < 1
    ? 'Materyal eşit.'
    : (balance > 0 ? 'Beyaz' : 'Siyah') + ' yaklaşık ' + Math.abs(balance) + ' piyon puanı önde.';
  lines.push('• Materyal: ' + material + ' (yalnızca taş değerleri; konumsal motor değerlendirmesi değildir).');
  lines.push('• Taş sayısı: Beyaz ' + position.pieces.white + ', Siyah ' + position.pieces.black + '.');
  if (position.tacticalPressure.length) {
    const details = position.tacticalPressure.slice(0, 6).map(item => {
      const side = item.color === 'w' ? 'Beyaz' : 'Siyah';
      const pressure = item.outnumbered ? 'saldıran sayısı savunandan fazla' : 'savunma sayısı saldıran sayısına eşit veya fazla';
      return side + ' ' + item.piece + ' ' + item.square + ' (' + item.attackers.length + ' saldıran, ' + item.defenders.length + ' savunan; ' + pressure + ')';
    });
    lines.push('• Taktiksel baskı taraması: ' + details.join('; ') + '.');
    lines.push('• Uyarı: Bu kare-saldırı taraması geometriktir; açmazdaki taşları ve hamle sırasındaki taktik sonuçları tam çözmez. Taşın gerçekten kayıp olup olmadığını Stockfish varyantıyla doğrula.');
  } else {
    lines.push('• Taktiksel baskı taraması: Şu anda doğrudan saldırı altındaki taş tespit edilmedi (geometrik tarama).');
  }
  const canCastle = position.turn === 'w' ? position.whiteCanCastle : position.blackCanCastle;
  lines.push('• Hamle sırasındaki tarafın rok hakkı: ' + (canCastle ? 'en az bir kanatta var; rok için yol ve şah güvenliği ayrıca kontrol edilmeli.' : 'FEN kaydında görünmüyor.') );
  const rankedCandidates = selectDeepestCandidates(candidates);
  const best = rankedCandidates[0];
  if (best?.san?.length) lines.push('• Son Stockfish çizgisi: ' + best.san.slice(0, 7).join(' ') + ' (' + formatCoachScore(best.score, best.mate, position.turn) + ').');
  if (rankedCandidates.length > 1) lines.push(formatEngineCandidates(rankedCandidates.slice(1), position.turn));
  if (!position.checkmate && !position.stalemate && position.legalMoveCount > 0) {
    lines.push(position.inCheck
      ? 'Çalışma önerisi: Önce şahı kurtaran bütün yasal cevapları incele; şah çekişi, saldıran taşı alma ve araya girme seçeneklerini karşılaştır.'
      : 'Çalışma önerisi: Önce şah çekişlerini, taş alışlarını ve doğrudan tehditleri aday hamle olarak sırala; ardından rakibin en güçlü cevabını hesapla.');
  }
  return lines.join('\n');
}

export function formatArchiveReport(summary) {
  if (!summary?.count) return 'Henüz incelenebilir kayıtlı oyunun yok. Birkaç oyun tamamlayıp PGN arşivine kaydettiğinde kişisel performansını burada inceleyebiliriz.';
  const rate = Math.round((summary.wins / summary.count) * 100);
  const lines = [
    'Arşiv özeti (' + summary.count + ' oyun):',
    '• Galibiyet ' + summary.wins + ', beraberlik ' + summary.draws + ', mağlubiyet ' + summary.losses + '.',
    '• Galibiyet oranı: yaklaşık %' + rate + '.',
    '• Ortalama oyun uzunluğu: ' + summary.avgMoves + ' hamle.',
  ];
  if (summary.topOpenings?.length) {
    lines.push('• En sık görülen başlangıç dizileri: ' + summary.topOpenings.map(([line, count]) => line + ' (' + count + ')').join('; ') + '.');
  }
  lines.push('Bu özet yalnızca cihazındaki kayıtlı PGN arşivinden hesaplanır; rakip havuzuna göre Elo veya açılış başarı oranı değildir.');
  return lines.join('\n');
}
