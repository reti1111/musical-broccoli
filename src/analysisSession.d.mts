import type { Chess } from 'chess.js';

export type AnalysisSessionMove = {
  ply: number;
  san: string;
  uci: string;
  color: 'w' | 'b';
  beforeFen: string;
  afterFen: string;
};
export type AnalysisSessionGraphPoint = {
  ply: number;
  fen: string;
  scoreWhite: number | null;
  report: Record<string, unknown> | null;
};
export type AnalysisSession = {
  version: 1;
  startFen: string;
  positions: string[];
  moves: AnalysisSessionMove[];
  selectedPly: number;
  selectedFen: string;
  selectedMove: AnalysisSessionMove | null;
  report: Record<string, unknown>[];
  rejectedReportPlies: number[];
  evaluationGraph: AnalysisSessionGraphPoint[];
  variations: Array<Record<string, unknown> & { fen: string; san: string[]; finalFen: string }>;
};
export function buildAnalysisSession(
  game: Chess,
  options?: { selectedPly?: number; report?: Array<Record<string, unknown>>; variations?: Array<Record<string, unknown>>; evaluations?: Array<{ ply: number; fen: string; scoreWhite: number | null }> }
): AnalysisSession;
export function selectAnalysisSessionPly(session: AnalysisSession, ply: number): AnalysisSession;
export function analysisReportMatchesSession(session: AnalysisSession, report: Array<Record<string, unknown>>): boolean;
