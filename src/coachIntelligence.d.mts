export interface CoachCandidate { rank: number; depth: number; score: number; mate?: number; san: string[]; uci: string[] }
export interface CoachArchiveSummary { count: number; wins: number; losses: number; draws: number; avgMoves: number; topOpenings: [string, number][] }
export interface CoachTacticalPressure {
  square: string; color: 'w' | 'b'; piece: string; attackers: string[]; defenders: string[]; outnumbered: boolean;
}
export interface CoachPositionSnapshot {
  turn: 'w' | 'b'; inCheck: boolean; checkmate: boolean; stalemate: boolean; draw: boolean;
  insufficientMaterial: boolean; legalMoveCount: number; whiteMaterial: number; blackMaterial: number;
  materialBalance: number; pieces: { white: number; black: number }; tacticalPressure: CoachTacticalPressure[];
  whiteCanCastle: boolean; blackCanCastle: boolean;
}
export function scanTacticalPressure(fen: string): CoachTacticalPressure[];
export function inspectCoachPosition(fen: string): CoachPositionSnapshot;
export function formatCoachScore(scoreCp: number, mateIn?: number, sideToMove?: 'w' | 'b'): string;
export function formatEngineCandidates(candidates?: CoachCandidate[], sideToMove?: 'w' | 'b'): string;
export function formatPositionReport(fen: string, candidates?: CoachCandidate[]): string;
export function formatArchiveReport(summary: CoachArchiveSummary): string;
export function selectDeepestCandidates(candidates?: CoachCandidate[]): CoachCandidate[];
export function explainEngineDecision(fen: string, candidates?: CoachCandidate[]): string;
