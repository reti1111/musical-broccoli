export type TacticalPuzzle = { id: string; title: string; theme: string; level: string; rating: number; fen: string; line: string[]; explanation: string };
export const TACTICAL_CURRICULUM: TacticalPuzzle[];
export function getTacticalPuzzle(id: string): TacticalPuzzle;
