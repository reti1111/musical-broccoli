export type MasterGameAnnotation = { ply: number; title: string; text: string };
export type MasterGame = { id: string; title: string; white: string; black: string; event: string; year: number; result: string; pgn: string; annotations: MasterGameAnnotation[] };
export const MASTER_GAMES: MasterGame[];
export function readMasterGame(id: string): MasterGame;
