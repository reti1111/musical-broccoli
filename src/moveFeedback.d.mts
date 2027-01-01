export type MoveQuality = 'Brilliant' | 'En iyi' | 'Çok iyi' | 'İyi' | 'Hafif hata' | 'Hata' | 'Büyük hata' | 'Blunder' | 'Analiz yok';
export type BrilliantSacrificeInput = {fen:string;playedUci:string;bestUci:string;lossCp:number;replyUci:string};
export function isBrilliantSacrifice(input: BrilliantSacrificeInput): boolean;
export function classifyMoveLoss(lossCp: number, options?: {brilliant?:boolean}): MoveQuality;
export function moveFeedbackSummary(lossCp: number, bestSan: string, playedSan: string, options?: {brilliant?:boolean}): string;
export function evaluationToChartY(evalCp: number): number;
export function verificationDepthForLoss(lossCp: number, requestedDepth: number): number | null;
export type MoveScoreComparison = {afterForMoverCp:number;lossCp:number};
export function compareSideToMoveScores(beforeCp:number, afterCp:number): MoveScoreComparison | null;
export function normalizeMoveLossForBestMove(lossCp:number|null, playedUci:string, bestUci:string):number|null;
export type UciInfoLine = {depth:number;rank:number;scoreCp:number;scoreType:'cp'|'mate';mateIn:number|null;pv:string;firstMove:string};
export function parseUciInfoLine(line:string): UciInfoLine | null;

export function scoreToWhitePerspective(scoreCp:number, sideToMove:'w'|'b'):number|null;
export function mateToWhitePerspective(mate:number, sideToMove:'w'|'b'):number|null;

export function formatEngineScore(scoreCp:number, mateIn?:number|null):string;

export type UciGraphEvaluation = {depth:number;scoreWhite:number};
export function parseUciGraphEvaluation(line:string, sideToMove:'w'|'b'): UciGraphEvaluation | null;
