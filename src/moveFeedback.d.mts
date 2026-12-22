export type MoveQuality = 'Brilliant' | 'En iyi' | 'Çok iyi' | 'İyi' | 'Hafif hata' | 'Hata' | 'Büyük hata' | 'Blunder' | 'Analiz yok';
export type BrilliantSacrificeInput = {fen:string;playedUci:string;bestUci:string;lossCp:number;replyUci:string};
export function isBrilliantSacrifice(input: BrilliantSacrificeInput): boolean;
export function classifyMoveLoss(lossCp: number, options?: {brilliant?:boolean}): MoveQuality;
export function moveFeedbackSummary(lossCp: number, bestSan: string, playedSan: string, options?: {brilliant?:boolean}): string;
export function evaluationToChartY(evalCp: number): number;
export function verificationDepthForLoss(lossCp: number, requestedDepth: number): number | null;
