export function classifyMoveLoss(lossCp) {
  if (!Number.isFinite(lossCp)) return 'Analiz yok';
  const loss = Math.max(0, lossCp);
  if (loss <= 10) return 'En iyi';
  if (loss <= 25) return 'Çok iyi';
  if (loss <= 60) return 'İyi';
  if (loss <= 110) return 'Hafif hata';
  if (loss <= 180) return 'Hata';
  if (loss <= 300) return 'Büyük hata';
  return 'Blunder';
}

export function moveFeedbackSummary(lossCp, bestSan, playedSan) {
  if (!Number.isFinite(lossCp)) return 'Güvenilir motor değerlendirmesi alınamadı. Bu hamle için kalite etiketi üretilmedi.';
  const quality = classifyMoveLoss(lossCp);
  const loss = Math.max(0, lossCp);
  if (quality === 'En iyi' || quality === 'Çok iyi') return `${quality}: ${playedSan} hamlesi motorun en iyi seçeneğine çok yakın (yaklaşık ${Math.round(loss)} cp fark).`;
  return `${quality}: ${bestSan} daha güçlüydü. Bu hamle yaklaşık ${Math.round(loss)} cp değerlendirme kaybına yol açtı.`;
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
