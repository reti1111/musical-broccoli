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
  report: unknown[];
  rejectedReportPlies: number[];
  evaluationGraph: AnalysisSessionGraphPoint[];
  variations: Array<{ fen: string; san: string[]; finalFen: string; [key: string]: unknown }>;
};
export function buildAnalysisSession(
  game: Chess,
  options?: { selectedPly?: number; report?: unknown[]; variations?: unknown[]; evaluations?: Array<{ ply: number; fen: string; scoreWhite: number | null }> }
): AnalysisSession;
export function selectAnalysisSessionPly(session: AnalysisSession, ply: number): AnalysisSession;
export function analysisReportMatchesSession(session: AnalysisSession, report: Array<Record<string, unknown>>): boolean;
