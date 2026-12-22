export type MoveQuality = 'En iyi' | 'Çok iyi' | 'İyi' | 'Hafif hata' | 'Hata' | 'Büyük hata' | 'Blunder';
export function classifyMoveLoss(lossCp: number): MoveQuality;
export function moveFeedbackSummary(lossCp: number, bestSan: string, playedSan: string): string;
