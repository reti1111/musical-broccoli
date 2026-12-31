export interface CoachCandidate { rank: number; depth: number; score: number; mate?: number; san: string[]; uci: string[] }
export interface CoachArchiveSummary { count: number; wins: number; losses: number; draws: number; avgMoves: number; topOpenings: [string, number][] }
export interface CoachPositionSnapshot {
  turn: 'w' | 'b'; inCheck: boolean; checkmate: boolean; stalemate: boolean; draw: boolean;
  insufficientMaterial: boolean; legalMoveCount: number; whiteMaterial: number; blackMaterial: number;
  materialBalance: number; pieces: { white: number; black: number };
  whiteCanCastle: boolean; blackCanCastle: boolean;
}
export function inspectCoachPosition(fen: string): CoachPositionSnapshot;
export function formatEngineCandidates(candidates?: CoachCandidate[]): string;
export function formatPositionReport(fen: string, candidates?: CoachCandidate[]): string;
export function formatArchiveReport(summary: CoachArchiveSummary): string;
