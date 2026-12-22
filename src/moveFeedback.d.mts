export type MoveQuality = 'En iyi' | 'Çok iyi' | 'İyi' | 'Hafif hata' | 'Hata' | 'Büyük hata' | 'Blunder' | 'Analiz yok';
export function classifyMoveLoss(lossCp: number): MoveQuality;
export function moveFeedbackSummary(lossCp: number, bestSan: string, playedSan: string): string;
export function evaluationToChartY(evalCp: number): number;
export function verificationDepthForLoss(lossCp: number, requestedDepth: number): number | null;
