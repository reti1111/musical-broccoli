export type TacticalMotif = 'Mat' | 'Terfi' | 'Çatal' | 'Şah' | 'Taş alışı' | 'Konumsal hamle' | 'Belirlenemedi';
export function detectTacticalMotif(fen: string, uci: string): { motif: TacticalMotif; description: string; forcing: boolean; targets?: string[] };
