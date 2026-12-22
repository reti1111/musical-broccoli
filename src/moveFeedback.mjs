export type MoveQuality = 'En iyi' | 'Çok iyi' | 'İyi' | 'Hafif hata' | 'Hata' | 'Büyük hata' | 'Blunder';
export function classifyMoveLoss(lossCp: number): MoveQuality {
  if (!Number.isFinite(lossCp)) return 'Blunder';
  const loss = Math.max(0, lossCp);
  if (loss <= 10) return 'En iyi';
  if (loss <= 25) return 'Çok iyi';
  if (loss <= 60) return 'İyi';
  if (loss <= 110) return 'Hafif hata';
  if (loss <= 180) return 'Hata';
  if (loss <= 300) return 'Büyük hata';
  return 'Blunder';
}
export function moveFeedbackSummary(lossCp: number, bestSan: string, playedSan: string): string {
  const quality = classifyMoveLoss(lossCp);
  const loss = Math.max(0, Number.isFinite(lossCp) ? lossCp : 0);
  if (quality === 'En iyi' || quality === 'Çok iyi') return `${quality}: ${playedSan} hamlesi motorun en iyi seçeneğine çok yakın (yaklaşık ${Math.round(loss)} cp fark).`;
  return `${quality}: ${bestSan} daha güçlüydü. Bu hamle yaklaşık ${Math.round(loss)} cp değerlendirme kaybına yol açtı.`;
}
